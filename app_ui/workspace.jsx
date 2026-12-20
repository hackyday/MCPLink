/* SPDX-License-Identifier: GPL-3.0-or-later */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { motion, MotionConfig, useReducedMotion, animate } from 'motion/react';
import layout from './shell-layout.json';

let navigate = () => {};
let setAmbient = () => {};
let enabled = true;
let panelAnimation;
const aliases = { class: 'className', tabindex: 'tabIndex', viewbox: 'viewBox', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule' };

function sendWindowAction(action) {
  return fetch('/api/window', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  }).then((r) => r.json()).catch(() => ({ ok: false }));
}

function WindowBar() {
  const [maximized, setMaximized] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    sendWindowAction('state').then((r) => {
      if (r && typeof r.maximized === 'boolean') setMaximized(r.maximized);
    });
  }, []);

  const hoverSpring = reduced ? undefined : { scale: 1.07, y: -0.5 };
  const tapSpring = reduced ? undefined : { scale: 0.92 };

  return (
    <div
      className="winbar"
      id="zs-winbar"
      onMouseDown={(e) => {
        if (e.button === 0 && !e.target.closest('button')) sendWindowAction('start_drag');
      }}
      onDoubleClick={(e) => {
        if (!e.target.closest('button')) {
          sendWindowAction('toggle_maximize').then((r) => r && setMaximized(!!r.maximized));
        }
      }}
    >
      <div className="winbar-left">
        <img className="winbar-logo" src={ZS_BRAND_DATA} alt="" width="15" height="15" />
        <span className="winbar-title">ZeroScript Workspace</span>
        <span className="winbar-chip">NATIVE BRIDGE</span>
      </div>
      <div className="winbar-controls">
        <button
          type="button"
          className="winbar-btn"
          id="win-min"
          aria-label="Minimize window"
          title="Minimize"
          onClick={() => sendWindowAction('minimize')}
        >
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <line x1="3" y1="8.5" x2="13" y2="8.5" />
          </svg>
        </button>
        <button
          type="button"
          className="winbar-btn"
          id="win-max"
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          title={maximized ? 'Restore' : 'Maximize'}
          onClick={() => sendWindowAction('toggle_maximize').then((r) => r && setMaximized(!!r.maximized))}
        >
          {maximized ? (
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4.5" y="2.5" width="9" height="9" rx="1.8" />
              <path d="M11.5 11.5v1.2a1.3 1.3 0 0 1-1.3 1.3H3.8a1.3 1.3 0 0 1-1.3-1.3V6.3A1.3 1.3 0 0 1 3.8 5H5" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="10" height="10" rx="2.2" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="winbar-btn winbar-close"
          id="win-close"
          aria-label="Close window"
          title="Close (minimize to tray or quit)"
          onClick={() => sendWindowAction('close')}
        >
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <line x1="4" y1="4" x2="12" y2="12" />
            <line x1="12" y1="4" x2="4" y2="12" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function Shell({ nodes, navigation = false }) {
  const [view, setView] = useState('home');
  const reduced = useReducedMotion();
  useEffect(() => { if (navigation) navigate = setView; }, [navigation]);
  function render(node, key) {
    if (typeof node === 'string') return node;
    const props = { key };
    for (const [name, value] of Object.entries(node.attrs)) props[aliases[name] || name] = value;
    if (props.className === 'brand-mark') return <img key={key} className="brand-mark" src={ZS_BRAND_DATA} alt="" width="30" height="30" />;
    if (props.id === 'header-pill-txt') node = { ...node, children: ['Connecting…'] };
    if (props.id === 'page-sub') node = { ...node, children: ['Connecting to your local workspace…'] };
    if (props['data-view']) {
      props.className = `nav-item${view === props['data-view'] ? ' active' : ''}`;
      props['aria-current'] = view === props['data-view'] ? 'page' : undefined;
    }
    if (node.tag === 'button') {
      props.type = 'button';
      return React.createElement('button', props, node.children.map(render));
    }
    return React.createElement(node.tag, props, node.children.map(render));
  }
  return <MotionConfig reducedMotion="user">{nodes.map(render)}</MotionConfig>;
}

function Ambient() {
  const [running, setRunning] = useState(true);
  const [visible, setVisible] = useState(!document.hidden);
  const reduced = useReducedMotion();
  useEffect(() => {
    setAmbient = setRunning;
    const sync = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const active = running && visible && !reduced;
  return <MotionConfig reducedMotion="user"><div className="workspace-atmosphere" aria-hidden="true">
    <motion.span className="workspace-glow glow-mint" animate={active ? { x: [-48, 52, -48], y: [0, 32, 0] } : { x: 0, y: 0 }} transition={{ duration: active ? 20 : 0, repeat: active ? Infinity : 0, ease: 'easeInOut' }} />
    <motion.span className="workspace-glow glow-violet" animate={active ? { x: [36, -36, 36], opacity: [0.42, 0.72, 0.42] } : { x: 0, opacity: 0.4 }} transition={{ duration: active ? 24 : 0, repeat: active ? Infinity : 0, ease: 'easeInOut' }} />
  </div></MotionConfig>;
}

for (const [selector, nodes, navigation] of [['.sidebar', layout.sidebar, true], ['.top-header', layout.header, false]]) {
  flushSync(() => createRoot(document.querySelector(selector)).render(<Shell nodes={nodes} navigation={navigation} />));
}
const winHost = document.createElement('div');
winHost.id = 'zs-winbar-host';
document.body.prepend(winHost);
flushSync(() => createRoot(winHost).render(<WindowBar />));

const ambient = document.createElement('div');
ambient.id = 'workspace-motion-root';
document.body.prepend(ambient);
flushSync(() => createRoot(ambient).render(<Ambient />));

globalThis.ZSWorkspace = Object.freeze({
  setView(view) { navigate(view); },
  choreograph() {},
  setMotion(value) { enabled = !!value; setAmbient(enabled); },
  windowAction: sendWindowAction,
});
