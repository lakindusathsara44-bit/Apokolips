/* APOLONIA AI — Glass Iris interface adapter.
 * Keeps the existing secure chat, vision, voice and app-control handlers intact.
 */
(() => {
  'use strict';
  const enhance = () => {
    const root = document.getElementById('apo-jarvis-root');
    const panel = document.getElementById('apo-jarvis-panel');
    if (!root || !panel || panel.dataset.glassIrisReady === 'true') return;
    panel.dataset.glassIrisReady = 'true';
    root.classList.add('gi-root');
    panel.classList.add('gi-panel');

    const head = panel.querySelector('.j-head');
    const brand = panel.querySelector('.j-brand');
    const body = panel.querySelector('.j-body');
    const welcome = panel.querySelector('.j-welcome');
    const compose = panel.querySelector('.j-compose');
    const input = compose?.querySelector('input[type="text"]');
    const send = compose?.querySelector('button[type="submit"]');
    const tools = panel.querySelector('.j-tools');
    if (!head || !body || !welcome || !compose || !input || !send) return;

    const descriptor = document.createElement('span');
    descriptor.className = 'gi-descriptor';
    descriptor.textContent = 'PERSONAL AI COMPANION';
    brand?.append(descriptor);

    const kicker = document.createElement('div');
    kicker.className = 'gi-kicker';
    kicker.innerHTML = '<span class="gi-live-dot"></span><span>APOLONIA INTELLIGENCE</span><span class="gi-kicker-divider"></span><span>READY WHEN YOU ARE</span>';
    const orb = document.createElement('div');
    orb.className = 'gi-orb-wrap';
    orb.setAttribute('aria-hidden', 'true');
    orb.innerHTML = '<div class="gi-orb"><span class="gi-orb-core"></span><span class="gi-orb-ring"></span><span class="gi-orb-shine"></span></div>';
    const title = welcome.querySelector('h2');
    const copy = welcome.querySelector('p');
    if (title) title.textContent = "WHAT'S ON YOUR MIND?";
    if (copy) copy.textContent = 'Ask questions, explore ideas, write code, or get help with your projects. Let’s make something real.';
    welcome.prepend(orb);
    welcome.prepend(kicker);
    welcome.classList.add('gi-welcome');

    const suggestions = [
      {icon:'⌘',tone:'blue',title:'Explore an idea',detail:'Think through something new',prompt:'Help me explore an idea: '},
      {icon:'⌁',tone:'violet',title:'Build something',detail:'Plan or improve a project',prompt:'Help me plan and build a project: '},
      {icon:'◉',tone:'cyan',title:'Learn something',detail:'Understand a topic clearly',prompt:'Teach me about: '}
    ];
    const cards = document.createElement('div');
    cards.className = 'gi-cards';
    cards.setAttribute('aria-label','Suggested prompts');
    suggestions.forEach(item => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gi-card';
      const icon = document.createElement('span');
      icon.className = 'gi-card-icon ' + item.tone;
      icon.textContent = item.icon;
      const copyBox = document.createElement('span');
      copyBox.className = 'gi-card-copy';
      const strong = document.createElement('strong');
      strong.textContent = item.title;
      const small = document.createElement('small');
      small.textContent = item.detail;
      copyBox.append(strong, small);
      card.append(icon, copyBox);
      card.addEventListener('click', () => {
        input.value = item.prompt;
        input.focus({preventScroll:true});
      });
      cards.append(card);
    });

    const history = document.createElement('section');
    history.className = 'gi-history';
    const historyHead = document.createElement('div');
    historyHead.className = 'gi-history-head';
    const historyTitle = document.createElement('h3');
    historyTitle.textContent = 'Recent prompts';
    const historyHint = document.createElement('span');
    historyHint.textContent = 'ON THIS DEVICE';
    historyHead.append(historyTitle, historyHint);
    const historyList = document.createElement('div');
    historyList.className = 'gi-history-list';
    let saved = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('apolonia:conversation-context:v1') || 'null');
      if (Array.isArray(parsed?.messages)) saved = parsed.messages.filter(x => x && x.role === 'user' && typeof x.content === 'string').slice(-3).reverse();
    } catch (_) {}
    if (saved.length) {
      saved.forEach(entry => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'gi-history-item';
        const text = document.createElement('span');
        text.textContent = entry.content.slice(0,110);
        const arrow = document.createElement('span');
        arrow.className = 'gi-history-arrow';
        arrow.textContent = '↗';
        item.append(text, arrow);
        item.addEventListener('click', () => {
          input.value = entry.content;
          input.focus({preventScroll:true});
        });
        historyList.append(item);
      });
    } else {
      const empty = document.createElement('p');
      empty.className = 'gi-history-empty';
      empty.textContent = 'Your recent prompts will appear here on this device.';
      historyList.append(empty);
    }
    history.append(historyHead, historyList);
    welcome.after(cards, history);

    const inputWrap = document.createElement('div');
    inputWrap.className = 'gi-input-wrap';
    input.parentNode.insertBefore(inputWrap, input);
    inputWrap.append(input);
    input.placeholder = 'Message APOLONIA AI…';
    input.setAttribute('aria-label','Message APOLONIA AI');
    send.textContent = '↑';
    send.setAttribute('aria-label','Send message');
    compose.classList.add('gi-compose');
    compose.setAttribute('aria-label','Message APOLONIA AI');

    const composeHint = document.createElement('div');
    composeHint.className = 'gi-compose-hint';
    composeHint.textContent = 'APOLONIA can make mistakes. Check important information.';
    compose.after(composeHint);

    if (tools) {
      tools.classList.add('gi-tools');
      const listen = tools.querySelector('.j-listen');
      if (listen) listen.textContent = '🎙 Voice';
      const stop = [...tools.querySelectorAll('button')].find(b => /stop voice/i.test(b.textContent));
      if (stop) stop.textContent = '■ Stop voice';
      const hide = [...tools.querySelectorAll('button')].find(b => /go back/i.test(b.textContent));
      if (hide) hide.textContent = 'Close chat';
      const contacts = [...tools.querySelectorAll('button')].find(b => /trusted contacts/i.test(b.textContent));
      if (contacts) contacts.textContent = 'Trusted contacts';
    }

    const route = location.pathname.replace(/\/+$/, '');
    if (route === '/apolonia' || new URLSearchParams(location.search).get('assistant') === 'apolonia') {
      panel.classList.add('j-open');
      root.classList.add('gi-route-open');
      const launch = document.getElementById('apo-jarvis-launch');
      if (launch) launch.hidden = true;
      document.body.classList.add('gi-body-lock');
    }
    const observer = new MutationObserver(() => {
      const open = panel.classList.contains('j-open');
      root.classList.toggle('gi-route-open', open && (route === '/apolonia'));
      document.body.classList.toggle('gi-body-lock', open && (route === '/apolonia'));
    });
    observer.observe(panel, {attributes:true,attributeFilter:['class']});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enhance, {once:true});
  else enhance();
})();
