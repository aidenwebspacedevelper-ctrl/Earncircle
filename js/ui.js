/* Shared interface helpers: layout, navigation, states, toasts and page boot. */
(function () {
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n).toLocaleString('en-US');
  const demo = (n) => num(n) + ' DEMO';
  const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const LABELS = { pending: 'Pending', paused: 'Paused', active: 'Active', approved: 'Approved', rejected: 'Rejected', joined: 'Awaiting activity', in_review: 'In review', verified: 'Verified' };
  const badge = (status) => `<span class="badge ${esc(status)}">${LABELS[status] || esc(status)}</span>`;
  const $ = (sel, root = document) => root.querySelector(sel);

  const icon = (d) => `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  const NAV = {
    student: [
      ['dashboard.html', 'Dashboard', 'M3 11l9-8 9 8M5 10v11h14V10'],
      ['campaign.html', 'Campaigns', 'M3 5h18v14H3zM3 10h18M8 5v5M16 5v5'],
      ['tasks.html', 'Tasks', 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2'],
      ['referrals.html', 'Referrals', 'M16 21v-2a4 4 0 0 0-8 0v2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M16 11h6'],
      ['wallet.html', 'Wallet', 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2M17 14h.01']
    ],

    admin: [
      ['admin.html', 'Overview', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
      ['admin.html#review', 'Review', 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9'],
      ['admin.html#campaigns', 'Campaigns', 'M3 5h18v14H3zM3 10h18M8 5v5M16 5v5'],
      ['admin.html#tasks', 'Tasks', 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2'],
      ['admin.html#users', 'Users', 'M16 21v-2a4 4 0 0 0-8 0v2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7'],
      ['admin.html#audit', 'Audit Logs', 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'],
      ['admin.html#transactions', 'Transactions', 'M7 7h13l-3-3M17 17H4l3 3'],
      ['admin.html#referrals', 'Referrals', 'M16 21v-2a4 4 0 0 0-8 0v2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M16 11h6'],
      ['admin.html#withdrawals', 'Withdrawals', 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2M17 14h.01']
    ]
  };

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

  const empty = (title, text, action = '', glyph = '🌱') =>
    `<div class="state"><span class="icon" aria-hidden="true">${glyph}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

  const errorState = (title, text, action = '') =>
    `<div class="state error" role="alert"><span class="icon" aria-hidden="true">⚠️</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

  const loading = () => '<span class="sr-only" role="status">Loading…</span><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';

  function formError(root, message) {
    const el = $('.form-error', root);
    el.textContent = message || '';
    el.hidden = !message;
    if (message) el.scrollIntoView({ block: 'nearest' });
  }

  function shell(user, page) {
    const items = NAV[user.role];
    const home = items[0][0];

    const links = items.map(([href, label, d]) =>
      `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${icon(d)}<span>${label}</span></a>`
    ).join('');

    const isAdmin = user.role === 'admin';
    document.body.classList.toggle('is-admin', isAdmin);

    const subLinks = items.map(([href, label]) =>
      `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${label}</a>`
    ).join('');

    const brand = `<a class="brand" href="${home}" aria-label="EarnCircle home"><img src="assets/logo.svg" alt="" width="36" height="36"><span class="brand-wordmark"><span class="brand-earn">Earn</span><span class="brand-circle">Circle</span></span></a>`;

    const __ecPt = document.getElementById('ec-page-transition');
    document.body.innerHTML = `
      <a class="skip" href="#main">Skip to content</a>

      <div class="shell">
        <aside class="sidebar">
          ${brand}
          <nav aria-label="Main">${links}</nav>
        </aside>

        <div>
          <header class="topbar">
            ${brand}
            <div class="user">
              <span class="avatar" aria-hidden="true">${esc(user.name.charAt(0).toUpperCase())}</span>
              <span class="user-name">${esc(user.name)}</span>
              ${isAdmin ? '<span class="badge neutral">Admin</span>' : ''}
              <button class="btn btn-ghost btn-sm" id="logout" type="button">Log out</button>
            </div>
          </header>

          <main id="main" tabindex="-1">
            <div id="banner" hidden></div>
            ${isAdmin ? `<nav class="subnav" aria-label="Admin sections">${subLinks}</nav>` : ''}
            <div id="view">${loading()}</div>
          </main>
        </div>
      </div>

      ${isAdmin ? '' : `<nav class="bottom-nav" aria-label="Main mobile">${links}</nav>`}
    `;

    if (__ecPt) document.body.appendChild(__ecPt);
    $('.skip').addEventListener('click', (e) => {
      e.preventDefault();
      $('#main').focus();
    });

    $('#logout').addEventListener('click', () => {
      EC.auth.signOut().finally(() => {
        location.href = 'index.html';
      });
    });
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
        `<div class="row" style="justify-content:center"><a class="btn" href="${NAV[user.role][0][0]}">Go to my home</a><a class="btn btn-ghost" href="login.html">Switch account</a></div>`
      );
      return;
    }

    const notes = [];

    if (!EC.store.persistent) {
      notes.push('Browser storage is unavailable, so changes will be lost when you leave this page.');
    }

    if (notes.length) {
      const b = $('#banner');
      b.className = 'notice warn';
      b.hidden = false;
      b.innerHTML = notes.map((n) => '<div>' + esc(n) + '</div>').join('');
    }

    let ready = false;

    const draw = () => {
      try {
        if (new URLSearchParams(location.search).get('simulate') === 'error') {
          throw new Error('This is a simulated loading error for testing. “Try again” reloads without it.');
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
    esc,
    num,
    demo,
    date,
    badge,
    toast,
    empty,
    errorState,
    formError,
    page
  };
})();
