/* Optional free ZeroScript accounts and server-authorized founder presence. */
(() => {
  "use strict";
  const cfg = window.ZS_ACCOUNT_CONFIG || {};
  const sessionKey = "zs.account.session.v1";
  const instanceKey = "zs.account.instance.v1";
  const heartbeatMs = 30_000;
  let session = null;
  let refreshInFlight = null;
  let formMode = "signup";

  const uuid = () => crypto.randomUUID();
  const accountBase = () => String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  const isConfigured = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(accountBase()) && !!String(cfg.publishableKey || "").trim();
  const accountFetch = (path, options = {}) => fetch(`${accountBase()}${path}`, {
    ...options,
    headers: { apikey: cfg.publishableKey, ...(options.headers || {}) },
  });

  function readSession() {
    try { session = JSON.parse(localStorage.getItem(sessionKey) || "null"); }
    catch { session = null; }
    return session;
  }
  function saveSession(value) {
    session = value;
    if (value) localStorage.setItem(sessionKey, JSON.stringify(value));
    else localStorage.removeItem(sessionKey);
  }
  async function errorText(response) {
    try {
      const body = await response.json();
      return String(body.msg || body.message || body.error_description || body.error || `HTTP ${response.status}`);
    } catch { return `HTTP ${response.status}`; }
  }
  async function ensureFreshSession() {
    if (!session) return null;
    if (Number(session.expiresAt || 0) > Date.now() + 60_000) return session;
    if (!session.refreshToken) { saveSession(null); return null; }
    if (!refreshInFlight) refreshInFlight = (async () => {
      const response = await accountFetch("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: session.refreshToken }),
      });
      if (!response.ok) throw new Error(await errorText(response));
      const data = await response.json();
      saveSession({ accessToken: data.access_token, refreshToken: data.refresh_token,
        expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000, user: data.user });
      return session;
    })().finally(() => { refreshInFlight = null; });
    try { return await refreshInFlight; }
    catch { saveSession(null); return null; }
  }

  function ensureUi() {
    if (document.getElementById("zs-account-dialog")) return;
    const shell = document.querySelector(".side-bottom") || document.body;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = "zs-account-trigger";
    trigger.className = "zs-account-trigger";
    trigger.textContent = "Create free account";
    trigger.title = "Optional free ZeroScript account and founder stats";
    const profile = shell.querySelector(".profile-card");
    profile ? shell.insertBefore(trigger, profile) : shell.prepend(trigger);

    const backdrop = document.createElement("div");
    backdrop.id = "zs-account-dialog";
    backdrop.className = "zs-account-backdrop";
    backdrop.hidden = true;
    backdrop.innerHTML = `<section class="zs-account-dialog" role="dialog" aria-modal="true" aria-labelledby="zs-account-title">
      <button class="zs-account-close" type="button" aria-label="Close">×</button>
      <h2 id="zs-account-title">Free ZeroScript Account</h2>
      <p id="zs-account-message" class="zs-account-message" role="status" aria-live="polite"></p>
      <form id="zs-account-form" class="zs-account-form">
        <label for="zs-account-email">Email</label>
        <input id="zs-account-email" name="email" type="email" autocomplete="email" required maxlength="254" />
        <label for="zs-account-password">Password</label>
        <input id="zs-account-password" name="password" type="password" autocomplete="new-password" required minlength="8" />
        <div id="zs-account-confirm-wrap"><label for="zs-account-confirm">Confirm password</label>
          <input id="zs-account-confirm" name="confirmPassword" type="password" autocomplete="new-password" required minlength="8" />
        </div>
        <button id="zs-account-submit" class="zs-account-submit" type="submit">Create free account</button>
      </form>
      <button id="zs-account-mode" class="zs-account-mode" type="button">Already have an account? Sign in</button>
      <button id="zs-account-guest" class="zs-account-guest" type="button">Continue as guest</button>
      <div id="zs-account-signed-in" hidden><p id="zs-account-user"></p><button id="zs-account-signout" class="zs-account-signout" type="button">Sign out</button></div>
      <section id="zs-founder-panel" class="zs-founder-panel" hidden aria-live="polite">
        <strong>Founder Panel</strong><div id="zs-founder-count" class="zs-founder-count">—</div>
        <div id="zs-founder-label">Signed-in accounts active in the last 90 seconds</div>
        <small id="zs-founder-updated"></small>
      </section>
      <p class="zs-account-privacy">Creating an account is free and optional. Guest mode remains available. Online counts include signed-in accounts only. Passwords are sent to Supabase Auth and are not saved by ZeroScript.</p>
    </section>`;
    document.body.appendChild(backdrop);
    trigger.addEventListener("click", () => { backdrop.hidden = false; refreshUi(); document.getElementById("zs-account-email").focus(); });
    backdrop.querySelector(".zs-account-close").addEventListener("click", () => { backdrop.hidden = true; });
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) backdrop.hidden = true; });
    backdrop.querySelector("#zs-account-form").addEventListener("submit", submitAccountForm);
    backdrop.querySelector("#zs-account-mode").addEventListener("click", toggleFormMode);
    backdrop.querySelector("#zs-account-guest").addEventListener("click", () => {
      setMessage("Continuing as a guest. You can create an account later from the sidebar.");
      backdrop.hidden = true;
    });
    backdrop.querySelector("#zs-account-signout").addEventListener("click", signOut);
    if (!isConfigured()) {
      document.querySelectorAll("#zs-account-form input, #zs-account-submit, #zs-account-mode").forEach((node) => { node.disabled = true; });
      setMessage("Free account creation is not configured yet. See ACCOUNT-SETUP.md. Guest access is ready.");
    }
    setFormMode("signup");
  }
  function setMessage(message) {
    const node = document.getElementById("zs-account-message");
    if (node) node.textContent = message || "";
  }
  function setFormMode(mode) {
    formMode = mode;
    const signup = mode === "signup";
    const confirm = document.getElementById("zs-account-confirm-wrap");
    const password = document.getElementById("zs-account-password");
    if (!confirm || !password) return;
    confirm.hidden = !signup;
    document.getElementById("zs-account-confirm").required = signup;
    password.autocomplete = signup ? "new-password" : "current-password";
    document.getElementById("zs-account-submit").textContent = signup ? "Create free account" : "Sign in";
    document.getElementById("zs-account-mode").textContent = signup ? "Already have an account? Sign in" : "New to ZeroScript? Create an account";
    setMessage(signup ? "Create a free account, or continue as a guest." : "Sign in to your ZeroScript account.");
  }
  function toggleFormMode() { setFormMode(formMode === "signup" ? "signin" : "signup"); }
  function refreshUi() {
    const current = readSession();
    const signedIn = !!(current && current.accessToken);
    const label = document.getElementById("zs-account-trigger");
    const form = document.getElementById("zs-account-form");
    const signedInBox = document.getElementById("zs-account-signed-in");
    if (!label || !form || !signedInBox) return;
    label.textContent = signedIn ? "Account · Signed in" : "Create free account";
    form.hidden = signedIn;
    document.getElementById("zs-account-mode").hidden = signedIn;
    document.getElementById("zs-account-guest").hidden = signedIn;
    signedInBox.hidden = !signedIn;
    document.getElementById("zs-account-user").textContent = signedIn ? `Signed in${current.user?.email ? ` as ${current.user.email}` : ""}.` : "";
    if (!signedIn) document.getElementById("zs-founder-panel").hidden = true;
  }
  async function submitAccountForm(event) {
    event.preventDefault();
    if (!isConfigured()) return setMessage("Account creation is not configured. See ACCOUNT-SETUP.md.");
    const form = event.currentTarget;
    const email = String(form.elements.email.value || "").trim().toLowerCase();
    const password = String(form.elements.password.value || "");
    const confirm = String(form.elements.confirmPassword.value || "");
    if (formMode === "signup" && password !== confirm) return setMessage("The passwords do not match.");
    const submit = document.getElementById("zs-account-submit");
    submit.disabled = true;
    setMessage(formMode === "signup" ? "Creating your free account…" : "Signing in…");
    try {
      const response = formMode === "signup"
        ? await accountFetch("/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })
        : await accountFetch("/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (!response.ok) throw new Error(await errorText(response));
      const data = await response.json();
      if (!data.access_token) {
        setMessage("Account request received. Check your email to confirm the account, then return here and sign in.");
        setFormMode("signin");
        form.elements.password.value = "";
        form.elements.confirmPassword.value = "";
        return;
      }
      saveSession({ accessToken: data.access_token, refreshToken: data.refresh_token,
        expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000, user: data.user });
      setMessage(formMode === "signup" ? "Your free account is ready." : "Signed in successfully.");
      form.reset();
      refreshUi();
      await heartbeat();
    } catch (error) {
      const detail = String(error.message || error);
      setMessage(detail.length > 240 ? `${detail.slice(0, 237)}…` : detail);
    } finally { submit.disabled = !isConfigured(); }
  }
  async function captureEmailConfirmation() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (!accessToken || !refreshToken) return;
    history.replaceState({}, document.title, `${location.pathname}${location.search}`);
    try {
      const response = await accountFetch("/auth/v1/user", { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!response.ok) throw new Error(await errorText(response));
      saveSession({ accessToken, refreshToken, expiresAt: Date.now() + 3600_000, user: await response.json() });
      setMessage("Email confirmed. Your free account is ready.");
      refreshUi();
      await heartbeat();
    } catch (error) { setMessage(`Email confirmation finished, but automatic sign-in failed: ${error.message || error}`); }
  }
  async function presenceRequest(action) {
    const current = await ensureFreshSession();
    if (!current) return null;
    const instanceId = localStorage.getItem(instanceKey) || uuid();
    localStorage.setItem(instanceKey, instanceId);
    const response = await fetch(`${accountBase()}/functions/v1/zeroscript-presence`, {
      method: "POST",
      headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${current.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, sessionId: instanceId }),
    });
    if (!response.ok) throw new Error(await errorText(response));
    return response.json();
  }
  async function heartbeat() {
    if (!isConfigured() || !session) return;
    try {
      const data = await presenceRequest("heartbeat");
      const panel = document.getElementById("zs-founder-panel");
      if (data?.founder && panel) {
        panel.hidden = false;
        document.getElementById("zs-founder-count").textContent = String(Number(data.onlineCount || 0));
        document.getElementById("zs-founder-updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
      } else if (data && panel) panel.hidden = true;
      if (!session) refreshUi();
    } catch (error) {
      if (/401|invalid|expired/i.test(String(error.message))) { saveSession(null); refreshUi(); }
    }
  }
  async function signOut() {
    const current = await ensureFreshSession();
    if (current) {
      try { await presenceRequest("leave"); } catch {}
      try { await fetch(`${accountBase()}/auth/v1/logout`, { method: "POST", headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${current.accessToken}` } }); } catch {}
    }
    saveSession(null);
    document.getElementById("zs-founder-panel").hidden = true;
    setMessage("Signed out.");
    refreshUi();
  }

  async function init() {
    ensureUi();
    readSession();
    refreshUi();
    if (location.hash.includes("access_token=")) await captureEmailConfirmation();
    if (!session?.accessToken) {
      document.getElementById("zs-account-dialog").hidden = false;
      setMessage(isConfigured()
        ? "Create a free ZeroScript account, sign in, or continue as a guest."
        : "Guest access is ready. Configure Supabase to enable free accounts (see ACCOUNT-SETUP.md).");
    }
    heartbeat();
    setInterval(heartbeat, heartbeatMs);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) heartbeat(); });
    window.addEventListener("pagehide", () => {
      if (!session || !isConfigured()) return;
      const id = localStorage.getItem(instanceKey);
      if (id) fetch(`${accountBase()}/functions/v1/zeroscript-presence`, {
        method: "POST", keepalive: true,
        headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave", sessionId: id }),
      }).catch(() => {});
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
