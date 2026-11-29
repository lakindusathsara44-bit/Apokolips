/* Bridges prior Apolonia chat context into Realtime without exposing credentials. */
(() => {
  'use strict';
  let supplied = null;

  function clean(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(-8).flatMap(item => {
      if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return [];
      const content = item.content.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 900);
      return content ? [{ role: item.role, content }] : [];
    });
  }

  function setContext(value) {
    if (Array.isArray(value)) supplied = { summary: '', messages: clean(value) };
    else supplied = {
      summary: typeof value?.summary === 'string' ? value.summary.slice(0, 1600) : '',
      messages: clean(value?.messages)
    };
  }

  function getContext() {
    if (supplied) return supplied;
    try {
      if (typeof window.APOLONIA_CONVERSATION_CONTEXT === 'object' && window.APOLONIA_CONVERSATION_CONTEXT) {
        const external = window.APOLONIA_CONVERSATION_CONTEXT;
        return {
          summary: typeof external.summary === 'string' ? external.summary.slice(0, 1600) : '',
          messages: clean(external.messages)
        };
      }
      if (typeof window.ApoloniaChat?.getRecentMessages === 'function') {
        return { summary: '', messages: clean(window.ApoloniaChat.getRecentMessages()) };
      }
    } catch (error) {
      console.warn('Apolonia memory bridge could not read host context:', error);
    }
    return {
      summary: '',
      messages: clean(window.ApoloniaVoice?.getRecentContext?.() || [])
    };
  }

  window.ApoloniaMemorySync = { setContext, getContext };
})();
