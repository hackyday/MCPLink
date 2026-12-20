(() => {
  'use strict';
  const strip = document.getElementById('chat-thread-strip');
  const input = document.getElementById('chat-input');
  if (!strip || !input || document.getElementById('zs-find-prompts')) return;

  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const root = make('div', '', 'zs-prompt-finder');
  const trigger = make('button', 'Find a past prompt', 'btn-outline sm zs-prompt-finder-toggle');
  trigger.type = 'button';
  trigger.id = 'zs-find-prompts';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'zs-prompt-finder-panel');
  const panel = make('div', '', 'zs-prompt-finder-panel');
  panel.id = 'zs-prompt-finder-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Find a past prompt');
  const search = make('input', '', 'zs-prompt-finder-input');
  search.type = 'search';
  search.setAttribute('aria-label', 'Search prompts you sent');
  search.placeholder = 'Search prompts you sent…';
  search.autocomplete = 'off';
  const feedback = make('p', '', 'zs-prompt-finder-hint');
  feedback.setAttribute('role', 'status');
  const results = make('ul', '', 'zs-prompt-finder-list');
  panel.append(search, feedback, results);
  root.append(trigger, panel);
  strip.after(root);

  function savedPrompts() {
    try {
      const raw = JSON.parse(localStorage.getItem('zs_chat_threads_v1') || '{}');
      if (!Array.isArray(raw.threads)) return [];
      const seen = new Set();
      return raw.threads.slice(0, 12).flatMap(thread => {
        if (!Array.isArray(thread?.messages)) return [];
        const title = typeof thread.title === 'string' ? thread.title.slice(0, 100) : 'Chat';
        return thread.messages.slice(-40).reverse().flatMap(message => {
          if (message?.role !== 'user' || typeof message.content !== 'string') return [];
          const text = message.content.trim();
          if (!text || seen.has(text)) return [];
          seen.add(text);
          return [{ text, title }];
        });
      });
    } catch { return []; }
  }
  function close(restoreFocus = true) {
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }
  function applyPrompt(text) {
    if (input.value.trim()) return;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    close(false);
    input.focus({preventScroll:true});
  }
  function render() {
    const all = savedPrompts();
    const query = search.value.trim().toLocaleLowerCase();
    const tokens = query.split(/\s+/).filter(Boolean).slice(0, 12);
    const found = all.filter(({ text }) => {
      const folded = text.toLocaleLowerCase();
      return tokens.every(t => folded.includes(t));
    });
    results.replaceChildren();
    feedback.textContent = !all.length ? 'Prompts you send in Studio Chat will appear here.' :
      !found.length ? 'No prompts match that search.' :
      query ? found.length + (found.length === 1 ? ' match' : ' matches') :
      'Recent prompts from your saved chats. Nothing is sent.';
    const copy = !!input.value.trim();
    for (const { text, title } of found.slice(0, 8)) {
      const row = make('li', '', 'zs-prompt-finder-row');
      const desc = make('div', '', 'zs-prompt-finder-description');
      const preview = make('span', text, 'zs-prompt-finder-text');
      const source = make('small', title, 'zs-prompt-finder-source');
      desc.append(preview, source);
      const use = make('button', copy ? 'Copy' : 'Use', 'btn-outline sm');
      use.type = 'button';
      use.setAttribute('aria-label', (copy ? 'Copy prompt from ' : 'Use prompt from ') + title);
      use.addEventListener('click', async () => {
        if (!input.value.trim() && !copy) { applyPrompt(text); return; }
        try {
          await navigator.clipboard.writeText(text);
          feedback.textContent = 'Prompt copied. Your draft is unchanged.';
        } catch {
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(preview);
            sel.removeAllRanges();
            sel.addRange(range);
          }
          feedback.textContent = 'Copy the selected prompt with Ctrl+C. Your draft is unchanged.';
        }
      });
      row.append(desc, use);
      results.append(row);
    }
  }
  trigger.addEventListener('click', () => {
    if (!panel.hidden) { close(); return; }
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    render();
    search.focus({preventScroll:true});
  });
  search.addEventListener('input', render);
  input.addEventListener('input', () => { if (!panel.hidden) render(); });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); event.stopPropagation(); close(); }
  });

  // Studio Chat already owns the busy state. Observe it without polling or
  // touching the model request, so an idle or canceled run never looks active.
  const stop = document.getElementById('btn-chat-stop');
  if (stop) {
    const working = make('span', '', 'zs-chat-still-working');
    working.hidden = true;
    working.setAttribute('role', 'status');
    stop.before(working);
    let started = null;
    let cancelled = false;
    let timer = null;
    const delay = 8000;
    const update = () => {
      clearTimeout(timer);
      if (stop.hidden) {
        started = null;
        cancelled = false;
      } else if (started === null) {
        started = performance.now();
      }
      if (started === null || cancelled || document.hidden) {
        working.hidden = true;
        working.textContent = '';
        return;
      }
      const remaining = delay - (performance.now() - started);
      if (remaining > 0) {
        working.hidden = true;
        timer = setTimeout(update, remaining);
      } else if (working.hidden) {
        working.hidden = false;
        working.textContent = 'Still working…';
      }
    };
    stop.addEventListener('click', () => { cancelled = true; update(); }, {capture:true});
    new MutationObserver(update).observe(stop, {attributes:true, attributeFilter:['hidden']});
    document.addEventListener('visibilitychange', update);
    update();
  }
})();
