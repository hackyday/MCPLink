/* SPDX-License-Identifier: GPL-3.0-or-later */
(() => {
  'use strict';
  const root = document.getElementById('zs-tour');
  const replay = document.getElementById('guide-tour');
  const shell = document.querySelector('.app-shell');
  // Older running servers may not know the new routes yet. Never cover the app
  // without tour styles, and do not count a failed load as the first showing.
  if (!root || !replay || !shell || !getComputedStyle(root).getPropertyValue('--zt-loaded')) return;

  const find = selector => root.querySelector(selector);
  const steps = [
    ['Open ZeroScript', 'Keep this app running. Open your game in Roblox Studio and look for “Studio ready” at the top right of ZeroScript.'],
    ['Open your AI website', 'Start a new chat on ChatGPT or another supported site. Use the browser where you installed the ZeroScript extension.'],
    ['Click Start agent', 'Find the ZeroScript bar just above the message box. Try the highlighted button here. This preview won’t start a real session.'],
    ['Look for “Agent active”', 'Once your game is connected and the agent is active, send your first request. To replay this tour, go to Home → Quick Guide.']
  ];
  const key = 'zs.quickTour.v1';
  const skip = find('#zt-skip');
  const back = find('#zt-back');
  const next = find('#zt-next');
  const demo = find('#zt-demo');
  const logo = document.querySelector('.zs-splash-logo');
  if (logo) root.querySelectorAll('.zt-logo').forEach(img => { img.src = logo.src; });
  let step = 0;
  let previousFocus;
  let wasInert;

  function remember(value) {
    try { localStorage.setItem(key, value); }
    catch { try { sessionStorage.setItem(key, value); } catch {} }
  }

  function seen() {
    try { if (localStorage.getItem(key)) return true; } catch {}
    try { return Boolean(sessionStorage.getItem(key)); } catch { return false; }
  }

  function render(index) {
    step = index;
    const last = step === steps.length - 1;
    root.dataset.step = String(step + 1);
    find('#zt-count').textContent = (step + 1) + ' of ' + steps.length;
    root.querySelectorAll('.zt-track i').forEach((el, i) => el.classList.toggle('filled', i <= step));
    find('#zt-title').textContent = steps[step][0];
    find('#zt-caption').textContent = steps[step][1];
    find('.zt-desktop').hidden = step !== 0;
    find('.zt-browser').hidden = step === 0;
    find('.zt-status span').textContent = last ? 'Agent active' : 'Standby';
    find('.zt-composer span').textContent = last ? 'What’s in my game?' : 'Ask anything';
    find('.zt-new').hidden = !last;
    demo.disabled = step !== 2;
    demo.hidden = last;
    back.hidden = step === 0;
    next.textContent = last ? 'Done' : 'Next →';
    (step === 2 ? demo : next).focus({ preventScroll: true });
    root.scrollTop = 0;
  }

  function openTour() {
    if (!root.hidden) return;
    previousFocus = document.activeElement;
    wasInert = shell.inert;
    shell.inert = true;
    root.hidden = false;
    render(0);
    document.addEventListener('keydown', onKey, true);
  }

  function closeTour(reason) {
    root.hidden = true;
    document.removeEventListener('keydown', onKey, true);
    shell.inert = wasInert;
    remember(reason);
    const target = previousFocus?.isConnected && previousFocus !== document.body
      ? previousFocus : shell.querySelector('.nav-item.active');
    target?.focus({ preventScroll: true });
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeTour('skipped');
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation(); // Don't open the command palette behind the tour.
    } else if (event.key === 'Tab') {
      const inside = root.contains(document.activeElement);
      if (!inside || document.activeElement === (event.shiftKey ? skip : next)) {
        event.preventDefault();
        (event.shiftKey ? next : skip).focus();
      }
    }
  }

  skip.addEventListener('click', () => closeTour('skipped'));
  back.addEventListener('click', () => { if (step) render(step - 1); });
  next.addEventListener('click', () => step === steps.length - 1 ? closeTour('done') : render(step + 1));
  demo.addEventListener('click', () => render(3));
  replay.addEventListener('click', openTour);
  replay.hidden = false;

  if (seen()) return;
  // Synchronize with the existing splash (including its failsafe). No startup
  // requests, delay, or mutation of boot state. Observe once, not on every tick.
  function firstLaunch() {
    if (seen()) return;
    openTour();
    remember('shown');
  }
  const html = document.documentElement;
  if (html.hasAttribute('data-booting')) {
    const observer = new MutationObserver(() => {
      if (html.hasAttribute('data-booting')) return;
      observer.disconnect();
      firstLaunch();
    });
    observer.observe(html, { attributes: true, attributeFilter: ['data-booting'] });
  } else firstLaunch();
})();
