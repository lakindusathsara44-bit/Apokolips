/* Secure optional WebRTC Realtime mode. The permanent API key never reaches this file. */
(() => {
  'use strict';
  const button = document.getElementById('realtimeButton');
  const note = document.getElementById('humanToolStatus');
  if (!button) return;

  const apiBase = String(window.APOKOLIPS_APOLONIA_API || '').replace(/\/$/, '');
  const tokenPath = window.APOLONIA_REALTIME_TOKEN_PATH || '/api/realtime/session';
  let pc = null;
  let mic = null;
  let channel = null;
  let remoteAudio = null;
  let connecting = false;
  let savedContext = { summary: '', messages: [] };

  function say(message) {
    if (note) note.textContent = message;
  }

  function setState(state) {
    window.dispatchEvent(new CustomEvent('apolonia:state', { detail: { state } }));
  }

  function remember(role, text) {
    const content = String(text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 900);
    if (!content) return;
    const messages = [...(savedContext.messages || []), { role, content }].slice(-8);
    savedContext = { summary: savedContext.summary || '', messages };
    window.ApoloniaMemorySync?.setContext?.(savedContext);
  }

  async function disconnect(message = 'Real-time session ended. Standard voice remains available.') {
    if (channel) channel.close();
    if (pc) pc.close();
    if (mic) mic.getTracks().forEach(track => track.stop());
    if (remoteAudio) {
      remoteAudio.pause();
      remoteAudio.srcObject = null;
      remoteAudio.remove();
    }
    channel = null;
    pc = null;
    mic = null;
    remoteAudio = null;
    button.textContent = 'Try real-time voice';
    setState('idle');
    say(message);
  }

  button.addEventListener('click', async () => {
    if (pc) return disconnect();
    if (connecting) return;
    if (!apiBase) {
      say('Real-time voice needs a secure session endpoint. Standard voice remains available.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      say('This browser does not support WebRTC microphone sessions.');
      return;
    }

    connecting = true;
    button.disabled = true;
    try {
      if (window.ApoloniaVoice?.isActive()) window.ApoloniaVoice.endConversation();
      savedContext = window.ApoloniaMemorySync?.getContext?.() || {
        summary: '',
        messages: window.ApoloniaVoice?.getRecentContext?.() || []
      };

      say('Requesting a short-lived secure voice session…');
      const tokenResponse = await fetch(apiBase + tokenPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: savedContext })
      });
      const tokenData = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok) {
        throw new Error(tokenData.error || 'Realtime session endpoint returned HTTP ' + tokenResponse.status + '.');
      }

      const secret = tokenData.client_secret?.value || tokenData.value;
      if (!secret) throw new Error('The server did not return a short-lived client secret.');
      const model = tokenData.model || window.APOLONIA_REALTIME_MODEL || 'gpt-realtime';

      pc = new RTCPeerConnection();
      remoteAudio = document.createElement('audio');
      remoteAudio.autoplay = true;
      remoteAudio.playsInline = true;
      remoteAudio.hidden = true;
      document.body.appendChild(remoteAudio);
      pc.ontrack = event => { remoteAudio.srcObject = event.streams[0]; };

      mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      mic.getAudioTracks().forEach(track => pc.addTrack(track, mic));
      channel = pc.createDataChannel('oai-events');

      channel.addEventListener('open', () => {
        button.textContent = 'End real-time voice';
        say('Connected. Apolonia has your recent conversation context. Speak naturally.');
        setState('listening');
      });

      channel.addEventListener('message', event => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'input_audio_buffer.speech_started') setState('listening');
          if (data.type === 'response.created') setState('thinking');

          // GA Realtime event names.
          if (data.type === 'response.output_audio.delta') {
            setState('speaking');
            window.dispatchEvent(new CustomEvent('apolonia:mouth', {
              detail: { open: .28 + Math.random() * .42 }
            }));
          }
          if (data.type === 'conversation.item.input_audio_transcription.completed') {
            remember('user', data.transcript);
          }
          if (data.type === 'response.output_audio_transcript.done') {
            remember('assistant', data.transcript);
          }
          if (data.type === 'response.done') {
            window.dispatchEvent(new CustomEvent('apolonia:mouth', { detail: { open: 0 } }));
            setState('listening');
          }
          if (data.type === 'error') {
            const message = data.error?.message || 'Realtime session reported an error.';
            say(message.slice(0, 240));
          }
        } catch (_) {
          // Ignore non-JSON or unknown provider events.
        }
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const answer = await fetch(
        'https://api.openai.com/v1/realtime/calls?model=' + encodeURIComponent(model),
        {
          method: 'POST',
          body: offer.sdp,
          headers: {
            Authorization: 'Bearer ' + secret,
            'Content-Type': 'application/sdp'
          }
        }
      );
      if (!answer.ok) {
        throw new Error('Realtime connection failed: ' + (await answer.text()).slice(0, 220));
      }
      await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
      pc.addEventListener('connectionstatechange', () => {
        if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
          disconnect('Realtime connection closed. You can try again or use standard voice.');
        }
      });
    } catch (error) {
      await disconnect(error.message || 'Could not start real-time voice.');
    } finally {
      connecting = false;
      button.disabled = false;
    }
  });

  window.addEventListener('pagehide', () => disconnect('Voice session closed.'));
})();
