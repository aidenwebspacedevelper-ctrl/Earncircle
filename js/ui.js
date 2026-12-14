/* Shared interface helpers: layout, navigation, states, toasts and page boot. */
(function () {
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n).toLocaleString('en-US');
  const demo = (n) => num(n) + ' DEMO';
  const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const LABELS = { pending: 'Pending', paused: 'Paused', active: 'Active', approved: 'Approved', rejected: 'Rejected', joined: 'Awaiting activity', in_review: 'In review', verified: 'Verified' };
  const badge = (status) => `<span class="badge ${esc(status)}">${LABELS[status] || esc(status)}</span>`;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const icon = (d) => `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  const NAV = {
    student: [
      ['dashboard.html', 'Dashboard', 'M3 11l9-8 9 8M5 10v11h14V10'],
      ['campaign.html', 'Campaigns', 'M3 5h18v14H3zM3 10h18M8 5v5M16 5v5'],
      ['tasks.html', 'Tasks', 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2'],
      ['referrals.html', 'Referrals', 'M16 21v-2a4 4 0 0 0-8 0v2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M16 11h6'],
      ['wallet.html', 'Wallet', 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2M17 14h.01']
    ]
  };

  const PAGE_TITLES = {
    'dashboard.html': 'Dashboard',
    'campaign.html': 'Campaigns',
    'tasks.html': 'Tasks',
    'referrals.html': 'Referrals',
    'wallet.html': 'Wallet'
  };

  /* Admin navigation maps one-to-one to sections that actually exist in
     admin.js. No placeholder destinations. */
  const ADMIN_NAV = [
    {
      label: 'Overview',
      href: 'admin.html',
      icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
    },
    {
      label: 'Campaigns',
      icon: 'M3 11v3a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1zM14 8a5 5 0 0 1 0 8M17 5a9 9 0 0 1 0 14',
      children: [
        ['admin.html#campaigns', 'All campaigns'],
        ['admin.html#campaigns-create', 'Create campaign'],
        ['admin.html#tasks', 'Sponsored tasks'],
        ['admin.html#tasks-create', 'Create task']
      ]
    },
    {
      label: 'Submissions',
      icon: 'M9 11l2 2 4-4M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
      children: [
        ['admin.html#review-pending', 'Pending review'],
        ['admin.html#review-approved', 'Approved'],
        ['admin.html#review-rejected', 'Rejected']
      ]
    },
    {
      label: 'Community',
      icon: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M21 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
      children: [
        ['admin.html#users', 'User management'],
        ['admin.html#referrals', 'Referral activity']
      ]
    },
    {
      label: 'Financial overview',
      icon: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2M17 14h.01',
      children: [
        ['admin.html#funding', 'Funding & targets'],
        ['admin.html#transactions', 'Transactions'],
        ['admin.html#withdrawals', 'Withdrawals']
      ]
    },
    {
      label: 'System',
      icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
      children: [
        ['admin.html#audit', 'Audit log']
      ]
    }
  ];

  function toast(message, type = 'ok') {
    let host = $('#toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toasts';
      host.setAttribute('aria-live', 'polite');
    }

    (document.querySelector('dialog[open]') || document.body).appendChild(host);

    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = message;
    host.appendChild(t);

    setTimeout(() => t.remove(), 4000);
  }

  const emptyGlyph = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';

  const empty = (title, text, action = '', glyph = '') =>
    `<div class="state"><span class="icon" aria-hidden="true">${glyph && /^</.test(glyph) ? glyph : emptyGlyph}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

  const errorState = (title, text, action = '') =>
    `<div class="state error" role="alert"><span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M12 8v5M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.8 3h15.6a2 2 0 0 0 1.8-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

  const loading = () => '<span class="sr-only" role="status">Loading…</span><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';

  function formError(root, message) {
    const el = $('.form-error', root);
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
    if (message) el.scrollIntoView({ block: 'nearest' });
  }

  function brandMarkup(home, extraClass) {
    return `<a class="brand${extraClass ? ' ' + extraClass : ''}" href="${home}" aria-label="EarnCircle home"><img src="assets/logo.svg" alt="" width="36" height="36"><span class="brand-wordmark"><span class="brand-earn">Earn</span><span class="brand-circle">Circle</span></span></a>`;
  }

  function adminIcon(d) {
    return `<svg class="ec-nav__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  function adminNavMarkup() {
    return ADMIN_NAV.map((item, index) => {
      if (!item.children) {
        return `<a class="ec-nav__item" href="${item.href}" data-nav-link data-tip="${esc(item.label)}">
          ${adminIcon(item.icon)}<span class="ec-nav__label">${esc(item.label)}</span>
        </a>`;
      }

      const id = 'ec-nav-group-' + index;
      const links = item.children.map(([href, label]) =>
        `<a href="${href}" data-nav-link>${esc(label)}</a>`
      ).join('');

      return `<div class="ec-nav__group" data-nav-group>
        <button class="ec-nav__group-btn" type="button" aria-expanded="false" aria-controls="${id}" data-nav-group-btn data-tip="${esc(item.label)}">
          ${adminIcon(item.icon)}
          <span class="ec-nav__label">${esc(item.label)}</span>
          <svg class="ec-nav__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div class="ec-nav__sub" id="${id}"><div class="ec-nav__sub-inner">${links}</div></div>
      </div>`;
    }).join('');
  }

  function adminShell(user) {
    const initial = esc((user.name || 'A').trim().charAt(0).toUpperCase() || 'A');
    const name = esc(user.name || 'Administrator');
    const email = esc(user.email || 'Administrator account');

    return `
      <a class="skip" href="#main">Skip to content</a>

      <div class="ec-admin" data-admin-shell data-collapsed="false">
        <button class="ec-admin__scrim" type="button" data-admin-scrim aria-label="Close navigation" hidden></button>

        <aside class="ec-rail" id="ec-admin-rail" aria-label="Admin console">
          <div class="ec-rail__head">
            ${brandMarkup('admin.html', 'ec-rail__brand')}
            <button class="ec-rail__collapse" type="button" data-rail-toggle aria-controls="ec-admin-rail" aria-expanded="true" aria-label="Collapse navigation">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>
            </button>
          </div>

          <div class="ec-rail__search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input id="ec-nav-search" type="search" placeholder="Search admin" aria-label="Search admin navigation" autocomplete="off" spellcheck="false">
            <kbd aria-hidden="true">/</kbd>
          </div>

          <nav class="ec-rail__nav" id="ec-admin-nav" aria-label="Admin sections">
            ${adminNavMarkup()}
            <p class="ec-nav__empty" data-nav-empty hidden>No sections match that search.</p>
            <p class="sr-only" data-nav-status aria-live="polite"></p>
          </nav>

          <div class="ec-rail__foot">
            <div class="ec-rail__util">
              <span class="ec-rail__live"><span>Live data</span></span>
            </div>

            <div class="ec-profile" data-profile data-open="false">
              <button class="ec-profile__button" type="button" aria-expanded="false" aria-controls="ec-profile-menu">
                <span class="avatar" aria-hidden="true">${initial}</span>
                <span class="ec-profile__copy"><strong>${name}</strong><span>Administrator</span></span>
                <svg class="ec-profile__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </button>

              <div class="ec-profile__menu" id="ec-profile-menu" role="menu" aria-label="Account menu" hidden>
                <div class="ec-profile__menu-head"><strong>${name}</strong><span>${email}</span></div>
                <div class="ec-profile__row"><span>Role</span><strong>Administrator</strong></div>
                <div class="ec-profile__row"><span>Session</span><strong>Authenticated</strong></div>
                <button type="button" role="menuitem" data-logout>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
                  Log out
                </button>
              </div>
            </div>
          </div>
        </aside>

        <div class="ec-admin__main">
          <header class="ec-admin__topbar">
            <button class="ec-iconbtn ec-admin__menu" type="button" data-admin-menu aria-controls="ec-admin-rail" aria-expanded="false" aria-label="Open admin navigation">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            </button>
            <div class="ec-admin__context">
              <span>Admin console</span>
              <strong data-admin-context>Overview</strong>
            </div>
            <div class="ec-admin__utilities">
              <span class="ec-admin__user"><span class="avatar" aria-hidden="true">${initial}</span><span>${name}</span></span>
            </div>
          </header>

          <main id="main" tabindex="-1">
            <div id="banner" hidden></div>
            <div id="view">${loading()}</div>
          </main>
        </div>
      </div>`;
  }

  function studentShell(user, page) {
    const items = NAV.student;
    const home = items[0][0];
    const title = PAGE_TITLES[page] || 'Dashboard';
    const name = esc(user.name || 'Student');
    const email = esc(user.email || 'Student account');
    const initial = esc((user.name || 'S').trim().charAt(0).toUpperCase() || 'S');

    const links = items.map(([href, label, d]) =>
      `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${icon(d)}<span>${label}</span></a>`
    ).join('');

    const bottomLinks = items.map(([href, label, d]) =>
      `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${icon(d)}<span>${label}</span></a>`
    ).join('');

    return `
      <a class="skip" href="#main">Skip to content</a>

      <div class="shell">
        <aside class="sidebar" aria-label="Student workspace">
          <div class="sidebar__head">
            ${brandMarkup(home, 'sidebar__brand')}
          </div>
          <nav class="side-nav" aria-label="Main">${links}</nav>

          <div class="sidebar__foot">
            <div class="side-user">
              <span class="avatar" aria-hidden="true">${initial}</span>
              <span class="side-user__copy"><strong>${name}</strong><span>${email}</span></span>
            </div>
            <button class="side-logout" type="button" data-logout aria-label="Log out">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
              <span>Log out</span>
            </button>
          </div>
        </aside>

        <div class="shell__main">
          <header class="topbar">
            <div class="topbar__brand">${brandMarkup(home, 'topbar__brandlink')}</div>
            <div class="topbar__context">
              <span>Student workspace</span>
              <strong>${esc(title)}</strong>
            </div>
            <div class="topbar__tools">
              <span class="topbar__user"><span class="avatar" aria-hidden="true">${initial}</span><span class="topbar__user-name">${name}</span></span>
              <button class="topbar__logout" type="button" data-logout aria-label="Log out">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
              </button>
            </div>
          </header>

          <main id="main" tabindex="-1">
            <div id="banner" hidden></div>
            <div id="view">${loading()}</div>
          </main>
        </div>
      </div>

      <nav class="bottom-nav" aria-label="Main mobile">${bottomLinks}</nav>`;
  }

  function signOut() {
    if (EC.theme) EC.theme.handleSignOut();
    EC.auth.signOut().finally(() => {
      location.href = 'index.html';
    });
  }

  function bindThemeSlots() {
    if (EC.theme) EC.theme.mountAll();
  }

  function initAdminShell(user) {
    const shellEl = $('[data-admin-shell]');
    if (!shellEl) return;

    const skip = $('.skip');
    if (skip) {
      skip.addEventListener('click', (event) => {
        event.preventDefault();
        const main = $('#main');
        if (main) main.focus();
      });
    }

    const rail = $('#ec-admin-rail');
    const nav = $('#ec-admin-nav');
    const collapseBtn = $('[data-rail-toggle]');
    const menuBtn = $('[data-admin-menu]');
    const scrim = $('[data-admin-scrim]');
    const profile = $('[data-profile]');
    const profileBtn = $('.ec-profile__button', profile);
    const profileMenu = $('#ec-profile-menu');
    const search = $('#ec-nav-search');
    const emptyEl = $('[data-nav-empty]');
    const statusEl = $('[data-nav-status]');
    const contextEl = $('[data-admin-context]');
    const groups = $$('[data-nav-group]', nav);
    const collapseKey = (EC.theme && EC.theme.adminRailKey) || 'earncircle.admin.rail.v1';

    function readCollapsed() {
      try { return localStorage.getItem(collapseKey) === 'collapsed'; } catch (e) { return false; }
    }
    function saveCollapsed(value) {
      try { localStorage.setItem(collapseKey, value ? 'collapsed' : 'open'); } catch (e) { /* ignore */ }
    }
    const isDesktop = () => !window.matchMedia || window.matchMedia('(min-width: 1100px)').matches;

    function refreshGroupAria() {
      const collapsed = shellEl.dataset.collapsed === 'true';
      groups.forEach((group) => {
        const btn = $('[data-nav-group-btn]', group);
        if (!btn) return;
        const open = group.classList.contains('is-open');
        btn.setAttribute('aria-expanded', String(isDesktop() && collapsed ? false : open));
      });
    }

    function setCollapsed(value) {
      shellEl.dataset.collapsed = value ? 'true' : 'false';
      document.body.dataset.railCollapsed = value ? 'true' : 'false';
      collapseBtn.setAttribute('aria-expanded', String(!value));
      collapseBtn.setAttribute('aria-label', value ? 'Expand navigation' : 'Collapse navigation');
      saveCollapsed(value);
      refreshGroupAria();
      closeProfile();
    }

    function setGroupOpen(group, open) {
      group.classList.toggle('is-open', open);
      refreshGroupAria();
    }

    function closeProfile() {
      profile.dataset.open = 'false';
      profileBtn.setAttribute('aria-expanded', 'false');
      profileMenu.hidden = true;
    }

    function openProfile() {
      profile.dataset.open = 'true';
      profileBtn.setAttribute('aria-expanded', 'true');
      profileMenu.hidden = false;
      const first = $('button, a', profileMenu);
      if (first) first.focus();
    }

    function setDrawer(open) {
      document.body.classList.toggle('admin-drawer-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      scrim.hidden = !open;
      if (open) {
        closeProfile();
        const target = $('[aria-current="page"]', nav) || $('[data-nav-link]', nav) || nav;
        setTimeout(() => target.focus(), 40);
        document.addEventListener('keydown', drawerKeys);
      } else {
        document.removeEventListener('keydown', drawerKeys);
      }
    }

    function drawerKeys(e) {
      if (e.key === 'Escape') {
        setDrawer(false);
        menuBtn.focus();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = $$('a[href],button:not([disabled]),input:not([disabled])', rail)
        .filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    function filterNav() {
      const query = (search.value || '').trim().toLowerCase();
      if (!query) {
        groups.forEach((group) => {
          group.classList.remove('is-filtered-out');
          $$('[data-nav-link]', group).forEach((link) => link.classList.remove('is-filtered-out'));
        });
        $$(':scope > .ec-nav__item', nav).forEach((item) => item.classList.remove('is-filtered-out'));
        emptyEl.hidden = true;
        statusEl.textContent = '';
        syncAdminNav('admin.html' + location.hash);
        return;
      }

      if (isDesktop() && shellEl.dataset.collapsed === 'true') setCollapsed(false);

      groups.forEach((group) => {
        const groupLabel = ($('.ec-nav__label', group)?.textContent || '').toLowerCase();
        const groupMatch = groupLabel.includes(query);
        let any = false;
        $$('[data-nav-link]', group).forEach((link) => {
          const match = groupMatch || link.textContent.toLowerCase().includes(query);
          link.classList.toggle('is-filtered-out', !match);
          if (match) any = true;
        });
        group.classList.toggle('is-filtered-out', !any);
        group.classList.toggle('is-open', any);
        if (any) group.classList.add('has-active');
      });

      $$(':scope > .ec-nav__item', nav).forEach((item) => {
        const match = item.textContent.toLowerCase().includes(query);
        item.classList.toggle('is-filtered-out', !match);
      });

      refreshGroupAria();
      const visible = $$('[data-nav-link]', nav).filter((link) => !link.classList.contains('is-filtered-out'));
      emptyEl.hidden = visible.length > 0;
      statusEl.textContent = visible.length
        ? visible.length + ' navigation item' + (visible.length === 1 ? '' : 's') + ' found'
        : 'No navigation items found';
    }

    function syncAdminNav(current) {
      const raw = current == null ? location.hash : current;
      const hash = String(raw || '').replace(/^admin\.html/, '');
      const target = 'admin.html' + hash;
      let activeLink = null;

      $$('[data-nav-link]', nav).forEach((link) => {
        const isCurrent = link.getAttribute('href') === target;
        if (isCurrent) {
          link.setAttribute('aria-current', 'page');
          activeLink = link;
        } else {
          link.removeAttribute('aria-current');
        }
        link.classList.remove('is-filtered-out');
      });

      groups.forEach((group) => {
        const hasActive = !!$('[data-nav-link][aria-current="page"]', group);
        group.classList.toggle('has-active', hasActive);
        if (hasActive) {
          group.classList.add('is-open');
          group.classList.remove('is-filtered-out');
        } else if (!search.value.trim()) {
          group.classList.remove('is-open');
        }
      });

      if (!search.value.trim()) {
        emptyEl.hidden = true;
        statusEl.textContent = '';
      }

      refreshGroupAria();

      if (activeLink) {
        const group = activeLink.closest('[data-nav-group]');
        const groupLabel = group ? $('.ec-nav__label', group)?.textContent : '';
        contextEl.textContent = groupLabel ? groupLabel + ' / ' + activeLink.textContent.trim() : activeLink.textContent.trim();
      } else {
        contextEl.textContent = 'Overview';
      }
    }

    const collapsed = readCollapsed();
    shellEl.dataset.collapsed = collapsed ? 'true' : 'false';
    document.body.dataset.railCollapsed = collapsed ? 'true' : 'false';
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');

    collapseBtn.addEventListener('click', () => {
      setCollapsed(shellEl.dataset.collapsed !== 'true');
    });

    groups.forEach((group) => {
      const btn = $('[data-nav-group-btn]', group);
      btn.addEventListener('click', () => {
        if (isDesktop() && shellEl.dataset.collapsed === 'true') {
          setCollapsed(false);
          setGroupOpen(group, true);
          return;
        }
        setGroupOpen(group, !group.classList.contains('is-open'));
      });
    });

    menuBtn.addEventListener('click', () => setDrawer(menuBtn.getAttribute('aria-expanded') !== 'true'));
    scrim.addEventListener('click', () => {
      setDrawer(false);
      menuBtn.focus();
    });

    profileBtn.addEventListener('click', () => {
      if (profile.dataset.open === 'true') closeProfile();
      else openProfile();
    });

    document.addEventListener('pointerdown', (event) => {
      if (profile.dataset.open !== 'true') return;
      if (!profile.contains(event.target)) closeProfile();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && profile.dataset.open === 'true') {
        closeProfile();
        profileBtn.focus();
      }
    });

    $$('[data-logout]').forEach((button) => button.addEventListener('click', signOut));

    nav.addEventListener('click', (event) => {
      const link = event.target.closest('a[href]');
      if (link && !isDesktop()) setDrawer(false);
    });

    search.addEventListener('input', filterNav);
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        search.value = '';
        filterNav();
        search.blur();
        return;
      }
      if (event.key === 'Enter' || event.key === 'ArrowDown') {
        const first = $('[data-nav-link]:not(.is-filtered-out)', nav);
        if (first) {
          event.preventDefault();
          if (event.key === 'Enter') first.click();
          else first.focus();
        }
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || (document.activeElement && document.activeElement.isContentEditable)) return;
      event.preventDefault();
      if (isDesktop() && shellEl.dataset.collapsed === 'true') setCollapsed(false);
      search.focus();
    });

    window.addEventListener('resize', refreshGroupAria);

    // The nav is rendered in the shell, but the section changes as admin.js
    // draws. Expose a single sync helper so the active route always agrees with
    // the rendered section.
    EC.ui.syncAdminNav = syncAdminNav;
    syncAdminNav('admin.html' + location.hash);

    if (EC.theme) EC.theme.mountAll();
  }

  function shell(user, page) {
    const isAdmin = user.role === 'admin';
    document.body.classList.toggle('is-admin', isAdmin);

    const __ecPt = document.getElementById('ec-page-transition');

    if (isAdmin) {
      document.body.innerHTML = adminShell(user);
      if (__ecPt) document.body.appendChild(__ecPt);
      bindThemeSlots();
      initAdminShell(user);
    } else {
      document.body.innerHTML = studentShell(user, page);
      if (__ecPt) document.body.appendChild(__ecPt);
      bindThemeSlots();
      const skip = $('.skip');
      if (skip) skip.addEventListener('click', (e) => {
        e.preventDefault();
        $('#main').focus();
      });
      $$('[data-logout]').forEach((button) => button.addEventListener('click', signOut));
    }
  }

  function failure(view, error) {
    view.innerHTML = errorState(
      'Something went wrong',
      error.message,
      '<div class="row" style="justify-content:center"><button class="btn" type="button" data-retry>Try again</button><button class="btn btn-danger" type="button" data-reset>Clear local cache</button></div>'
    );

    $('[data-retry]', view).onclick = () => {
      location.href = location.pathname;
    };

    $('[data-reset]', view).onclick = () => {
      EC.store.reset();
      location.href = 'index.html';
    };
  }

  function run({ file, role, render }) {
    let user;

    try {
      user = EC.store.currentUser();
    } catch (e) {
      document.body.innerHTML = '<main><div id="view"></div></main>';
      failure($('#view'), e);
      return;
    }

    if (!user) {
      location.replace('login.html?next=' + encodeURIComponent(file));
      return;
    }

    shell(user, file);

    const view = $('#view');

    if (user.role !== role) {
      view.innerHTML = errorState(
        'Access restricted',
        role === 'admin'
          ? 'Only an administrator can open this page. Students cannot review or approve submissions.'
          : 'This page is for student accounts.',
        `<div class="row" style="justify-content:center"><a class="btn" href="${role === 'admin' ? 'dashboard.html' : 'admin.html'}">Go to my home</a><a class="btn btn-ghost" href="login.html">Switch account</a></div>`
      );
      return;
    }

    const notes = [];

    if (!EC.store.persistent) {
      notes.push('Browser storage is unavailable, so changes will be lost when you leave this page.');
    }

    if (notes.length) {
      const b = $('#banner');
      if (b) {
        b.className = 'notice warn';
        b.hidden = false;
        b.innerHTML = notes.map((n) => '<div>' + esc(n) + '</div>').join('');
      }
    }

    let ready = false;

    const draw = () => {
      try {
        if (new URLSearchParams(location.search).get('simulate') === 'error') {
          throw new Error('This is a simulated loading error for testing. "Try again" reloads without it.');
        }

        render(view, EC.store.currentUser());
        ready = true;
      } catch (e) {
        failure(view, e);
      }
    };

    setTimeout(draw, 350);

    window.addEventListener('storage', (e) => {
      if (!ready || e.key !== EC.CONFIG.STORAGE_KEY) return;

      if (document.querySelector('dialog[open]') || file === 'admin.html') {
        toast('Data changed in another tab. Refresh to see it.');
      } else {
        location.reload();
      }
    });
  }

  function page(opts) {
    EC.auth.init().then(
      () => run(opts),
      (e) => {
        document.body.innerHTML = '<main style="padding:20px;max-width:640px;margin:0 auto"><div id="view"></div></main>';
        failure($('#view'), e);
      }
    );
  }

  EC.ui = {
    $,
    $$,
    esc,
    num,
    demo,
    date,
    badge,
    toast,
    empty,
    errorState,
    formError,
    page,
    syncAdminNav: () => {}
  };
})();
