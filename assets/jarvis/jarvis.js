/* Apokolips APOLONIA AI — progressive enhancement; no desktop access from browser */
(() => {
  'use strict';
  if (window.__APO_APOLONIA_LOADED__) return;
  window.__APO_APOLONIA_LOADED__ = true;

  const API_URL = window.APOKOLIPS_APOLONIA_API || window.APOKOLIPS_JARVIS_API || '';
  const VISION_API_URL = window.APOKOLIPS_APOLONIA_VISION_API || '';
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
    brandText.append(make('strong', {}, 'APOLONIA AI'), make('small', {}, 'PERSONAL COMPANION · TEXT'));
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

    const body = make('div', { className: 'j-body', 'aria-live': 'polite' });
    const welcome = make('div', { className: 'j-welcome' });
    welcome.append(make('h2', {}, 'A quieter space to think.'), make('p', {}, 'I’m here whenever you need a hand. Write naturally, or open Voice when you’d like a live conversation with APOLONIA.'));
    body.append(welcome);

    const compose = make('form', { className: 'j-compose' });
    const imagePicker = make('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', 'aria-label': 'Choose an image for APOLONIA AI' });
    imagePicker.style.display = 'none';
    const attachImage = make('button', { type: 'button', 'aria-label': 'Attach an image' }, 'IMAGE');
    const modeSelect = make('select', { className: 'j-mode-select', 'aria-label': 'Choose assistant mode', title: 'Choose an assistant mode' });
    const modeOptions = [
      ['general', 'GENERAL'], ['teacher', 'TEACHER'], ['coding', 'CODING'],
      ['research', 'RESEARCH'], ['writing', 'WRITING'], ['prompt-engineering', 'PROMPT LAB'],
      ['multi-agent', 'MULTI-PERSPECTIVE'], ['catholic-study', 'CATHOLIC STUDY']
    ];
    modeOptions.forEach(([value, label]) => modeSelect.append(make('option', { value }, label)));
    try {
      const savedMode = localStorage.getItem('apolonia:assistant-mode:v1');
      if (modeOptions.some(([value]) => value === savedMode)) modeSelect.value = savedMode;
    } catch (_) {}
    modeSelect.addEventListener('change', () => {
      try { localStorage.setItem('apolonia:assistant-mode:v1', modeSelect.value); } catch (_) {}
      setStatus('MODE SELECTED · ' + modeSelect.options[modeSelect.selectedIndex].text, true);
    });
    const input = make('input', { type: 'text', placeholder: 'Message APOLONIA AI…', autocomplete: 'off', 'aria-label': 'Message APOLONIA AI' });
    const compare = make('button', { type: 'submit', className: 'j-compare-btn' }, 'COMPARE');
    const send = make('button', { type: 'submit' }, 'SEND');
    attachImage.addEventListener('click', () => imagePicker.click());
    imagePicker.addEventListener('change', () => {
      const file = imagePicker.files && imagePicker.files[0];
      attachImage.textContent = file ? 'IMAGE ✓' : 'IMAGE';
      attachImage.title = file ? file.name : 'Attach an image';
      if (file) setStatus('IMAGE READY · ADD A QUESTION OR PRESS SEND', true);
    });
    compose.append(imagePicker, modeSelect, input, attachImage, compare, send);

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
    const note = make('div', { className: 'j-note' }, 'Microphone access is used only after you press “Start listening”. Browser voice recognition availability varies by device. Open APOLONIA Voice for the live avatar experience.');
    panel.append(head, status, body, compose, tools, note);
    root.append(launch, panel);
    document.body.append(root);

    function setStatus(message, ready = false) {
      statusText.textContent = message;
      status.classList.toggle('j-ready', ready);
    }
    function open() {
      panel.classList.add('j-open');
      launch.setAttribute('aria-expanded', 'true');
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
      utterance.lang = /[\u0D80-\u0DFF]/.test(plainText(message)) ? 'si-LK' : 'en-US';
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
        utterance.lang = /[\u0D80-\u0DFF]/.test(plainText(message)) ? 'si-LK' : 'en-US';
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

    async function sendMessage(message, options = {}) {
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
        const payload = { message: clean, sessionId, mode: modeSelect.value, compareModels: options.compareModels === true, history: [] };
        const encoder = new TextEncoder();
        // Keep recent context bounded for reliable requests, including UTF-8 Sinhala
        // and other multibyte text, while preserving the latest conversation turns.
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
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 413) {
            throw new Error(data.error || 'This conversation is too large. Please start a new chat to continue.');
          }
          throw new Error(data.error || 'Assistant service returned ' + response.status);
        }
        if (data.comparison === true && Array.isArray(data.results)) {
          pending.remove();
          const transcript = data.results.map(result => {
            const label = String(result.provider || 'Provider').toUpperCase();
            const output = result.ok && typeof result.reply === 'string' ? result.reply : (result.error || 'No response.');
            const card = addMessage('', 'ai');
            renderMarkdown(card, '**' + label + '**\\n\\n' + output);
            if (result.ok) addSpeakerControl(card, output);
            return label + ': ' + output;
          }).join('\\n\\n');
          chatHistory.push({ role: 'assistant', content: 'Model comparison results:\\n' + transcript });
          persistChatHistory();
          const succeeded = data.results.filter(result => result.ok).length;
          setStatus('MODEL COMPARISON COMPLETE · ' + succeeded + '/' + data.results.length + ' RESPONDED', succeeded > 0);
          body.scrollTop = body.scrollHeight;
          return;
        }
        const reply = typeof data.reply === 'string' ? data.reply : 'The assistant service returned an unsupported response.';
        renderMarkdown(pending, reply);
        chatHistory.push({ role: 'assistant', content: reply });
        persistChatHistory();
        addSpeakerControl(pending, reply);
        setStatus('CONNECTED · READY', true);
      } catch (error) {
        pending.textContent = error?.message || 'I could not reach the APOLONIA AI service. Please try again later.';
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
        sendMessage(input.value, { compareModels: event.submitter === compare });
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.classList.contains('j-open')) hidePanel();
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
