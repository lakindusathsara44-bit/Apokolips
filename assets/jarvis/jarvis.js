/* Apokolips APOLONIA AI — progressive enhancement; no desktop access from browser */
(() => {
  'use strict';
  if (window.__APO_APOLONIA_LOADED__) return;
  window.__APO_APOLONIA_LOADED__ = true;

  const API_URL = window.APOKOLIPS_APOLONIA_API || window.APOKOLIPS_JARVIS_API || '';
  const VISION_API_URL = window.APOKOLIPS_APOLONIA_VISION_API || '';
  const LIVEAVATAR_API_URL = window.APOKOLIPS_LIVEAVATAR_API || VISION_API_URL;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let listening = false;
  let avatarRequested = false;
  let liveAvatarRoom = null;
  let liveAvatarSessionToken = '';
  let liveAvatarSocket = null;
  let liveAvatarKeepAliveTimer = null;
  let liveAvatarStartPromise = null;
  let liveAvatarStopPromise = null;
  const liveAvatarAudioElements = new Set();
  let liveKitSDKPromise = null;

  function loadLiveKitSDK() {
    if (window.LivekitClient?.Room) return Promise.resolve(window.LivekitClient);
    if (liveKitSDKPromise) return liveKitSDKPromise;
    liveKitSDKPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/livekit-client@2.25.0/dist/livekit-client.umd.min.js';
      script.async = true;
      script.onload = () => window.LivekitClient?.Room
        ? resolve(window.LivekitClient)
        : reject(new Error('The LiveKit browser SDK did not initialize.'));
      script.onerror = () => reject(new Error('Could not load the LiveKit browser SDK. Check your connection and retry.'));
      document.head.append(script);
    }).catch(error => {
      liveKitSDKPromise = null;
      throw error;
    });
    return liveKitSDKPromise;
  }
  let sessionId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'apo-' + Date.now();
  let lastTranscript = '';
  const CHAT_CONTEXT_KEY = 'apolonia:conversation-context:v1';
  const chatHistory = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHAT_CONTEXT_KEY) || 'null');
      if (!Array.isArray(saved?.messages)) return [];
      return saved.messages.slice(-8).filter(item =>
        item && ['user', 'assistant'].includes(item.role) &&
        typeof item.content === 'string'
      ).map(item => ({
        role: item.role,
        content: item.content.replace(/[\\u0000-\\u001f]/g, ' ').trim().slice(0, 900)
      }));
    } catch (_) {
      return [];
    }
  })();

  function persistChatHistory() {
    const context = { summary: '', messages: chatHistory.slice(-8) };
    try { localStorage.setItem(CHAT_CONTEXT_KEY, JSON.stringify(context)); } catch (_) {}
  }

  // Expose only the recent, bounded user/assistant transcript to the voice-page bridge.
  window.ApoloniaChat = {
    getRecentMessages: () => chatHistory.slice(-8).map(item => ({
      role: item.role,
      content: String(item.content || '').slice(0, 900)
    }))
  };

  const make = (tag, attrs = {}, text = '') => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === 'className') el.className = value;
      else if (key === 'type') el.type = value;
      else if (key.startsWith('aria-')) el.setAttribute(key, value);
      else el[key] = value;
    });
    if (text) el.textContent = text;
    return el;
  };


  // Render model Markdown as safe DOM nodes (no raw HTML injection).
  function renderInline(parent, source) {
    const pattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*|_([^_]+)_|`([^`]+)`/g;
    let last = 0, match;
    while ((match = pattern.exec(source))) {
      if (match.index > last) parent.append(document.createTextNode(source.slice(last, match.index)));
      let node;
      if (match[1] !== undefined) {
        node = document.createElement('a');
        node.href = match[2];
        node.target = '_blank';
        node.rel = 'noopener noreferrer';
        node.textContent = match[1];
      } else if (match[3] !== undefined || match[4] !== undefined) {
        node = document.createElement('strong'); node.textContent = match[3] ?? match[4];
      } else if (match[5] !== undefined) {
        node = document.createElement('del'); node.textContent = match[5];
      } else if (match[6] !== undefined || match[7] !== undefined) {
        node = document.createElement('em'); node.textContent = match[6] ?? match[7];
      } else {
        node = document.createElement('code'); node.textContent = match[8];
      }
      parent.append(node);
      last = pattern.lastIndex;
    }
    if (last < source.length) parent.append(document.createTextNode(source.slice(last)));
  }

  function renderMarkdown(container, markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    container.replaceChildren();
    container.classList.add('j-markdown');
    const isTableDivider = line => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
    const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (/^\s*```/.test(line)) {
        const language = line.trim().slice(3).trim();
        const code = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        if (i < lines.length) i++;
        const pre = document.createElement('pre'), codeEl = document.createElement('code');
        if (language) codeEl.dataset.language = language;
        codeEl.textContent = code.join('\n'); pre.append(codeEl); container.append(pre);
        continue;
      }
      if (i + 1 < lines.length && line.includes('|') && isTableDivider(lines[i + 1])) {
        const headers = cells(line); i += 2;
        const table = document.createElement('table'), thead = document.createElement('thead'), tr = document.createElement('tr');
        headers.forEach(value => { const th = document.createElement('th'); renderInline(th, value); tr.append(th); });
        thead.append(tr); table.append(thead);
        const tbody = document.createElement('tbody');
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          const values = cells(lines[i++]), row = document.createElement('tr');
          headers.forEach((_, index) => { const td = document.createElement('td'); renderInline(td, values[index] || ''); row.append(td); });
          tbody.append(row);
        }
        table.append(tbody); container.append(table); continue;
      }
      const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
      if (heading) {
        const el = document.createElement('h' + heading[1].length); renderInline(el, heading[2]); container.append(el); i++; continue;
      }
      if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) { container.append(document.createElement('hr')); i++; continue; }
      if (/^\s*>/.test(line)) {
        const quote = document.createElement('blockquote');
        while (i < lines.length && /^\s*>/.test(lines[i])) { const p = document.createElement('p'); renderInline(p, lines[i++].replace(/^\s*>\s?/, '')); quote.append(p); }
        container.append(quote); continue;
      }
      const listMatch = line.match(/^\s*([-*+] |\d+\. )(.*)$/);
      if (listMatch) {
        const ordered = /^\s*\d+\./.test(line), list = document.createElement(ordered ? 'ol' : 'ul');
        while (i < lines.length) {
          const item = lines[i].match(/^\s*(?:[-*+] |\d+\. )(.*)$/);
          if (!item) break;
          const li = document.createElement('li'); renderInline(li, item[1]); list.append(li); i++;
        }
        container.append(list); continue;
      }
      const paragraph = [];
      while (i < lines.length && lines[i].trim() &&
        !/^\s*(#{1,6}\s|>|\`\`\`|---+\s*$|___+\s*$|\*\*\*+\s*$|[-*+] |\d+\. )/.test(lines[i]) &&
        !(i + 1 < lines.length && lines[i].includes('|') && isTableDivider(lines[i + 1]))) {
        paragraph.push(lines[i++].trim());
      }
      const p = document.createElement('p'); renderInline(p, paragraph.join(' ')); container.append(p);
    }
  }

  function plainText(markdown) {
    return String(markdown || '')
      .replace(/```[\s\S]*?```/g, ' code block ')
      .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, '$1')
      .replace(/[*_~#>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function init() {
    if (document.getElementById('apo-jarvis-root')) return;
    const root = make('div', { id: 'apo-jarvis-root' });
    const launch = make('button', { id: 'apo-jarvis-launch', type: 'button', 'aria-label': 'Open APOLONIA AI assistant', 'aria-expanded': 'false' });
    const orb = make('span', { className: 'j-orb', 'aria-hidden': 'true' });
    launch.append(orb, document.createTextNode('APOLONIA AI'));

    const panel = make('section', { id: 'apo-jarvis-panel', role: 'dialog', 'aria-label': 'APOLONIA AI assistant', 'aria-modal': 'false' });
    const head = make('header', { className: 'j-head' });
    const brand = make('div', { className: 'j-brand' });
    brand.append(make('span', { className: 'j-brand-orb', 'aria-hidden': 'true' }, '◈'));
    const brandText = make('div');
    brandText.append(make('strong', {}, 'APOLONIA AI'), make('small', {}, 'APOKOLIPS INTELLIGENCE'));
    brand.append(brandText);
    const close = make('button', { className: 'j-close', type: 'button', 'aria-label': 'Hide APOLONIA AI' }, '×');
    const viewControls = make('div', { className: 'j-view-controls', 'aria-label': 'Display options' });
    const fullscreen = make('button', { className: 'j-view-button', type: 'button', 'aria-label': 'Enter full screen' }, '⛶');
    const compact = make('button', { className: 'j-view-button', type: 'button', 'aria-label': 'Switch to compact view', 'aria-pressed': 'false' }, '▣');
    const voiceMode = make('a', { className: 'j-voice-mode', href: '/apolonia/voice/', 'aria-label': 'Open APOLONIA Voice' }, 'VOICE');
    viewControls.append(fullscreen, compact, voiceMode);
    head.append(brand, viewControls, close);
    fullscreen.addEventListener('click', async () => {
      if (document.fullscreenElement === panel) { try { await document.exitFullscreen(); } catch (_) {} panel.classList.remove('j-fullscreen-fallback'); return; }
      try { await panel.requestFullscreen({ navigationUI: 'hide' }); panel.classList.remove('j-fullscreen-fallback'); }
      catch (_) { panel.classList.add('j-fullscreen-fallback'); }
    });
    document.addEventListener('fullscreenchange', () => {
      const active = document.fullscreenElement === panel;
      fullscreen.textContent = active ? '⤢' : '⛶';
      fullscreen.setAttribute('aria-label', active ? 'Exit full screen' : 'Enter full screen');
      if (!active) panel.classList.remove('j-fullscreen-fallback');
    });
    compact.addEventListener('click', () => {
      const active = panel.classList.toggle('j-compact');
      compact.setAttribute('aria-pressed', String(active));
      compact.setAttribute('aria-label', active ? 'Return to regular view' : 'Switch to compact view');
      compact.title = active ? 'Regular view' : 'Compact view';
    });

    const status = make('div', { className: 'j-status' });
    const statusDot = make('span', { className: 'j-status-dot' });
    const statusText = make('span', {}, 'STANDBY · VOICE ACTIVATION AVAILABLE');
    status.append(statusDot, statusText);

    const avatarStage = make('div', { className: 'j-avatar-stage', 'aria-label': 'APOLONIA live avatar' });
    const avatarVideo = make('video', { className: 'j-avatar-video', 'aria-label': 'APOLONIA avatar video' });
    avatarVideo.autoplay = true;
    avatarVideo.playsInline = true;
    avatarVideo.muted = true;
    avatarVideo.style.display = 'none';
    const avatarOverlay = make('div', { className: 'j-avatar-overlay' }, 'APOLONIA AVATAR · STANDBY');
    const avatarRetry = make('button', { className: 'j-avatar-retry', type: 'button' }, 'RETRY CONNECTION');
    avatarRetry.hidden = true;
    avatarStage.append(avatarVideo, avatarOverlay, avatarRetry);
    avatarRetry.addEventListener('click', () => {
      avatarRequested = true;
      void startLiveAvatar();
    });

    const body = make('div', { className: 'j-body', 'aria-live': 'polite' });
    const welcome = make('div', { className: 'j-welcome' });
    welcome.append(make('h2', {}, 'At your service.'), make('p', {}, 'I am ready when you are. Start voice listening and say “Hey Apolonia”, or type a message below.'));
    body.append(welcome);

    const compose = make('form', { className: 'j-compose' });
    const imagePicker = make('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', 'aria-label': 'Choose an image for APOLONIA AI' });
    imagePicker.style.display = 'none';
    const attachImage = make('button', { type: 'button', 'aria-label': 'Attach an image' }, 'IMAGE');
    const input = make('input', { type: 'text', placeholder: 'Message APOLONIA AI…', autocomplete: 'off', 'aria-label': 'Message APOLONIA AI' });
    const send = make('button', { type: 'submit' }, 'SEND');
    attachImage.addEventListener('click', () => imagePicker.click());
    imagePicker.addEventListener('change', () => {
      const file = imagePicker.files && imagePicker.files[0];
      attachImage.textContent = file ? 'IMAGE ✓' : 'IMAGE';
      attachImage.title = file ? file.name : 'Attach an image';
      if (file) setStatus('IMAGE READY · ADD A QUESTION OR PRESS SEND', true);
    });
    compose.append(imagePicker, input, attachImage, send);

    const tools = make('div', { className: 'j-tools' });
    const listen = make('button', { className: 'j-listen', type: 'button' }, '● Start listening');
    const stop = make('button', { type: 'button' }, 'Stop voice');
    const hide = make('button', { type: 'button' }, 'Go back');
    const contacts = make('button', { type: 'button' }, 'Trusted contacts');
    contacts.addEventListener('click', () => {
      if (window.ApoloniaAppControl) window.ApoloniaAppControl.manageTrustedContacts();
      else setStatus('APP CONTROL MODULE NOT LOADED');
    });
    tools.append(listen, stop, hide, contacts);
    const note = make('div', { className: 'j-note' }, 'Microphone access is used only after you press “Start listening”. Browser voice recognition availability varies by device. The LiveAvatar session starts when this panel opens and is stopped when you hide it.');
    panel.append(head, status, avatarStage, body, compose, tools, note);
    root.append(launch, panel);
    document.body.append(root);

    function setStatus(message, ready = false) {
      statusText.textContent = message;
      status.classList.toggle('j-ready', ready);
    }
    async function startLiveAvatar() {
      if (!avatarRequested || !LIVEAVATAR_API_URL) {
        if (!LIVEAVATAR_API_URL) avatarOverlay.textContent = 'AVATAR SERVICE NOT CONFIGURED';
        return;
      }
      if (liveAvatarStopPromise) await liveAvatarStopPromise;
      if (liveAvatarRoom) return;
      if (liveAvatarStartPromise) return liveAvatarStartPromise;

      avatarRetry.hidden = true;
      avatarOverlay.textContent = 'CONNECTING TO APOLONIA…';
      liveAvatarStartPromise = (async () => {
        let sessionToken = '';
        try {
          const response = await fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}'
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || 'Avatar service returned ' + response.status);
          if (!data.livekit_url || !data.livekit_client_token || !data.session_token) {
            throw new Error('Avatar service returned incomplete connection details.');
          }
          sessionToken = data.session_token;
          liveAvatarSessionToken = sessionToken;

          if (data.ws_url) {
            const socket = new WebSocket(data.ws_url);
            liveAvatarSocket = socket;
            socket.addEventListener('message', event => {
              let message;
              try { message = JSON.parse(event.data); } catch (_) { return; }
              if (message?.type === 'session.state_updated' && message.state === 'connected') {
                if (!liveAvatarKeepAliveTimer) {
                  liveAvatarKeepAliveTimer = window.setInterval(() => {
                    if (socket.readyState === WebSocket.OPEN) {
                      socket.send(JSON.stringify({ type: 'session.keep_alive' }));
                    }
                  }, 120000);
                }
              }
            });
            socket.addEventListener('close', () => {
              if (liveAvatarSocket === socket) {
                liveAvatarSocket = null;
                if (liveAvatarKeepAliveTimer) window.clearInterval(liveAvatarKeepAliveTimer);
                liveAvatarKeepAliveTimer = null;
              }
            });
            await new Promise((resolve, reject) => {
              const timeout = window.setTimeout(() => {
                socket.close();
                reject(new Error('LiveAvatar control connection timed out.'));
              }, 12000);
              socket.addEventListener('open', () => {
                window.clearTimeout(timeout);
                resolve();
              }, { once: true });
              socket.addEventListener('error', () => {
                window.clearTimeout(timeout);
                reject(new Error('LiveAvatar control connection could not be opened.'));
              }, { once: true });
            });
          }

          const livekit = await loadLiveKitSDK();
          if (!livekit?.Room || !livekit?.RoomEvent || !livekit?.Track) {
            throw new Error('The LiveKit browser SDK did not initialize correctly.');
          }
          const { Room, RoomEvent, Track } = livekit;
          const room = new Room({ adaptiveStream: true, dynacast: true });
          liveAvatarRoom = room;

          room.on(RoomEvent.TrackSubscribed, track => {
            if (track.kind === Track.Kind.Video) {
              track.attach(avatarVideo);
              avatarVideo.style.display = 'block';
              avatarStage.classList.add('j-avatar-live');
              avatarOverlay.textContent = 'APOLONIA · ONLINE';
              avatarRetry.hidden = true;
              avatarVideo.play().catch(() => {});
            } else if (track.kind === Track.Kind.Audio) {
              const audioElement = track.attach();
              audioElement.autoplay = true;
              audioElement.style.display = 'none';
              liveAvatarAudioElements.add(audioElement);
              root.append(audioElement);
            }
          });
          room.on(RoomEvent.TrackUnsubscribed, track => {
            if (track.kind === Track.Kind.Video) {
              track.detach(avatarVideo);
              avatarVideo.style.display = 'none';
              avatarStage.classList.remove('j-avatar-live');
            } else {
              track.detach().forEach(element => {
                liveAvatarAudioElements.delete(element);
                element.remove();
              });
            }
          });
          room.on(RoomEvent.Disconnected, () => {
            if (liveAvatarRoom !== room) return;
            liveAvatarRoom = null;
            avatarVideo.style.display = 'none';
            avatarStage.classList.remove('j-avatar-live');
            if (avatarRequested) {
              avatarOverlay.textContent = 'AVATAR CONNECTION LOST';
              avatarRetry.hidden = false;
            }
          });

          await room.connect(data.livekit_url, data.livekit_client_token);
          room.remoteParticipants.forEach(participant => {
            participant.trackPublications.forEach(publication => {
              if (publication.track && publication.track.kind === Track.Kind.Video) {
                publication.track.attach(avatarVideo);
                avatarVideo.style.display = 'block';
                avatarStage.classList.add('j-avatar-live');
                avatarOverlay.textContent = 'APOLONIA · ONLINE';
              }
            });
          });
          if (!avatarStage.classList.contains('j-avatar-live')) {
            avatarOverlay.textContent = 'AVATAR CONNECTED · WAITING FOR VIDEO';
          }
        } catch (error) {
          if (liveAvatarRoom) {
            const room = liveAvatarRoom;
            liveAvatarRoom = null;
            try { await room.disconnect(); } catch (_) {}
          }
          if (liveAvatarKeepAliveTimer) window.clearInterval(liveAvatarKeepAliveTimer);
          liveAvatarKeepAliveTimer = null;
          if (liveAvatarSocket) {
            try { liveAvatarSocket.close(); } catch (_) {}
            liveAvatarSocket = null;
          }
          const tokenToStop = liveAvatarSessionToken || sessionToken;
          liveAvatarSessionToken = '';
          if (tokenToStop) {
            fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/stop', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ session_token: tokenToStop })
            }).catch(() => {});
          }
          avatarVideo.style.display = 'none';
          avatarStage.classList.remove('j-avatar-live');
          avatarOverlay.textContent = error?.message || 'AVATAR CONNECTION FAILED';
          avatarRetry.hidden = false;
        }
      })().finally(() => {
        liveAvatarStartPromise = null;
      });
      return liveAvatarStartPromise;
    }

    async function stopLiveAvatar() {
      if (liveAvatarStopPromise) return liveAvatarStopPromise;
      liveAvatarStopPromise = (async () => {
        if (liveAvatarStartPromise) {
          try { await liveAvatarStartPromise; } catch (_) {}
        }
        const room = liveAvatarRoom;
        const token = liveAvatarSessionToken;
        liveAvatarRoom = null;
        liveAvatarSessionToken = '';
        if (liveAvatarKeepAliveTimer) window.clearInterval(liveAvatarKeepAliveTimer);
        liveAvatarKeepAliveTimer = null;
        if (liveAvatarSocket) {
          try { liveAvatarSocket.close(); } catch (_) {}
          liveAvatarSocket = null;
        }
        if (room) {
          try { await room.disconnect(); } catch (_) {}
        }
        liveAvatarAudioElements.forEach(element => {
          try { element.pause(); element.srcObject = null; element.remove(); } catch (_) {}
        });
        liveAvatarAudioElements.clear();
        if (token && LIVEAVATAR_API_URL) {
          try {
            await fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/stop', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ session_token: token }),
              keepalive: true
            });
          } catch (_) {}
        }
        avatarVideo.pause();
        avatarVideo.srcObject = null;
        avatarVideo.style.display = 'none';
        avatarStage.classList.remove('j-avatar-live');
        avatarRetry.hidden = true;
        avatarOverlay.textContent = 'APOLONIA AVATAR · STANDBY';
      })().finally(() => {
        liveAvatarStopPromise = null;
      });
      return liveAvatarStopPromise;
    }

    function open() {
      panel.classList.add('j-open');
      launch.setAttribute('aria-expanded', 'true');
      avatarRequested = true;
      void startLiveAvatar();
      input.focus({ preventScroll: true });
    }
    function stopListening() {
      listening = false;
      if (recognition) {
        try { recognition.stop(); } catch (_) {}
      }
      listen.textContent = '● Start listening';
      listen.classList.remove('j-listen');
      setStatus('STANDBY · VOICE LISTENING OFF');
    }
    function hidePanel(keepWakeListening = false) {
      if (!keepWakeListening) stopListening();
      avatarRequested = false;
      void stopLiveAvatar();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      resetSpeechButton();
      panel.classList.remove('j-open');
      launch.setAttribute('aria-expanded', 'false');
      if (keepWakeListening && listening) setStatus('HIDDEN · SAY “HEY APOLONIA” TO RETURN', true);
    }
    function addMessage(message, who) {
      const item = make('div', { className: 'j-message ' + (who === 'user' ? 'j-user' : 'j-ai') }, message);
      body.append(item);
      body.scrollTop = body.scrollHeight;
      return item;
    }
    let activeSpeechButton = null;
    function resetSpeechButton() {
      if (activeSpeechButton) {
        activeSpeechButton.textContent = '🔊 Read aloud';
        activeSpeechButton.setAttribute('aria-label', 'Read this response aloud');
        activeSpeechButton.classList.remove('j-speaking');
        activeSpeechButton = null;
      }
    }
    function speak(message) {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      window.speechSynthesis.cancel();
      resetSpeechButton();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = 'en-US';
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    }
    function addSpeakerControl(item, message) {
      const button = make('button', {
        className: 'j-speak-btn',
        type: 'button',
        'aria-label': 'Read this response aloud'
      }, '🔊 Read aloud');
      button.addEventListener('click', () => {
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
          button.textContent = 'Voice unavailable';
          return;
        }
        if (activeSpeechButton === button) {
          window.speechSynthesis.cancel();
          resetSpeechButton();
          return;
        }
        window.speechSynthesis.cancel();
        resetSpeechButton();
        const utterance = new SpeechSynthesisUtterance(plainText(message));
        utterance.lang = 'en-US';
        utterance.rate = 1;
        activeSpeechButton = button;
        button.textContent = '■ Stop reading';
        button.setAttribute('aria-label', 'Stop reading this response');
        button.classList.add('j-speaking');
        utterance.onend = resetSpeechButton;
        utterance.onerror = resetSpeechButton;
        window.speechSynthesis.speak(utterance);
      });
      item.append(button);
    }
    async function imageToDataUrl(file) {
      if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
        throw new Error('Choose a JPEG, PNG or WEBP image.');
      }
      if (typeof createImageBitmap !== 'function') {
        throw new Error('This browser cannot prepare images for analysis. Please update Chrome.');
      }
      const bitmap = await createImageBitmap(file);
      try {
        const maxDimension = 1600;
        const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not prepare this image.');
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
        if (!blob) throw new Error('Could not convert this image.');
        if (blob.size > 2_650_000) throw new Error('This image is still too large. Please choose a smaller image.');
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read this image.'));
          reader.readAsDataURL(blob);
        });
      } finally {
        bitmap.close?.();
      }
    }

    async function sendImage(file, question) {
      if (!VISION_API_URL) {
        addMessage('Image analysis is not connected yet. The chat service remains available.', 'ai');
        setStatus('VISION SERVICE NOT CONFIGURED');
        return;
      }
      const cleanQuestion = question.trim() || 'Describe what you can see in this image.';
      const userText = '📷 ' + file.name + (question.trim() ? '\n' + question.trim() : '');
      addMessage(userText, 'user');
      chatHistory.push({ role: 'user', content: userText });
      persistChatHistory();
      input.value = '';
      const pending = addMessage('Analyzing image…', 'ai');
      setStatus('ANALYZING IMAGE…', true);
      try {
        const image = await imageToDataUrl(file);
        const response = await fetch(VISION_API_URL.replace(/\/$/, '') + '/api/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: cleanQuestion, image })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Vision service returned ' + response.status);
        const reply = typeof data.reply === 'string' ? data.reply : 'The vision service returned an unsupported response.';
        renderMarkdown(pending, reply);
        chatHistory.push({ role: 'assistant', content: reply });
        persistChatHistory();
        addSpeakerControl(pending, reply);
        setStatus('VISION CONNECTED · READY', true);
      } catch (error) {
        pending.textContent = error?.message || 'I could not analyze this image. Please try again.';
        setStatus('VISION REQUEST FAILED');
      }
      body.scrollTop = body.scrollHeight;
    }

    async function sendMessage(message) {
      const clean = message.trim();
      if (!clean) return;
      const appAction = window.ApoloniaAppControl?.parseCommand(clean);
      if (appAction) {
        addMessage(clean, 'user');
        try {
          await window.ApoloniaAppControl.openComposer(appAction);
          const notice = 'Opened a ' + appAction.app.toUpperCase() + ' draft for ' + appAction.contactName + '. Review the recipient and message, then tap Send in that app.';
          const item = addMessage(notice, 'ai');
          addSpeakerControl(item, notice);
          setStatus('APP COMPOSER OPENED · USER SEND REQUIRED', true);
        } catch (error) {
          addMessage(error.message || 'Could not open the app composer.', 'ai');
          setStatus('APP CONTROL NEEDS ATTENTION');
        }
        return;
      }
      addMessage(clean, 'user');
      chatHistory.push({ role: 'user', content: clean });
      persistChatHistory();
      input.value = '';
      if (!API_URL) {
        const reply = 'My interface is online, but the APOLONIA AI backend is not connected yet. I cannot generate a real AI answer until the secure backend is deployed.';
        const offlineReply = addMessage(reply, 'ai');
        chatHistory.push({ role: 'assistant', content: reply });
        persistChatHistory();
        addSpeakerControl(offlineReply, reply);
        setStatus('INTERFACE ONLINE · AI SERVICE NOT CONNECTED');
        return;
      }
      const pending = addMessage('Thinking…', 'ai');
      setStatus('PROCESSING REQUEST…', true);
      try {
        const payload = { message: clean, sessionId, history: [] };
        const encoder = new TextEncoder();
        // Netlify rejects request bodies above 20 KB. Keep recent context within 18 KB,
        // accounting for UTF-8 Sinhala and other multibyte text.
        for (const entry of chatHistory.slice(-16).reverse()) {
          const compactEntry = {
            role: entry.role,
            content: entry.content.slice(0, 1200)
          };
          const candidate = { ...payload, history: [compactEntry, ...payload.history] };
          if (encoder.encode(JSON.stringify(candidate)).length > 18000) break;
          payload.history.unshift(compactEntry);
        }
        const response = await fetch(API_URL.replace(/\/$/, '') + '/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          if (response.status === 413) {
            throw new Error('This conversation is too large. Please start a new chat to continue.');
          }
          throw new Error('Assistant service returned ' + response.status);
        }
        const data = await response.json();
        const reply = typeof data.reply === 'string' ? data.reply : 'The assistant service returned an unsupported response.';
        renderMarkdown(pending, reply);
        chatHistory.push({ role: 'assistant', content: reply });
        persistChatHistory();
        addSpeakerControl(pending, reply);
        setStatus('CONNECTED · READY', true);
      } catch (error) {
        pending.textContent = 'I could not reach the APOLONIA AI service. Please try again later.';
        setStatus('CONNECTION ERROR');
      }
      body.scrollTop = body.scrollHeight;
    }
    function beginListening() {
      if (!SpeechRecognition) {
        setStatus('VOICE RECOGNITION NOT SUPPORTED');
        addMessage('This browser does not provide speech recognition. Try a supported Chromium-based browser, or use the text box.', 'ai');
        return;
      }
      if (listening) return;
      recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onstart = () => {
        listening = true;
        listen.textContent = '● Listening…';
        listen.classList.add('j-listen');
        setStatus('LISTENING · SAY “HEY APOLONIA”', true);
      };
      recognition.onresult = event => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (!event.results[i].isFinal) continue;
          const transcript = event.results[i][0].transcript.trim();
          if (!transcript || transcript === lastTranscript) continue;
          lastTranscript = transcript;
          const lower = transcript.toLowerCase().replace(/[.,!?]/g, '').trim();
          const dismissCommand = /^(go back|hide yourself|leave|goodbye|close|dismiss)$/;
          if (panel.classList.contains('j-open') && dismissCommand.test(lower)) {
            speak('Certainly. I will stand by.');
            hidePanel(true);
            continue;
          }
          const wake = lower.match(/\b(?:hey\s+)?(?:apolonia(?:\s+ai)?|jarvis)\b/);
          if (wake) {
            open();
            const command = lower.slice(wake.index + wake[0].length).replace(/^[\s,]+/, '').trim();
            if (dismissCommand.test(command)) {
              speak('Certainly. I will stand by.');
              hidePanel(true);
            } else if (command) {
              sendMessage(transcript.slice(wake.index + wake[0].length).replace(/^[\s,]+/, ''));
            } else {
              setStatus('AWAKE · HOW CAN I HELP?', true);
              speak('Yes? I am listening.');
            }
          } else if (panel.classList.contains('j-open')) {
            sendMessage(transcript);
          }
        }
      };
      recognition.onerror = event => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') setStatus('MICROPHONE PERMISSION DENIED');
        else if (event.error !== 'no-speech') setStatus('VOICE ERROR · ' + event.error.toUpperCase());
      };
      recognition.onend = () => {
        if (listening) {
          listening = false;
          listen.textContent = '● Start listening';
          listen.classList.remove('j-listen');
          setStatus('VOICE SESSION ENDED');
        }
      };
      try { recognition.start(); } catch (_) { setStatus('VOICE COULD NOT START'); }
    }

    launch.addEventListener('click', open);
    close.addEventListener('click', hidePanel);
    hide.addEventListener('click', hidePanel);
    stop.addEventListener('click', stopListening);
    listen.addEventListener('click', beginListening);
    compose.addEventListener('submit', event => {
      event.preventDefault();
      const file = imagePicker.files && imagePicker.files[0];
      if (file) {
        imagePicker.value = '';
        attachImage.textContent = 'IMAGE';
        attachImage.title = 'Attach an image';
        sendImage(file, input.value);
      } else {
        sendMessage(input.value);
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.classList.contains('j-open')) hidePanel();
    });
    window.addEventListener('pagehide', () => {
      const token = liveAvatarSessionToken;
      const room = liveAvatarRoom;
      liveAvatarSessionToken = '';
      liveAvatarRoom = null;
      if (liveAvatarKeepAliveTimer) window.clearInterval(liveAvatarKeepAliveTimer);
      liveAvatarKeepAliveTimer = null;
      if (liveAvatarSocket) { try { liveAvatarSocket.close(); } catch (_) {} liveAvatarSocket = null; }
      if (room) { try { room.disconnect(); } catch (_) {} }
      if (token && LIVEAVATAR_API_URL) {
        fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_token: token }),
          keepalive: true
        }).catch(() => {});
      }
    });
    const assistantRoute = new URLSearchParams(location.search).get('assistant');
    if (assistantRoute === 'apolonia' || assistantRoute === 'jarvis') {
      open();
      // Keep the new canonical route while rendering the main homepage.
      history.replaceState({}, '', '/apolonia/');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
