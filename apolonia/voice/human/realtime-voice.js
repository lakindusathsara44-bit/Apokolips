/* Hybrid voice control: browser speech input + Groq primary/OpenAI fallback + existing speech output. */
(() => {
  'use strict';
  const button = document.getElementById('realtimeButton');
  const note = document.getElementById('humanToolStatus');
  if (!button) return;

  function sync() {
    const active = Boolean(window.ApoloniaVoice?.isActive?.());
    button.textContent = active ? 'End hybrid voice' : 'Try hybrid voice';
  }

  button.addEventListener('click', () => {
    const voice = window.ApoloniaVoice;
    if (!voice) {
      if (note) note.textContent = 'Hybrid voice is still loading. Please try again.';
      return;
    }
    if (voice.isActive()) {
      voice.endConversation();
      sync();
      return;
    }
    voice.startConversation();
    sync();
  });

  window.addEventListener('apolonia:state', sync);
  window.addEventListener('pagehide', () => {
    if (window.ApoloniaVoice?.isActive?.()) window.ApoloniaVoice.endConversation();
  });
  sync();
})();
