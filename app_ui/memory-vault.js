/* Local-only chat and notes vault. No prompts or notes are uploaded. */
(() => {
  "use strict";
  const DB_NAME = "zeroscript-memory-vault";
  const DB_VERSION = 1;
  const THREAD_KEY = "zs_chat_threads_v1";
  const DELETED_KEY = "zs_memory_vault_deleted_v1";
  const dbReady = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("items")) {
        const store = db.createObjectStore("items", { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
        store.createIndex("kind", "kind");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local memory vault"));
  });
  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    const result = originalSetItem.call(this, key, value);
    if (this === localStorage && key === THREAD_KEY) queueMicrotask(() => captureThreads(value));
    return result;
  };

  async function save(item) {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const tx = db.transaction("items", "readwrite");
      tx.objectStore("items").put(item);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not save vault item"));
    });
  }
  async function captureThreads(raw = localStorage.getItem(THREAD_KEY)) {
    try {
      const snapshot = JSON.parse(raw || "null");
      if (!Array.isArray(snapshot?.threads)) return;
      const deleted = new Set(JSON.parse(localStorage.getItem(DELETED_KEY) || "[]"));
      const updatedAt = new Date().toISOString();
      await Promise.all(snapshot.threads.map(async (thread) => {
        if (!thread?.id) return;
        const id = `chat:${String(thread.id)}`;
        if (deleted.has(id)) return;
        const previous = await getItem(id);
        const oldMessages = Array.isArray(previous?.data?.messages) ? previous.data.messages : [];
        const newMessages = Array.isArray(thread.messages) ? thread.messages : [];
        const signature = (message) => `${message.role || ""}\u0000${message.content || ""}`;
        let overlap = 0;
        for (let size = Math.min(oldMessages.length, newMessages.length); size > 0; size--) {
          const oldTail = oldMessages.slice(-size).map(signature);
          const newHead = newMessages.slice(0, size).map(signature);
          if (oldTail.every((value, index) => value === newHead[index])) { overlap = size; break; }
        }
        const mergedThread = { ...thread, messages: oldMessages.length ? [...oldMessages.slice(0, oldMessages.length - overlap), ...newMessages] : newMessages };
        return save({ id, kind: "chat", title: String(thread.title || previous?.title || "Saved chat").slice(0, 120), updatedAt, data: mergedThread });
      }));
    } catch (error) { console.warn("Memory Vault could not snapshot chats:", error); }
  }
  async function getItem(id) {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const request = db.transaction("items", "readonly").objectStore("items").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read vault item"));
    });
  }
  async function allItems() {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const request = db.transaction("items", "readonly").objectStore("items").getAll();
      request.onsuccess = () => resolve(request.result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      request.onerror = () => reject(request.error || new Error("Could not read memory vault"));
    });
  }
  async function removeItem(id) {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const tx = db.transaction("items", "readwrite");
      tx.objectStore("items").delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not delete vault item"));
    });
  }
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  let selectedId = "";
  let cache = [];
  let backdrop, list, detail, status;
  function renderList() {
    const query = document.getElementById("zs-vault-search").value.trim().toLowerCase();
    list.replaceChildren();
    const items = cache.filter((item) => `${item.title} ${item.kind}`.toLowerCase().includes(query));
    if (!items.length) list.append(el("p", "zsv-empty", "No saved items yet. Chats are added automatically; use the note box to save ideas or project details."));
    for (const item of items) {
      const row = el("button", `zsv-row${item.id === selectedId ? " active" : ""}`);
      row.type = "button";
      row.dataset.itemId = item.id;
      row.append(el("strong", "zsv-row-title", item.title));
      row.append(el("span", "zsv-row-meta", `${item.kind === "chat" ? "Chat" : "Note"} · ${new Date(item.updatedAt).toLocaleString()}`));
      list.append(row);
    }
  }
  function showItem(item) {
    if (!item) return;
    selectedId = item.id;
    detail.replaceChildren();
    detail.append(el("h3", "", item.title));
    if (item.kind === "chat") {
      const messages = Array.isArray(item.data?.messages) ? item.data.messages : [];
      detail.append(el("pre", "zsv-transcript", messages.map((message) => `${message.role === "user" ? "You" : "Assistant"}\n${message.content || ""}`).join("\n\n") || "This chat has no saved messages."));
    } else detail.append(el("pre", "zsv-transcript", String(item.data?.text || "")));
    const remove = el("button", "zsv-delete", "Delete saved item");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (item.kind === "chat") {
        const deleted = new Set(JSON.parse(localStorage.getItem(DELETED_KEY) || "[]"));
        deleted.add(item.id);
        localStorage.setItem(DELETED_KEY, JSON.stringify([...deleted]));
      }
      await removeItem(item.id);
      selectedId = "";
      await refresh();
      status.textContent = "Deleted from this device.";
    });
    detail.append(remove);
    renderList();
  }
  async function refresh() {
    try {
      await captureThreads();
      cache = await allItems();
      renderList();
      const selected = cache.find((item) => item.id === selectedId);
      if (selected) showItem(selected);
      else if (selectedId) { selectedId = ""; detail.replaceChildren(); }
      status.textContent = `${cache.length} item${cache.length === 1 ? "" : "s"} saved on this device.`;
    } catch (error) { status.textContent = `Vault unavailable: ${error.message || error}`; }
  }
  function ensureVaultUi() {
    if (document.getElementById("zs-memory-vault")) return;
    const nav = document.getElementById("side-nav");
    if (!nav) return;
    const trigger = el("button", "nav-item zsv-trigger");
    trigger.type = "button";
    trigger.innerHTML = '<span class="nav-ic" aria-hidden="true">▣</span><span class="nav-text"><span class="nav-title">Memory Vault</span><span class="nav-sub">SAVED CHATS &amp; NOTES</span></span><span class="nav-pill" aria-hidden="true"></span>';
    const settings = nav.querySelector('[data-view="settings"]');
    settings ? nav.insertBefore(trigger, settings) : nav.append(trigger);
    backdrop = el("div", "zsv-backdrop");
    backdrop.id = "zs-memory-vault";
    backdrop.hidden = true;
    const panel = el("section", "zsv-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "zsv-title");
    const header = el("header", "zsv-header");
    const heading = el("div", "zsv-heading");
    const title = el("h2", "", "Memory Vault");
    title.id = "zsv-title";
    heading.append(title, el("p", "", "Chats and notes are saved locally on this device."));
    header.append(heading);
    const close = el("button", "zsv-close", "Close");
    close.type = "button";
    header.append(close);
    panel.append(header);
    const tools = el("div", "zsv-tools");
    const search = el("input", "zsv-search");
    search.id = "zs-vault-search";
    search.type = "search";
    search.placeholder = "Search saved chats and notes";
    tools.append(search);
    status = el("span", "zsv-status");
    tools.append(status);
    panel.append(tools);
    const columns = el("div", "zsv-columns");
    list = el("div", "zsv-list");
    detail = el("article", "zsv-detail");
    columns.append(list, detail);
    panel.append(columns);
    const noteBox = el("div", "zsv-note-box");
    const note = el("textarea", "zsv-note");
    note.id = "zs-vault-note";
    note.placeholder = "Write a note, prompt, idea, or project detail to keep…";
    const saveNote = el("button", "zsv-save-note", "Save note");
    saveNote.type = "button";
    saveNote.addEventListener("click", async () => {
      const text = note.value.trim();
      if (!text) { status.textContent = "Write something before saving."; return; }
      const updatedAt = new Date().toISOString();
      const id = `note:${crypto.randomUUID()}`;
      await save({ id, kind: "note", title: text.split(/\r?\n/)[0].slice(0, 120) || "Note", updatedAt, data: { text } });
      note.value = "";
      await refresh();
      showItem(cache.find((item) => item.id === id));
      status.textContent = "Note saved on this device.";
    });
    noteBox.append(note, saveNote);
    panel.append(noteBox);
    backdrop.append(panel);
    document.body.append(backdrop);
    trigger.addEventListener("click", () => { backdrop.hidden = false; trigger.classList.add("active"); refresh(); search.focus(); });
    const closeVault = () => { backdrop.hidden = true; trigger.classList.remove("active"); };
    close.addEventListener("click", closeVault);
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) closeVault(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !backdrop.hidden) closeVault(); });
    search.addEventListener("input", renderList);
    list.addEventListener("click", (event) => {
      const row = event.target.closest("[data-item-id]");
      const item = cache.find((entry) => entry.id === row?.dataset.itemId);
      if (item) showItem(item);
    });
  }
  function init() {
    ensureVaultUi();
    captureThreads();
    window.addEventListener("storage", (event) => { if (event.key === THREAD_KEY) captureThreads(event.newValue); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
