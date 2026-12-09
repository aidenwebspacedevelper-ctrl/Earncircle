
(function () {
  const { $, esc, num, demo, date, badge, toast, empty, formError, page } = EC.ui;
  let view, tab = 'pending', txFilter = 'all';

  const SECTIONS = {
    '#review': 'review',
    '#tasks': 'tasks',
    '#create': 'tasks',
    '#users': 'users',
    '#audit': 'audit',
    '#transactions': 'transactions',
    '#referrals': 'referrals',
    '#withdrawals': 'withdrawals'
  };

  const TITLES = {
    overview: ['Admin dashboard', 'Live account statistics from Supabase.'],
    review: ['Review submissions', 'Approve or reject demo submissions from students.'],
    tasks: ['Sponsored tasks', 'Create demo tasks and pause or resume existing ones.'],
    users: ['Users', 'Registered EarnCircle accounts from Supabase.'],
    audit: ['Audit Logs', 'A record of important actions performed across EarnCircle.'],
    transactions: ['Transactions', 'Every demo reward across the platform.'],
    referrals: ['Referral activity', 'Who invited whom, and whether it qualified.'],
    withdrawals: ['Withdrawals', 'Not available in this prototype.']
  };

  const stat = (label, value, unit, cls = '') =>
    `<div class="card stat ${cls}">
      <span class="label">${label}</span>
      <span class="value">${num(value)}</span>
      <span class="unit">${unit}</span>
    </div>`;

  const table = (heads, rows) =>
    `<div class="table-wrap">
      <table class="responsive">
        <thead>
          <tr>${heads.map(([h, c]) => `<th class="${c || ''}">${h}</th>`).join('')}</tr>
        </thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>`;

  const row = (heads, cells) =>
    `<tr>${cells.map((c, i) =>
      `<td data-label="${heads[i][0]}" class="${heads[i][1] || ''}">${c}</td>`
    ).join('')}</tr>`;

  function overview(st) {
    return `
      <section class="stats">
        ${stat('Registered accounts', st.totalAccounts, 'ACCOUNTS')}
        ${stat('Active accounts', st.activeAccounts, 'ACTIVE')}
        ${stat('Suspended accounts', st.suspendedAccounts, 'SUSPENDED')}
        ${stat('Admin accounts', st.adminAccounts, 'ADMINS')}
        ${stat('Verified email accounts', st.verifiedAccounts, 'VERIFIED')}
      </section>

      <section class="card">
        <h2>Account statistics</h2>
        <p class="small muted">
          These figures are retrieved directly from the EarnCircle Supabase database.
          They update whenever the Overview is loaded.
        </p>
      </section>
    `;
  }

  function reviewSection(d) {
    const data = d.data;
    const list = data.submissions
      .filter((s) => (s.status === 'pending') === (tab === 'pending'))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    return `
      <div class="filters" role="group" aria-label="Submission status">
        <button type="button" class="chip" data-tab="pending" aria-pressed="${tab === 'pending'}">
          Pending (${data.submissions.filter((s) => s.status === 'pending').length})
        </button>
        <button type="button" class="chip" data-tab="done" aria-pressed="${tab === 'done'}">
          Reviewed
        </button>
      </div>

      ${list.length
        ? list.map((s) => {
            const u = data.users.find((x) => x.id === s.userId);
            const t = data.tasks.find((x) => x.id === s.taskId);

            return `
              <article class="card submission" data-id="${esc(s.id)}">
                <div class="row between">
                  <h3 style="margin:0">${esc(t ? t.title : 'Removed task')}</h3>
                  ${badge(s.status)}
                </div>

                <p class="small muted">
                  ${esc(u ? u.name : 'Unknown')} · submitted ${date(s.submittedAt)} ·
                  <strong>${demo(s.reward)}</strong>
                </p>

                <p class="quote">${esc(s.note)}</p>

                ${s.proofUrl
                  ? `<p class="proof-link small">
                      Proof link:
                      <a href="${esc(s.proofUrl)}" target="_blank" rel="noopener noreferrer nofollow">${esc(s.proofUrl)}</a>
                      <span class="muted">(opens an external site, treat with care)</span>
                    </p>`
                  : ''}

                ${s.status === 'pending'
                  ? `
                    <label>
                      <span class="sr-only">Feedback</span>
                      <input name="feedback" maxlength="300" placeholder="Feedback (required to reject)">
                    </label>
                    <div class="form-error" role="alert" hidden></div>
                    <div class="row">
                      <button class="btn btn-sm" type="button" data-decide="approved">Approve</button>
                      <button class="btn btn-sm btn-danger" type="button" data-decide="rejected">Reject</button>
                    </div>
                  `
                  : s.feedback
                    ? `<p class="small"><strong>Feedback:</strong> ${esc(s.feedback)}</p>`
                    : ''
                }
              </article>
            `;
          }).join('')
        : empty(
            tab === 'pending' ? 'Review queue is clear' : 'Nothing reviewed yet',
            tab === 'pending'
              ? 'New student submissions will appear here.'
              : 'Approved and rejected submissions will appear here.',
            '',
            '✅'
          )
      }
    `;
  }

  function tasksSection(d) {
    const data = d.data;
    const opt = (v, label) =>
      `<option value="${esc(v)}">${esc(label)}</option>`;

    return `
      <div class="columns">
        <section class="card" id="create">
          <h2>Create a demo task</h2>

          <form id="create-form" novalidate>
            <div class="form-error" role="alert" hidden></div>

            <div class="form-grid">
              <label class="field full">
                <span>Title</span>
                <input name="taskTitle" maxlength="80" placeholder="e.g. Summarise a lecture in five bullets">
              </label>

              <label class="field">
                <span>Campaign</span>
                <select name="campaignId">
                  ${opt('', 'Choose…')}
                  ${data.campaigns.map((c) =>
                    opt(c.id, c.name + ' (' + EC.store.campaignStats(c.id, data).remaining + ' DEMO left)')
                  ).join('')}
                </select>
              </label>

              <label class="field">
                <span>Category</span>
                <select name="category">
                  ${opt('', 'Choose…')}
                  ${EC.CONFIG.CATEGORIES.map((c) => opt(c, c)).join('')}
                </select>
              </label>

              <label class="field">
                <span>Estimated time (minutes)</span>
                <input name="minutes" type="number" min="1" max="240" inputmode="numeric" placeholder="15">
              </label>

              <label class="field">
                <span>Reward (DEMO credits)</span>
                <input name="reward" type="number" min="1" max="500" inputmode="numeric" placeholder="40">
              </label>

              <label class="field full">
                <span>Description</span>
                <textarea name="description" maxlength="300" placeholder="One or two sentences students will see on the task card."></textarea>
                <span class="hint">20–300 characters.</span>
              </label>

              <label class="field full">
                <span>Instructions (one per line)</span>
                <textarea name="instructions" placeholder="Read the article&#10;Write a summary"></textarea>
              </label>
            </div>

            <button class="btn" type="submit">Publish demo task</button>
          </form>
        </section>

        <section class="card">
          <h2>All tasks (${data.tasks.length})</h2>
          <ul class="list">
            ${data.tasks.map((t) => `
              <li>
                <div class="main">
                  <strong>${esc(t.title)}</strong>
                  <div class="small muted">
                    ${esc(t.category)} · ${t.minutes} min · ${demo(t.reward)}
                  </div>
                </div>

                <div class="side">
                  ${badge(t.active ? 'active' : 'paused')}
                  <button class="btn btn-sm btn-ghost" type="button" data-toggle="${esc(t.id)}">
                    ${t.active ? 'Pause' : 'Resume'}
                  </button>
                </div>
              </li>
            `).join('')}
          </ul>
        </section>
      </div>
    `;
  }

  // LIVE USERS SECTION
  function usersSection(users) {
    const H = [
      ['Name'],
      ['Role'],
      ['Account status'],
      ['Email verification'],
      ['Joined']
    ];

    return `
      <section class="card">
        <h2>Registered users (${users.length})</h2>

        ${users.length
          ? table(H, users.map((u) => row(H, [
              `<strong>${esc(u.full_name || 'Unnamed user')}</strong>`,
              u.role === 'admin'
                ? '<span class="badge neutral">Admin</span>'
                : 'Student',
              badge(u.status),
              u.email_verified_at
                ? '<span class="badge neutral">Verified</span>'
                : '<span class="badge demo">Unverified</span>',
              date(u.created_at)
            ])))
          : empty(
              'No registered users',
              'Registered accounts will appear here.',
              '',
              '👥'
            )
        }

        <p class="small muted" style="margin:14px 0 0">
          Live Supabase records. This section is currently read-only.
        </p>
      </section>
    `;
  }

  // LIVE AUDIT LOGS SECTION
  function auditSection(logs, profiles) {
    const names = new Map(
      profiles.map((profile) => [profile.id, profile.full_name])
    );

    const actions = [...new Set(
      logs.map((log) => log.action).filter(Boolean)
    )];

    const rows = logs.map((log) => {
      const actor = log.actor_id
        ? names.get(log.actor_id) || log.actor_id
        : 'System';

      const metadata = JSON.stringify(log.metadata || {}, null, 2);

      const searchText = [
        actor,
        log.actor_id,
        log.action,
        log.target_type,
        log.target_id,
        metadata
      ].join(' ').toLowerCase();

      return `
        <tr
          data-audit-row
          data-search="${esc(searchText)}"
          data-action="${esc(log.action || '')}"
        >
          <td>
            <strong>${esc(actor)}</strong>
            <div class="small muted">${esc(log.actor_id || '')}</div>
          </td>
          <td>${esc(log.action || 'Unknown')}</td>
          <td>${esc(log.target_type || '—')}</td>
          <td>${esc(log.target_id || '—')}</td>
          <td>
            <details>
              <summary>View details</summary>
              <pre>${esc(metadata)}</pre>
            </details>
          </td>
          <td>${esc(new Date(log.created_at).toLocaleString('en-GB'))}</td>
        </tr>
      `;
    }).join('');

    return `
      <section class="card">
        <div class="filters">
          <input
            id="audit-search"
            type="search"
            placeholder="Search audit logs..."
            aria-label="Search audit logs"
          >

          <select id="audit-action" aria-label="Filter by action">
            <option value="all">All actions</option>
            ${actions.map((action) =>
              `<option value="${esc(action)}">${esc(action)}</option>`
            ).join('')}
          </select>
        </div>

        <div class="table-wrap">
          <table class="responsive">
            <thead>
              <tr>
                <th>Admin / Actor</th>
                <th>Action</th>
                <th>Target type</th>
                <th>Target ID</th>
                <th>Details</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="6">No audit records found.</td></tr>'}
            </tbody>
          </table>
        </div>

        <p class="small muted" style="margin-top:14px">
          Showing the latest ${logs.length} audit records. This section is read-only.
        </p>
      </section>
    `;
  }

  function transactionsSection(d) {
    const H = [
      ['Date'],
      ['Student'],
      ['Description'],
      ['Type'],
      ['Status'],
      ['Amount', 'num']
    ];

    const rows = d.transactions.filter((t) =>
      txFilter === 'all' || t.status === txFilter
    );

    return `
      <section class="card">
        <div class="row between">
          <h2>Transactions (${rows.length})</h2>

          <div class="filters" role="group" aria-label="Filter transactions">
            ${['all', 'pending', 'approved', 'rejected'].map((f) => `
              <button type="button" class="chip" data-tx="${f}" aria-pressed="${f === txFilter}">
                ${f[0].toUpperCase() + f.slice(1)}
              </button>
            `).join('')}
          </div>
        </div>

        ${rows.length
          ? table(H, rows.map((t) => row(H, [
              date(t.date),
              esc(t.user),
              esc(t.title),
              t.type,
              badge(t.status),
              `<span class="${t.status === 'rejected' ? 'struck' : ''}">${demo(t.reward)}</span>`
            ])))
          : empty('No transactions', 'Nothing matches this filter.', '', '🧾')
        }
      </section>
    `;
  }

  function referralsSection(d) {
    const H = [
      ['Invited by'],
      ['Friend'],
      ['Joined'],
      ['Status'],
      ['Reward', 'num']
    ];

    return `
      <section class="card">
        <h2>Referral activity (${d.referrals.length})</h2>

        ${d.referrals.length
          ? table(H, d.referrals.map((r) => row(H, [
              esc(r.referrer),
              esc(r.name),
              date(r.joinedAt),
              badge(r.status),
              r.status === 'joined' ? '–' : demo(r.reward)
            ])))
          : empty(
              'No referrals yet',
              'They appear here when a student signs up with a referral code.',
              '',
              '🤝'
            )
        }

        <p class="small muted" style="margin:14px 0 0">
          A referral is verified automatically when the invited student has an approved task. Manual overrides need a backend.
        </p>
      </section>
    `;
  }

  function withdrawalsSection() {
    return `
      <section class="card">
        <div class="state" style="margin:0">
          <span class="icon" aria-hidden="true">🔒</span>
          <h3>Withdrawals are not part of this prototype</h3>
          <p>
            DEMO credits have no monetary value, so there is nothing to pay out and no withdrawal requests to manage.
          </p>
          <button class="btn" type="button" disabled>Process withdrawals (unavailable)</button>
        </div>
      </section>

      <section class="card">
        <h2>Needed before real payouts</h2>
        <ul class="todo">
          <li>Server-side ledger and authentication</li>
          <li>Identity and age verification</li>
          <li>A payment provider and payout approval workflow</li>
          <li>Fraud checks, audit logs, tax and legal review</li>
        </ul>
      </section>
    `;
  }

  async function draw() {
    const section = SECTIONS[location.hash] || 'overview';

    const version = (draw.version || 0) + 1;
    draw.version = version;

    let body;
    let live = false;

    try {
      if (section === 'overview') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Admin dashboard</h1>
              <p class="muted">Loading live account statistics...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading account data...</section>
        `;

        const client = await EC.auth.getClient();

        const results = await Promise.all([
          client.from('profiles')
            .select('id', { count: 'exact', head: true }),

          client.from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'active'),

          client.from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'suspended'),

          client.from('user_roles')
            .select('user_id', { count: 'exact', head: true })
            .eq('role', 'admin'),

          client.from('profiles')
            .select('id', { count: 'exact', head: true })
            .not('email_verified_at', 'is', null)
        ]);

        if (version !== draw.version) return;

        const failed = results.find((result) => result.error);

        if (failed) {
          throw new Error(failed.error.message || 'Could not load account statistics.');
        }

        const stats = {
          totalAccounts: results[0].count || 0,
          activeAccounts: results[1].count || 0,
          suspendedAccounts: results[2].count || 0,
          adminAccounts: results[3].count || 0,
          verifiedAccounts: results[4].count || 0
        };

        body = overview(stats);
        live = true;

      } else if (section === 'users') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Users</h1>
              <p class="muted">Loading registered accounts from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading users...</section>
        `;

        const client = await EC.auth.getClient();

        const [profilesResult, rolesResult] = await Promise.all([
          client
            .from('profiles')
            .select('id, full_name, status, email_verified_at, created_at')
            .order('created_at', { ascending: false }),

          client
            .from('user_roles')
            .select('user_id, role')
        ]);

        if (version !== draw.version) return;

        if (profilesResult.error) {
          throw new Error(profilesResult.error.message);
        }

        if (rolesResult.error) {
          throw new Error(rolesResult.error.message);
        }

        const rolesByUser = {};

        rolesResult.data.forEach((item) => {
          if (item.role === 'admin') {
            rolesByUser[item.user_id] = 'admin';
          } else if (!rolesByUser[item.user_id]) {
            rolesByUser[item.user_id] = 'student';
          }
        });

        const users = profilesResult.data.map((user) => ({
          ...user,
          role: rolesByUser[user.id] || 'student'
        }));

        body = usersSection(users);
        live = true;

      } else if (section === 'audit') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Audit Logs</h1>
              <p class="muted">Loading platform activity from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading audit records...</section>
        `;

        const client = await EC.auth.getClient();

        const [logsResult, profilesResult] = await Promise.all([
          client
            .from('audit_logs')
            .select('id, actor_id, action, target_type, target_id, metadata, created_at')
            .order('created_at', { ascending: false })
            .limit(200),

          client
            .from('profiles')
            .select('id, full_name')
        ]);

        if (version !== draw.version) return;

        if (logsResult.error) {
          throw new Error(logsResult.error.message);
        }

        if (profilesResult.error) {
          throw new Error(profilesResult.error.message);
        }

        body = auditSection(
          logsResult.data || [],
          profilesResult.data || []
        );

        live = true;

      } else {
        const d = EC.store.adminData();

        body = {
          review: reviewSection,
          tasks: tasksSection,
          transactions: transactionsSection,
          referrals: referralsSection,
          withdrawals: withdrawalsSection
        }[section](d);
      }

    } catch (err) {
      if (version !== draw.version) return;

      body = `
        <section class="card">
          <h2>Could not load ${section === 'users' ? 'users' : section === 'audit' ? 'audit logs' : 'account statistics'}</h2>
          <p class="small muted">${esc(err.message)}</p>
          <button class="btn" type="button" id="retry-overview">
            Try again
          </button>
        </section>
      `;

      if (section !== 'overview' && section !== 'users' && section !== 'audit') {
        toast(err.message, 'error');
        return;
      }
    }

    if (version !== draw.version) return;

    view.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${TITLES[section][0]}</h1>
          <p class="muted">${TITLES[section][1]}</p>
        </div>
        <span class="badge ${live ? 'neutral' : 'demo'}">
          ${live ? 'LIVE DATA' : 'DEMO'}
        </span>
      </div>
      ${body}
    `;

    const retry = $('#retry-overview', view);

    if (retry) {
      retry.addEventListener('click', () => draw());
    }

    // AUDIT LOG SEARCH AND FILTER
    const auditSearchInput = $('#audit-search', view);
    const auditActionSelect = $('#audit-action', view);

    function filterAuditLogs() {
      const search = (auditSearchInput?.value || '').toLowerCase();
      const action = auditActionSelect?.value || 'all';

      view.querySelectorAll('[data-audit-row]').forEach((row) => {
        const matchesSearch = row.dataset.search.includes(search);
        const matchesAction = action === 'all' || row.dataset.action === action;

        row.hidden = !(matchesSearch && matchesAction);
      });
    }

    auditSearchInput?.addEventListener('input', filterAuditLogs);
    auditActionSelect?.addEventListener('change', filterAuditLogs);

    const current = 'admin.html' +
      (section === 'overview' ? '' : '#' + section);

    document.querySelectorAll('.sidebar nav a, .subnav a').forEach((a) =>
      a.getAttribute('href') === current
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current')
    );

    const active = $('.subnav a[aria-current=page]');

    if (active && active.scrollIntoView) {
      active.scrollIntoView({
        inline: 'center',
        block: 'nearest'
      });
    }

    const form = $('#create-form', view);

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();

        const f = form.elements;

        try {
          EC.store.createTask({
            title: f.taskTitle.value,
            campaignId: f.campaignId.value,
            category: f.category.value,
            minutes: f.minutes.value,
            reward: f.reward.value,
            description: f.description.value,
            instructions: f.instructions.value
          });

          draw();
          toast('Demo task published. Students can see it now.');

        } catch (err) {
          formError(form, err.message);
        }
      });
    }
  }

  page({
    file: 'admin.html',
    role: 'admin',

    render(el) {
      view = el;

      view.onclick = (e) => {
        const t = e.target.closest('[data-tab]');
        const d = e.target.closest('[data-decide]');
        const tg = e.target.closest('[data-toggle]');
        const tx = e.target.closest('[data-tx]');

        try {
          if (t) {
            tab = t.dataset.tab;
            draw();
          }

          if (tx) {
            txFilter = tx.dataset.tx;
            draw();
          }

          if (tg) {
            const on = EC.store.toggleTask(tg.dataset.toggle);
            draw();
            toast(on ? 'Task resumed.' : 'Task paused. Students no longer see it.');
          }

        } catch (err) {
          toast(err.message, 'error');
        }

        if (d) {
          const card = d.closest('[data-id]');

          try {
            EC.store.review(
              card.dataset.id,
              d.dataset.decide,
              $('[name=feedback]', card).value
            );

            draw();
            toast('Submission ' + d.dataset.decide + '.');

          } catch (err) {
            formError(card, err.message);
          }
        }
      };

      window.addEventListener('hashchange', () => {
        try {
          draw();
        } catch (e) {
          toast(e.message, 'error');
        }

        window.scrollTo(0, 0);
      });

      draw();
    }
  });
})();


