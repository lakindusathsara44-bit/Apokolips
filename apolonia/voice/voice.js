(() => {
  'use strict';
  const API_URL = window.APOKOLIPS_APOLONIA_API || '';
  const sessionId = window.crypto && typeof window.crypto.randomUUID === 'function' ? window.crypto.randomUUID() : 'apolonia-' + Date.now();
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const avatar = document.getElementById('globeWrap');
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
      const payload = { message, sessionId, history: recent.slice(0, -1) };
      const response = await fetch(API_URL.replace(/\/$/, '') + '/api/chat', {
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
    const response = await fetch(API_URL.replace(/\\/$/, '') + '/api/voice/speech', {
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
    const rateMatch = String(data.mimeType || '').match(/rate=(\\d+)/i);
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

  function startConversation() {
    if (!SpeechRecognition) {
      setState('idle', 'This browser does not support voice recognition.', 'Open APOLONIA Voice in Chrome for the best experience.');
      return;
    }
    active = true;
    muted = false;
    updateControls();
    startRecognition();
  }

  function endConversation() {
    active = false;
    muted = false;
    processing = false;
    speaking = false;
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
    active = false;
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  });

  window.ApoloniaVoice = { endConversation, isActive: () => active, sessionId, getRecentContext: () => history.slice(-8).map(item => ({ role: item.role, content: String(item.content || '').slice(0, 900) })) };
  updateComponents('idle');
  setState('idle', 'Your voice assistant is standing by.', 'Press start and allow microphone access.');
  updateControls();
})();
