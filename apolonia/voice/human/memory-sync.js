/* Local, user-controlled context bridge for Apolonia text and voice sessions. */
(() => {
  'use strict';
  const STORAGE_KEY = 'apolonia:conversation-context:v1';
  let supplied = null;
  function clean(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(-8).flatMap(item => {
      if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return [];
      const content = item.content.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 900);
      return content ? [{ role: item.role, content }] : [];
    });
  }
  function normalize(value) {
    return {
      summary: typeof value?.summary === 'string' ? value.summary.replace(/[\u0000-\u001f]/g, ' ').slice(0, 1600) : '',
      messages: clean(value?.messages)
    };
  }
  function setContext(value) {
    supplied = normalize(Array.isArray(value) ? { messages: value } : value);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(supplied)); } catch (_) {}
  }
  function getContext() {
    if (supplied) return supplied;
    try {
      if (window.APOLONIA_CONVERSATION_CONTEXT && typeof window.APOLONIA_CONVERSATION_CONTEXT === 'object') return normalize(window.APOLONIA_CONVERSATION_CONTEXT);
      if (typeof window.ApoloniaChat?.getRecentMessages === 'function') return normalize({ messages: window.ApoloniaChat.getRecentMessages() });
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return normalize(JSON.parse(stored));
    } catch (error) {
      console.warn('Apolonia memory bridge could not read local context:', error);
    }
    return normalize({ messages: window.ApoloniaVoice?.getRecentContext?.() || [] });
  }
  function appendTurn(role, content) {
    if (!['user', 'assistant'].includes(role) || typeof content !== 'string' || !content.trim()) return;
    const current = getContext();
    current.messages = clean([...(current.messages || []), { role, content }]);
    supplied = current;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch (_) {}
  }
  function clear() {
    supplied = null;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
  }
  window.ApoloniaMemorySync = { setContext, getContext, appendTurn, clear };
  const clearButton = document.getElementById('clearMemoryButton');
  if (clearButton) clearButton.addEventListener('click', () => {
    clear();
    const status = document.getElementById('humanToolStatus');
    if (status) status.textContent = 'Saved local conversation context cleared.';
  });
})();