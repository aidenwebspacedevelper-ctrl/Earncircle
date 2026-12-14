/*
 * EarnCircle theme controller.
 *
 * Dark mode is an authenticated-only preference. Guests always get the light
 * theme: no stored preference is read for them and no switcher is mounted.
 * The preference is keyed by the authenticated user id so one account on a
 * shared device never changes another account's appearance.
 */
(function () {
  'use strict';

  const PREFIX = 'earncircle.theme.v1.';
  const RAIL_KEY = 'earncircle.admin.rail.v1';
  const THEME_COLOURS = { light: '#10B981', dark: '#0B1726' };
  const prefersDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  let storage = null;
  try {
    storage = window.localStorage;
    storage.setItem('__ec_theme', '1');
    storage.removeItem('__ec_theme');
  } catch (error) {
    storage = null;
  }

  const memory = {};
  const buttons = new Set();
  const watchedKeys = new Set();
  let user = null;
  let theme = 'light';
  let initPromise = null;
  let storageTimer = 0;

  function read(key) {
    if (!key) return null;
    try {
      return storage ? storage.getItem(key) : (memory[key] ?? null);
    } catch (error) {
      return null;
    }
  }

  function write(key, value) {
    if (!key) return;
    try {
      if (storage) storage.setItem(key, value);
      else memory[key] = value;
    } catch (error) {
      memory[key] = value;
    }
  }

  function preferenceKey(account) {
    return account && account.id ? PREFIX + account.id : '';
  }

  function storedTheme(account) {
    const value = read(preferenceKey(account));
    return value === 'dark' ? 'dark' : 'light';
  }

  function themeMeta() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLOURS[theme] || THEME_COLOURS.light);
  }

  function syncControls() {
    const dark = theme === 'dark';
    buttons.forEach((button) => {
      if (!button.isConnected) {
        buttons.delete(button);
        return;
      }
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      button.setAttribute('title', dark ? 'Switch to light theme' : 'Switch to dark theme');
      const label = button.querySelector('[data-theme-label]');
      if (label) {
        const nextLabel = dark ? 'Light theme' : 'Dark theme';
        if (label.textContent !== nextLabel) label.textContent = nextLabel;
      }
      button.dataset.themeState = theme;
    });
  }

  function apply(nextTheme, options) {
    const opts = options || {};
    const account = opts.user !== undefined ? opts.user : user;
    let wanted = nextTheme === 'dark' ? 'dark' : 'light';

    // Defence in depth: never paint dark for an account we cannot identify.
    if (wanted === 'dark' && !account) wanted = 'light';

    theme = wanted;

    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');

    themeMeta();
    syncControls();

    if (opts.persist !== false && account) {
      write(preferenceKey(account), theme);
    }

    document.dispatchEvent(new CustomEvent('ec:themechange', {
      detail: { theme: theme, user: account || null }
    }));

    // Enable colour transitions only after the first paint so a stored theme
    // does not animate in as a flash.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => document.documentElement.classList.add('theme-ready'));
    });
  }

  function withThemeSlot(slot) {
    return slot && slot.isConnected ? slot : null;
  }

  function mountToggle(slot, options) {
    const opts = options || {};
    const host = withThemeSlot(slot);
    if (!host) return null;

    if (!user) {
      host.hidden = true;
      host.innerHTML = '';
      return null;
    }

    host.hidden = false;
    host.innerHTML = '';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-toggle' + (opts.compact ? ' theme-toggle--compact' : '');
    button.innerHTML = [
      '<span class="theme-toggle__track" aria-hidden="true">',
      '<svg class="theme-toggle__icon theme-toggle__icon--sun" viewBox="0 0 24 24" fill="none">',
      '<circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8"/>',
      '<path d="M12 2.8v2.1M12 19.1v2.1M4.5 4.5l1.5 1.5M18 18l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.5 19.5 6 18M18 6l1.5-1.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      '</svg>',
      '<svg class="theme-toggle__icon theme-toggle__icon--moon" viewBox="0 0 24 24" fill="none">',
      '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      '</svg>',
      '</span>',
      opts.hideLabel ? '' : '<span class="theme-toggle__label" data-theme-label>Dark theme</span>'
    ].join('');

    button.addEventListener('click', () => {
      if (!user) return;
      apply(theme === 'dark' ? 'light' : 'dark');
      mountAllSlots();
    });

    host.appendChild(button);
    buttons.add(button);
    syncControls();
    return button;
  }

  function mountAllSlots() {
    document.querySelectorAll('[data-theme-slot]').forEach((slot) => {
      if (slot.dataset.themeMounted === '1') {
        const existing = slot.querySelector('.theme-toggle');
        if (existing) buttons.add(existing);
        if (!user) {
          slot.hidden = true;
          slot.innerHTML = '';
          slot.dataset.themeMounted = '';
        }
        return;
      }
      const compact = slot.hasAttribute('data-compact-slot');
      const hideLabel = slot.hasAttribute('data-icon-slot');
      const button = mountToggle(slot, { compact: compact, hideLabel: hideLabel });
      if (button) slot.dataset.themeMounted = '1';
    });
    syncControls();
  }

  function unmountToggles() {
    document.querySelectorAll('[data-theme-slot]').forEach((slot) => {
      slot.hidden = true;
      slot.innerHTML = '';
      slot.dataset.themeMounted = '';
    });
    buttons.clear();
  }

  function supabaseUserId() {
    if (!storage) return null;
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key || !/(^sb-.*-auth-token$|^sb-.*-auth-token-code-verifier$)/.test(key)) continue;
        if (!/-auth-token$/.test(key)) continue;
        const raw = storage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const id = (parsed && parsed.user && parsed.user.id) ||
          (parsed && parsed.currentSession && parsed.currentSession.user && parsed.currentSession.user.id) ||
          (Array.isArray(parsed) && parsed[0] && parsed[0].user && parsed[0].user.id);
        if (id) return id;
      }
    } catch (error) {
      return null;
    }
    return null;
  }

  function demoSessionId() {
    try {
      return EC && EC.CONFIG && EC.CONFIG.SESSION_KEY
        ? window.sessionStorage.getItem(EC.CONFIG.SESSION_KEY)
        : null;
    } catch (error) {
      return null;
    }
  }

  function hasSessionHint() {
    if (window.EC && EC.auth && EC.auth.mode === 'supabase') return !!supabaseUserId();
    return !!demoSessionId();
  }

  function hintUser() {
    const id = supabaseUserId() || demoSessionId();
    return id ? { id: id, name: '', role: null, themeHint: true } : null;
  }

  function resolveUser() {
    if (!window.EC) return Promise.resolve(hintUser());
    if (!EC.auth) return Promise.resolve(hintUser());

    // Demo mode has a local session but no Supabase user; resolve it from the
    // existing store rather than booting the auth SDK.
    if (EC.auth.mode !== 'supabase') {
      const local = EC.store && EC.store.currentUser ? EC.store.currentUser() : null;
      return Promise.resolve(local || hintUser());
    }

    // App pages load the real auth service. Do not boot the Supabase SDK on a
    // public landing page unless there is actually a session to validate.
    if (!hasSessionHint()) return Promise.resolve(null);

    return EC.auth.init().catch(() => null);
  }

  function adoptUser(account) {
    user = account || null;
    if (!user) {
      unmountToggles();
      apply('light', { persist: false, user: null });
      return;
    }
    mountAllSlots();
    apply(storedTheme(user), { persist: false, user: user });
  }

  function handleSignOut() {
    user = null;
    unmountToggles();
    apply('light', { persist: false, user: null });
  }

  function refreshFromStorage() {
    if (!hasSessionHint()) {
      handleSignOut();
      return;
    }

    const hinted = hintUser();
    if (user && hinted && user.id === hinted.id) {
      // Same account: a theme preference changed in another tab.
      apply(storedTheme(user), { persist: false, user: user });
      return;
    }

    if (user && !hinted) {
      handleSignOut();
      return;
    }

    if (!user && hinted) {
      user = hinted;
      mountAllSlots();
      apply(storedTheme(hinted), { persist: false, user: hinted });
      return;
    }

    if (user) apply(storedTheme(user), { persist: false, user: user });
  }

  function bind() {
    if (bind.done) return;
    bind.done = true;

    document.addEventListener('ec:authchange', (event) => {
      const detail = event.detail || {};
      if (detail.user) {
        adoptUser(detail.user);
        return;
      }
      if (detail.event === 'SIGNED_OUT' || detail.event === 'SESSION_EXPIRED' || detail.event === 'USER_DELETED') {
        handleSignOut();
        return;
      }
      refreshFromStorage();
    });

    window.addEventListener('storage', (event) => {
      if (!event.key) return;
      const key = event.key;
      const relevant = key.indexOf('-auth-token') !== -1 ||
        key === (window.EC && EC.CONFIG && EC.CONFIG.SESSION_KEY) ||
        key.indexOf(PREFIX) === 0;
      if (!relevant) return;
      clearTimeout(storageTimer);
      storageTimer = setTimeout(refreshFromStorage, 80);
    });

    // Re-evaluate when a tab is restored after a long suspend.
    window.addEventListener('focus', () => {
      if (!hasSessionHint() && user) handleSignOut();
    });

    // The media query is a fallback only for the account's *first* visit; once
    // a user chooses a theme, their explicit preference wins for that account.
    if (prefersDarkQuery && prefersDarkQuery.addEventListener) {
      prefersDarkQuery.addEventListener('change', () => {
        if (!user) return;
        if (read(preferenceKey(user))) return;
        apply(prefersDarkQuery.matches ? 'dark' : 'light', { persist: false });
      });
    }

    const observer = new MutationObserver(() => mountAllSlots());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      // Paint a confirmed dark preference before the auth round-trip so a
      // signed-in admin does not see a light flash on every page load.
      const hinted = hintUser();
      if (hinted && storedTheme(hinted) === 'dark') {
        theme = 'dark';
        document.documentElement.setAttribute('data-theme', 'dark');
        themeMeta();
      }

      const resolved = await resolveUser();
      user = resolved || null;
      bind();
      mountAllSlots();
      if (!user) {
        apply('light', { persist: false, user: null });
        return theme;
      }
      apply(storedTheme(user), { persist: false, user: user });
      return theme;
    })();

    initPromise.catch(() => {
      user = null;
      apply('light', { persist: false, user: null });
    });

    return initPromise;
  }

  function set(next) {
    if (!user) return false;
    apply(next, { persist: true, user: user });
    return true;
  }

  function toggle() {
    return set(theme === 'dark' ? 'light' : 'dark');
  }

  function refresh(account) {
    if (account) {
      adoptUser(account);
      return Promise.resolve(theme);
    }
    if (!hasSessionHint()) {
      handleSignOut();
      return Promise.resolve(theme);
    }
    const hinted = hintUser();
    if (hinted) {
      user = hinted;
      mountAllSlots();
      apply(storedTheme(hinted), { persist: false, user: hinted });
    }
    return Promise.resolve(theme);
  }

  window.EC = window.EC || {};
  EC.theme = {
    init: init,
    mount: mountToggle,
    mountAll: mountAllSlots,
    refresh: refresh,
    set: set,
    toggle: toggle,
    handleSignOut: handleSignOut,
    preferenceKey: preferenceKey,
    adminRailKey: RAIL_KEY,
    get current() { return theme; },
    get isDark() { return theme === 'dark'; },
    get user() { return user; }
  };

  init();
})();
