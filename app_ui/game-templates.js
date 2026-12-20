/* Local Roblox place library and template dashboard. */
(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  let templates = [];
  let activeFilter = "all";
  let query = "";

  function ensureNav() {
    const nav = $("#side-nav");
    if (!nav) return;
    let button = $("[data-view='templates']", nav);
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "nav-item";
      button.dataset.view = "templates";
      button.innerHTML = `<span class="nav-ic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg></span><span class="nav-text"><span class="nav-title">Game Hub</span><span class="nav-sub">TEMPLATES & STARTER WORLDS</span></span><span class="nav-pill" aria-hidden="true"></span>`;
      const chat = $("[data-view='chat']", nav);
      chat ? chat.before(button) : nav.append(button);
    }
    if (button.dataset.templateBound) return;
    button.dataset.templateBound = "true";
    button.addEventListener("click", showDashboard);
  }
  function showDashboard() {
    const main = $(".main-area");
    if (main) { main.classList.remove("is-chat-mode"); main.scrollTop = 0; }
    $$(".view").forEach((view) => view.classList.toggle("active", view.id === "view-templates"));
    $$("#side-nav .nav-item").forEach((item) => {
      const selected = item.dataset.view === "templates";
      item.classList.toggle("active", selected);
      if (selected) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current");
    });
    $("#page-eyebrow").textContent = "— GAME HUB";
    $("#page-title").textContent = "Game Templates";
    $("#page-sub").textContent = "Pick a starter place, open it in Studio, and build it out with ZeroScript.";
    window.ZSWorkspace?.setView("templates");
    loadTemplates();
  }
  function cardMarkup(item) {
    const focus = (item.focus || []).map((label) => `<span>${esc(label)}</span>`).join("");
    const search = `${item.title} ${item.genre} ${item.summary} ${(item.focus || []).join(" ")}`.toLowerCase();
    return `<article class="template-card" data-template-card data-id="${esc(item.id)}" data-genre="${esc(item.genreId)}" data-search="${esc(search)}">
      <div class="template-card-art theme-${esc(item.theme)}"><span class="template-card-icon" aria-hidden="true">${esc(item.icon)}</span><span class="template-card-art-label">${esc(item.badge)}</span><i></i><b></b><em></em></div>
      <div class="template-card-content"><div class="template-card-top"><span class="template-genre">${esc(item.genre)}</span><span class="template-ready ${item.available ? "" : "unavailable"}"><i></i>${item.available ? "READY" : "FILE MISSING"}</span></div>
        <h3>${esc(item.title)}</h3><p class="template-card-desc">${esc(item.summary)}</p>
        <div class="template-focus-label">GOOD START FOR</div><div class="template-focus">${focus}</div>
        <div class="template-card-actions"><button type="button" class="template-open" data-template-open="${esc(item.id)}" ${item.available ? "" : "disabled"}>Open in Studio <span aria-hidden="true">↗</span></button><button type="button" class="template-prompt" data-template-prompt="${esc(item.id)}" title="Copy a prompt for building on this template">Build with AI</button></div>
      </div></article>`;
  }
  function renderTemplates() {
    const grid = $("#template-grid");
    if (!grid) return;
    const visible = templates.filter((item) => (activeFilter === "all" || item.genreId === activeFilter) && `${item.title} ${item.genre} ${item.summary} ${(item.focus || []).join(" ")}`.toLowerCase().includes(query));
    grid.innerHTML = visible.length ? visible.map(cardMarkup).join("") : `<div class="template-empty">No templates match that search. Try another name or genre.</div>`;
  }
  async function loadTemplates() {
    const grid = $("#template-grid");
    if (!grid || grid.dataset.loading === "true") return;
    grid.dataset.loading = "true";
    try {
      const response = await fetch("/api/templates", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.templates)) throw new Error(data.error || "Could not load the template library.");
      templates = data.templates;
      const count = $("#template-count-pill");
      if (count) count.textContent = `${templates.length} STARTER PLACES`;
      const allCount = $("[data-template-filter='all'] span");
      if (allCount) allCount.textContent = String(templates.length);
      renderTemplates();
    } catch (error) {
      grid.innerHTML = `<div class="template-empty">${esc(error.message || "Could not load the template library.")}<br><small>Restart ZeroScript and try again.</small></div>`;
    } finally { grid.dataset.loading = "false"; }
  }
  async function copyPrompt(id, button) {
    const item = templates.find((entry) => entry.id === id);
    if (!item) return;
    const prompt = `I want to build on the ${item.title} Roblox template (${item.file}) using its UI, gameplay, and world patterns where they fit. If it is not the active place in Roblox Studio, tell me to open it from ZeroScript Game Hub first. Inspect the Explorer hierarchy, ScreenGuis, scripts/modules/remotes, and relevant Workspace models, then summarize what is actually there before proposing changes. Help me add: ${item.focus.join(", ")}. Adapt only the needed parts, preserve my project's working content, use secure server-authoritative gameplay logic, and show me the plan before broad changes.`;
    try {
      await navigator.clipboard.writeText(prompt);
      button.textContent = "Prompt copied ✓";
      const status = $("#template-action-status");
      if (status) status.textContent = `Reference prompt for ${item.title} copied. Open Studio Chat and paste it after opening this place in Studio.`;
      setTimeout(() => { if (button.isConnected) button.textContent = "Build with AI"; }, 1800);
    } catch {
      const input = document.createElement("textarea");
      input.value = prompt;
      input.style.position = "fixed"; input.style.opacity = "0";
      document.body.append(input); input.select();
      const copied = document.execCommand("copy"); input.remove();
      if (copied) {
        button.textContent = "Prompt copied ✓";
        const status = $("#template-action-status");
        if (status) status.textContent = `Reference prompt for ${item.title} copied. Open Studio Chat and paste it after opening this place in Studio.`;
        setTimeout(() => { if (button.isConnected) button.textContent = "Build with AI"; }, 1800);
      } else if ($("#template-action-status")) $("#template-action-status").textContent = "Clipboard access is unavailable. Select and copy the prompt from Studio Chat manually.";
    }
  }
  async function openTemplate(id, button) {
    const item = templates.find((entry) => entry.id === id);
    if (!item) return;
    button.disabled = true;
    const label = button.innerHTML;
    button.textContent = "Opening Studio…";
    try {
      const response = await fetch("/api/templates/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Could not open this place.");
      const status = $("#template-action-status");
      if (status) status.textContent = `${item.title} opened in Roblox Studio. Review its scripts and assets before you test or publish.`;
      button.textContent = "Opened in Studio ✓";
      setTimeout(() => { if (button.isConnected) { button.innerHTML = label; button.disabled = false; } }, 1800);
    } catch (error) {
      button.innerHTML = label;
      button.disabled = false;
      const status = $("#template-action-status");
      if (status) status.textContent = error.message || "Could not open this place.";
    }
  }
  function init() {
    ensureNav();
    showDashboard();
    loadTemplates();
    $("#template-search")?.addEventListener("input", (event) => { query = event.target.value.trim().toLowerCase(); renderTemplates(); });
    $("#template-filters")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-template-filter]");
      if (!button) return;
      activeFilter = button.dataset.templateFilter;
      $$("[data-template-filter]").forEach((item) => { const selected = item === button; item.classList.toggle("active", selected); item.setAttribute("aria-pressed", String(selected)); });
      renderTemplates();
    });
    $("#template-grid")?.addEventListener("click", (event) => {
      const open = event.target.closest("[data-template-open]");
      if (open) return openTemplate(open.dataset.templateOpen, open);
      const prompt = event.target.closest("[data-template-prompt]");
      if (prompt) copyPrompt(prompt.dataset.templatePrompt, prompt);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})();
