(() => {
  'use strict';
  const API_URL = window.APOKOLIPS_APOLONIA_API || '';
  const LIVEAVATAR_API_URL = window.APOKOLIPS_LIVEAVATAR_API || '';
  let liveAvatarRoom = null;
  let liveAvatarSessionToken = '';
  let liveAvatarSocket = null;
  let liveAvatarKeepAliveTimer = null;
  let liveAvatarStartPromise = null;
  let liveAvatarStopPromise = null;
  const liveAvatarAudioElements = new Set();
  let liveKitSDKPromise = null;
  const sessionId = window.crypto && typeof window.crypto.randomUUID === 'function' ? window.crypto.randomUUID() : 'apolonia-' + Date.now();
  const ASSISTANT_MODES = new Set(['general', 'teacher', 'coding', 'research', 'writing', 'prompt-engineering', 'multi-agent', 'catholic-study']);
  function getAssistantMode() {
    try {
      const saved = localStorage.getItem('apolonia:assistant-mode:v1');
      return ASSISTANT_MODES.has(saved) ? saved : 'general';
    } catch (_) { return 'general'; }
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const avatar = document.getElementById('globeWrap');
  const avatarMount = document.getElementById('avatarMount');
  const avatarScene = document.getElementById('avatarScene') || avatar;
  const liveAvatarVideo = document.createElement('video');
  liveAvatarVideo.className = 'live-avatar-video';
  liveAvatarVideo.autoplay = true;
  liveAvatarVideo.playsInline = true;
  liveAvatarVideo.muted = true;
  liveAvatarVideo.hidden = true;
  liveAvatarVideo.setAttribute('aria-label', 'APOLONIA LiveAvatar video');
  const liveAvatarStatus = document.createElement('div');
  liveAvatarStatus.className = 'live-avatar-status';
  liveAvatarStatus.textContent = 'PRESS START TO CONNECT LIVE AVATAR';
  const liveAvatarRetry = document.createElement('button');
  liveAvatarRetry.className = 'live-avatar-retry';
  liveAvatarRetry.type = 'button';
  liveAvatarRetry.textContent = 'RETRY AVATAR';
  liveAvatarRetry.hidden = true;
  liveAvatarVideo.addEventListener('playing', () => setLiveAvatarStatus('', true));
  liveAvatarVideo.addEventListener('error', () => setLiveAvatarStatus('LIVE AVATAR VIDEO COULD NOT PLAY'));
  avatarScene.append(liveAvatarVideo);
  avatar.append(liveAvatarStatus, liveAvatarRetry);
  liveAvatarRetry.addEventListener('click', () => { void startLiveAvatar(); });
  const statusLine = document.getElementById('statusLine');
  const readout = document.getElementById('phonemeReadout');
  const hint = document.getElementById('controlHint');
  const startButton = document.getElementById('startButton');
  const startLabel = document.getElementById('startLabel');
  const endButton = document.getElementById('endButton');
  const muteButton = document.getElementById('muteButton');
  const muteIcon = document.getElementById('muteIcon');
  let recognition = null;
  let active = false;
  let muted = false;
  let processing = false;
  let speaking = false;
  let history = [];
  try {
    const saved = JSON.parse(localStorage.getItem('apolonia:conversation-context:v1') || 'null');
    if (Array.isArray(saved?.messages)) {
      history = saved.messages.slice(-8).filter(item =>
        item && ['user', 'assistant'].includes(item.role) &&
        typeof item.content === 'string'
      ).map(item => ({ role: item.role, content: item.content.slice(0, 900) }));
    }
  } catch (_) {}
  function persistHistory() {
    try {
      localStorage.setItem('apolonia:conversation-context:v1', JSON.stringify({
        summary: '',
        messages: history.slice(-8)
      }));
    } catch (_) {}
  }
  let phonemeTimer = 0;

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

  function emit(name, detail = {}) {
    window.dispatchEvent(new CustomEvent('apolonia:' + name, { detail }));
  }

  function updateComponents(state) {
    const states = {
      input: state === 'listening' ? ['LISTENING', 'active'] : [state === 'idle' ? 'STANDBY' : 'READY', ''],
      core: state === 'thinking' ? ['PROCESSING', 'busy'] : [state === 'idle' ? 'READY' : 'CONNECTED', state === 'thinking' ? 'busy' : 'active'],
      output: state === 'speaking' ? ['SPEAKING', 'active'] : [state === 'idle' ? 'STANDBY' : 'READY', ''],
      avatar: [String(state || 'idle').toUpperCase(), state === 'thinking' ? 'busy' : (state === 'idle' ? '' : 'active')]
    };
    Object.entries(states).forEach(([name, value]) => {
      const node = document.querySelector('[data-component-state="' + name + '"]');
      if (!node) return;
      node.textContent = value[0];
      node.dataset.state = value[1];
    });
  }

  function setState(state, message, hintText) {
    avatar.dataset.state = state;
    statusLine.textContent = message;
    if (hintText) hint.textContent = hintText;
    updateComponents(state);
    emit('state', { state });
  }

  function setPhoneme(symbol, intensity) {
    readout.textContent = 'SOUND PATTERN  ·  ' + (symbol || 'REST');
    emit('phoneme', { symbol: symbol || 'REST', intensity: intensity || .2 });
  }

  function approximatePhonemes(word) {
    const s = String(word || '').toLowerCase();
    return [...s].filter(c => /[aeiou]/.test(c)).map(c => c);
  }

  function animateWord(word) {
    if (!speaking) return;
    const sounds = approximatePhonemes(word);
    let i = 0;
    if (phonemeTimer) clearInterval(phonemeTimer);
    const tick = () => {
      if (!speaking || i >= sounds.length) {
        clearInterval(phonemeTimer);
        return;
      }
      setPhoneme(sounds[i++], .55);
    };
    tick();
    phonemeTimer = setInterval(tick, 100);
  }

  function speechText(value) {
    return String(value || '').replace(/[#*_~>|]/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  }

  function turnCommand(message) {
    const m = message.toLowerCase();
    let direction = null;
    if (/\b(turn|rotate|look|face)\s+(your\s+)?(head\s+)?(to\s+the\s+)?left\b/.test(m)) direction = 'left';
    else if (/\b(turn|rotate|look|face)\s+(your\s+)?(head\s+)?(to\s+the\s+)?right\b/.test(m)) direction = 'right';
    else if (/\b(face|look)\s+(forward|front|at me|toward me)\b/.test(m) || /\b(turn|rotate)\s+(your\s+)?head\s+back\s+to\s+me\b/.test(m)) direction = 'front';
    if (direction) {
      emit('turn', { direction });
      return true;
    }
    return false;
  }

  function startRecognition() {
    if (!active || muted || speaking || processing) return;
    if (!SpeechRecognition) {
      setState('idle', 'Voice recognition is not supported in this browser.', 'Try Chrome on Android or desktop.');
      return;
    }
    try {
      recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => setState('listening', 'Listening. I’m here.', 'Speak naturally. APOLONIA is listening.');
      recognition.onresult = event => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) handleUserSpeech(transcript.trim());
      };
      recognition.onerror = event => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          active = false;
          void stopLiveAvatar();
          updateControls();
          setState('idle', 'Microphone permission was denied.', 'Allow microphone access in your browser settings.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setState('idle', 'Voice recognition error: ' + event.error, 'Try starting the conversation again.');
        }
      };
      recognition.onend = () => {
        if (active && !muted && !speaking && !processing) setTimeout(startRecognition, 350);
      };
      recognition.start();
    } catch (_) {
      setState('idle', 'Could not start the microphone.', 'Check microphone permission and try again.');
    }
  }

  async function handleUserSpeech(message) {
    if (processing || !active) return;
    processing = true;
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
    history.push({ role: 'user', content: message });
    persistHistory();
    if (turnCommand(message)) {
      processing = false;
      setState('listening', 'Turning ' + (message.toLowerCase().includes('left') ? 'left' : message.toLowerCase().includes('right') ? 'right' : 'to the front') + '.', 'You can give another direction.');
      setTimeout(startRecognition, 500);
      return;
    }
    setState('thinking', 'Thinking…', 'APOLONIA is preparing a reply.');
    try {
      if (!API_URL) throw new Error('APOLONIA service is not configured.');
      const recent = history.slice(-10);
      const payload = { message, sessionId, mode: getAssistantMode(), history: recent.slice(0, -1) };
      const response = await fetch(API_URL.replace(/\/$/, '') + '/api/voice/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'APOLONIA service returned an error.');
      const reply = String(data.reply || '').trim();
      if (!reply) throw new Error('APOLONIA returned an empty reply.');
      history.push({ role: 'assistant', content: reply });
      history = history.slice(-8);
      persistHistory();
      processing = false;
      speakReply(reply);
    } catch (error) {
      processing = false;
      setState('idle', error.message || 'I could not reach APOLONIA.', 'Check your connection and try again.');
      if (active && !muted) setTimeout(startRecognition, 1000);
    }
  }

  async function playGeminiSpeech(text) {
    if (!API_URL) throw new Error('Speech API is not configured.');
    const response = await fetch(API_URL.replace(/\/$/, '') + '/api/voice/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: String(text || '').slice(0, 4000) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.audio) throw new Error(data.error || 'Gemini speech is unavailable.');

    const binary = atob(data.audio);
    const pcm = new Int16Array(Math.floor(binary.length / 2));
    for (let i = 0; i < pcm.length; i++) {
      const low = binary.charCodeAt(i * 2);
      const high = binary.charCodeAt(i * 2 + 1);
      pcm[i] = (high << 8) | low;
    }
    const rateMatch = String(data.mimeType || '').match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is not supported.');
    const context = new AudioContextClass({ sampleRate });
    await context.resume();
    const buffer = context.createBuffer(1, pcm.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    await new Promise((resolve, reject) => {
      source.onended = resolve;
      try { source.start(0); } catch (error) { reject(error); }
    });
    await context.close().catch(() => {});
  }

  async function speakReply(markdown) {
    const text = speechText(markdown);
    if (!text) {
      setState('idle', 'There is no speech text to play.', 'Try asking APOLONIA again.');
      if (active && !muted) setTimeout(startRecognition, 700);
      return;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    speaking = true;
    setState('speaking', 'APOLONIA is speaking…', 'Listen to the reply. The microphone reopens afterwards.');
    setPhoneme('REST', .45);
    try {
      await playGeminiSpeech(text);
      finishSpeaking();
      return;
    } catch (error) {
      console.warn('Apolonia Gemini TTS unavailable; using device speech synthesis:', error?.message || 'provider_error');
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      speaking = false;
      setState('idle', 'Neither Gemini speech nor device speech is available.', 'Check your connection or browser audio support.');
      if (active && !muted) setTimeout(startRecognition, 900);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0D80-\u0DFF]/.test(text) ? 'si-LK' : 'en-US';
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onboundary = event => {
      const match = text.slice(event.charIndex).match(/^[\p{L}']+/u);
      if (match) animateWord(match[0]);
    };
    utterance.onstart = () => setState('speaking', 'APOLONIA is speaking…', 'Audio playback started.');
    utterance.onend = finishSpeaking;
    utterance.onerror = event => {
      speaking = false;
      emit('mouth', { open: 0 });
      setPhoneme('REST', .1);
      setState('idle', 'Speech playback failed: ' + (event && event.error ? event.error : 'unknown error'), 'Check device text-to-speech settings.');
      if (active && !muted) setTimeout(startRecognition, 1200);
    };
    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      speaking = false;
      setState('idle', 'Could not start speech playback.', 'Check your browser and device text-to-speech settings.');
    }
  }

  function finishSpeaking() {
    speaking = false;
    if (phonemeTimer) clearInterval(phonemeTimer);
    emit('mouth', { open: 0 });
    setPhoneme('REST', .1);
    if (active && !muted) {
      setState('listening', 'Your turn. I’m listening.', 'Speak naturally to continue.');
      setTimeout(startRecognition, 450);
    } else {
      setState('idle', 'Voice reply complete.', 'Press start to begin another conversation.');
    }
  }

  function updateControls() {
    startButton.disabled = active;
    startLabel.textContent = active ? 'Conversation active' : 'Start conversation';
    endButton.disabled = !active;
    muteButton.disabled = !active;
    muteIcon.textContent = muted ? '▶' : 'Ⅱ';
    muteButton.setAttribute('aria-label', muted ? 'Resume microphone' : 'Pause microphone');
  }

  function setLiveAvatarStatus(message, connected = false) {
    liveAvatarStatus.textContent = message;
    liveAvatarStatus.hidden = connected;
    liveAvatarRetry.hidden = connected || !/(FAILED|NOT CONFIGURED|ERROR|DISCONNECTED|CONNECTION LOST|TIMED OUT)/i.test(message);
    avatar.classList.toggle('live-avatar-active', connected);
    if (avatarMount) avatarMount.setAttribute('aria-hidden', String(connected));
  }

  async function startLiveAvatar() {
    if (!LIVEAVATAR_API_URL) {
      setLiveAvatarStatus('LIVE AVATAR NOT CONFIGURED');
      return;
    }
    if (liveAvatarStopPromise) await liveAvatarStopPromise;
    if (liveAvatarRoom) return;
    if (liveAvatarStartPromise) return liveAvatarStartPromise;

    setLiveAvatarStatus('CONNECTING TO LIVE AVATAR…');
    liveAvatarStartPromise = (async () => {
      let sessionToken = '';
      try {
        const response = await fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'LiveAvatar returned ' + response.status);
        if (!data.livekit_url || !data.livekit_client_token || !data.session_token) {
          throw new Error('LiveAvatar returned incomplete connection details.');
        }
        sessionToken = data.session_token;
        liveAvatarSessionToken = sessionToken;

        if (data.ws_url) {
          const socket = new WebSocket(data.ws_url);
          liveAvatarSocket = socket;
          socket.addEventListener('message', event => {
            let message;
            try { message = JSON.parse(event.data); } catch (_) { return; }
            if (message?.type === 'session.state_updated' && message.state === 'connected' && !liveAvatarKeepAliveTimer) {
              liveAvatarKeepAliveTimer = window.setInterval(() => {
                if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'session.keep_alive' }));
              }, 120000);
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
            socket.addEventListener('open', () => { window.clearTimeout(timeout); resolve(); }, { once: true });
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
            track.attach(liveAvatarVideo);
            liveAvatarVideo.hidden = false;
            setLiveAvatarStatus('LIVE AVATAR VIDEO RECEIVED · STARTING…');
            liveAvatarVideo.play().then(() => {
              if (liveAvatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                setLiveAvatarStatus('', true);
              }
            }).catch(error => {
              setLiveAvatarStatus('LIVE AVATAR VIDEO PLAYBACK BLOCKED · ' + (error?.message || 'CHECK BROWSER'));
            });
          } else if (track.kind === Track.Kind.Audio) {
            const audio = track.attach();
            audio.autoplay = true;
            audio.style.display = 'none';
            liveAvatarAudioElements.add(audio);
            document.body.append(audio);
          }
        });
        room.on(RoomEvent.TrackUnsubscribed, track => {
          if (track.kind === Track.Kind.Video) {
            track.detach(liveAvatarVideo);
            liveAvatarVideo.hidden = true;
            setLiveAvatarStatus('LIVE AVATAR VIDEO DISCONNECTED');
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
          liveAvatarVideo.hidden = true;
          setLiveAvatarStatus('LIVE AVATAR CONNECTION LOST');
        });

        await room.connect(data.livekit_url, data.livekit_client_token);
        room.remoteParticipants.forEach(participant => {
          participant.trackPublications.forEach(publication => {
            if (!publication.track) return;
            if (publication.track.kind === Track.Kind.Video) {
              publication.track.attach(liveAvatarVideo);
              liveAvatarVideo.hidden = false;
              setLiveAvatarStatus('LIVE AVATAR VIDEO RECEIVED · STARTING…');
              liveAvatarVideo.play().catch(error => setLiveAvatarStatus('LIVE AVATAR VIDEO PLAYBACK BLOCKED · ' + (error?.message || 'CHECK BROWSER')));
            } else if (publication.track.kind === Track.Kind.Audio) {
              const audio = publication.track.attach();
              audio.autoplay = true;
              audio.style.display = 'none';
              liveAvatarAudioElements.add(audio);
              document.body.append(audio);
            }
          });
        });
        if (liveAvatarVideo.hidden) setLiveAvatarStatus('LIVE AVATAR CONNECTED · WAITING FOR VIDEO TRACK');
        else if (liveAvatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) setLiveAvatarStatus('', true);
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
        liveAvatarAudioElements.forEach(audio => { try { audio.pause(); audio.remove(); } catch (_) {} });
        liveAvatarAudioElements.clear();
        const token = liveAvatarSessionToken || sessionToken;
        liveAvatarSessionToken = '';
        if (token) {
          fetch(LIVEAVATAR_API_URL.replace(/\/$/, '') + '/api/liveavatar/stop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_token: token })
          }).catch(() => {});
        }
        liveAvatarVideo.hidden = true;
        setLiveAvatarStatus('LIVE AVATAR FAILED · ' + (error?.message || 'CONNECTION ERROR'));
        console.warn('APOLONIA LiveAvatar connection failed:', error?.message || error);
      }
    })().finally(() => { liveAvatarStartPromise = null; });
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
      if (room) { try { await room.disconnect(); } catch (_) {} }
      liveAvatarAudioElements.forEach(audio => {
        try { audio.pause(); audio.srcObject = null; audio.remove(); } catch (_) {}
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
      liveAvatarVideo.pause();
      liveAvatarVideo.srcObject = null;
      liveAvatarVideo.hidden = true;
      setLiveAvatarStatus('PRESS START TO CONNECT LIVE AVATAR');
    })().finally(() => { liveAvatarStopPromise = null; });
    return liveAvatarStopPromise;
  }

  function startConversation() {
    if (!SpeechRecognition) {
      setState('idle', 'This browser does not support voice recognition.', 'Open APOLONIA Voice in Chrome for the best experience.');
      return;
    }
    active = true;
    muted = false;
    updateControls();
    startRecognition();
    void startLiveAvatar();
  }

  function endConversation() {
    active = false;
    muted = false;
    processing = false;
    speaking = false;
    void stopLiveAvatar();
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
      recognition = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (phonemeTimer) clearInterval(phonemeTimer);
    emit('mouth', { open: 0 });
    setPhoneme('REST', .08);
    setState('idle', 'Conversation ended.', 'Press start when you want to talk again.');
    updateControls();
  }

  function toggleMute() {
    if (!active) return;
    muted = !muted;
    if (muted) {
      if (recognition) {
        try { recognition.stop(); } catch (_) {}
      }
      setState('idle', 'Microphone paused.', 'Resume when you are ready to speak.');
    } else {
      startRecognition();
    }
    updateControls();
  }

  startButton.addEventListener('click', startConversation);
  endButton.addEventListener('click', endConversation);
  muteButton.addEventListener('click', toggleMute);
  window.addEventListener('pagehide', () => {
    void stopLiveAvatar();
    active = false;
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  });

  window.ApoloniaVoice = { startConversation, endConversation, isActive: () => active, sessionId, getRecentContext: () => history.slice(-8).map(item => ({ role: item.role, content: String(item.content || '').slice(0, 900) })) };
  updateComponents('idle');
  setState('idle', 'Your voice assistant is standing by.', 'Press start and allow microphone access.');
  updateControls();
})();
