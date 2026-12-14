(function () {
  const { $, esc, num, demo, date, badge, toast, empty, formError, page } = EC.ui;

  let view;
  let tab = 'pending';
  let txFilter = 'all';
  let wdFilter = 'all';

  const SECTIONS = {
    '#review': 'review',
    '#review-pending': 'review',
    '#review-approved': 'review',
    '#review-rejected': 'review',
    '#tasks': 'tasks',
    '#tasks-create': 'tasks',
    '#create': 'tasks',
    '#campaigns': 'campaigns',
    '#campaigns-create': 'campaigns',
    '#funding': 'campaigns',
    '#users': 'users',
    '#audit': 'audit',
    '#transactions': 'transactions',
    '#referrals': 'referrals',
    '#withdrawals': 'withdrawals'
  };

  const TITLES = {
    overview: ['Admin dashboard', 'Live operations across accounts, campaigns and payouts.'],
    review: ['Review submissions', 'Approve or reject student task submissions in Supabase.'],
    tasks: ['Sponsored tasks', 'Create tasks in Supabase and manage their status.'],
    campaigns: ['Campaign management', 'Create campaigns, manage sponsor funding and monitor campaign budgets.'],
    users: ['Users', 'Registered EarnCircle accounts from Supabase.'],
    audit: ['Audit Logs', 'A record of important actions performed across EarnCircle.'],
    transactions: ['Transactions', 'Live task reward transactions from Supabase in NGN.'],
    referrals: ['Referral activity', 'Who invited whom, and whether it qualified.'],
    withdrawals: ['Withdrawals', 'Review student NGN withdrawal requests and mark payouts paid.']
  };

  /* The review section is also addressable per status so the admin nav can
     deep-link straight to pending, approved or rejected work. */
  function reviewTab() {
    if (location.hash === '#review-approved') return 'approved';
    if (location.hash === '#review-rejected') return 'rejected';
    return 'pending';
  }

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  const toKobo = (value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Enter a valid amount greater than zero.');
    }
    const kobo = Math.round(amount * 100);
    if (!Number.isSafeInteger(kobo) || kobo <= 0) {
      throw new Error('The amount is too large or invalid.');
    }
    return kobo;
  };

  const localDateValue = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 16);
  };

  const dateValue = (value) => {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw new Error('Enter a valid campaign date.');
    }
    return d.toISOString();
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

  const shortDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  const pct = (part, whole) => {
    if (!whole) return 0;
    return Math.min(100, Math.max(0, (part / whole) * 100));
  };

  function overview(st) {
    const ok = st.ok || {};
    const queue = st.queue || [];
    const funds = st.funds || [];
    const activity = st.activity || [];
    const total = st.totalAccounts || 0;
    const activeShare = pct(st.activeAccounts, total);
    const suspendedShare = pct(st.suspendedAccounts, total);

    return `
      <section class="ov-hero">
        <div class="ov-hero__lead">
          <span class="ov-label">Awaiting review</span>
          <span class="ov-big">${ok.review ? num(st.pendingReviews) : '—'}</span>
          <p>${
            !ok.review
              ? 'The submission queue could not be read right now.'
              : st.pendingReviews === 0
                ? 'The queue is clear. New student proof will appear here for a decision.'
                : `Submission${st.pendingReviews === 1 ? '' : 's'} waiting on a decision before a student can be paid.`
          }</p>
          <a class="btn btn-sm" href="admin.html#review-pending">Open review queue</a>
        </div>

        <dl class="ov-facts">
          <div>
            <dt>Registered students</dt>
            <dd>${ok.accounts ? num(st.students) : '—'}</dd>
            <span>${ok.accounts ? num(st.adminAccounts) + ' admin account' + (st.adminAccounts === 1 ? '' : 's') : 'Unavailable'}</span>
          </div>
          <div>
            <dt>Active campaigns</dt>
            <dd>${ok.campaigns ? num(st.activeCampaigns) : '—'}</dd>
            <span>${ok.campaigns ? num(st.totalCampaigns) + ' campaign' + (st.totalCampaigns === 1 ? '' : 's') + ' in total' : 'Unavailable'}</span>
          </div>
          <div>
            <dt>Live tasks</dt>
            <dd>${ok.tasks ? num(st.activeTasks) : '—'}</dd>
            <span>${ok.tasks ? num(st.totalTasks) + ' task' + (st.totalTasks === 1 ? '' : 's') + ' in total' : 'Unavailable'}</span>
          </div>
          <div>
            <dt>Verified funding</dt>
            <dd>${ok.funding ? money(st.verifiedFunding) : '—'}</dd>
            <span>${ok.funding ? num(st.fundingRecords) + ' funding record' + (st.fundingRecords === 1 ? '' : 's') : 'Unavailable'}</span>
          </div>
        </dl>
      </section>

      ${st.unavailable.length
        ? `<p class="data-note">Some live datasets could not be read: ${esc(st.unavailable.join(', '))}. Affected panels are marked unavailable instead of showing invented numbers.</p>`
        : ''
      }

      <div class="ov-grid">
        <section class="ov-panel">
          <div class="ov-panel__head">
            <div>
              <h2>Review queue</h2>
              <p>Oldest pending submissions, newest last.</p>
            </div>
            <a class="link-more" href="admin.html#review-pending">View all</a>
          </div>
          <div class="ov-panel__body">
            ${!ok.review
              ? `<p class="data-unavailable">Submission data is unavailable right now.</p>`
              : queue.length
                ? queue.map((item) => `
                    <a class="ov-review" href="admin.html#review-pending">
                      <span class="ov-review__main">
                        <strong>${esc(item.taskTitle)}</strong>
                        <span>${esc(item.student)} · submitted ${shortDate(item.created_at)}</span>
                      </span>
                      <span class="ov-review__side">
                        <span class="amt">${money(item.reward_kobo)}</span>
                        ${badge('pending')}
                      </span>
                    </a>
                  `).join('')
                : `<div class="ov-empty"><strong>Queue clear</strong>No student submissions are waiting for review.</div>`
            }
          </div>
        </section>

        <section class="ov-panel">
          <div class="ov-panel__head">
            <div>
              <h2>Campaign funding</h2>
              <p>Verified funding against each campaign target.</p>
            </div>
            <a class="link-more" href="admin.html#funding">All campaigns</a>
          </div>
          <div class="ov-panel__body">
            ${!ok.campaigns || !ok.funding
              ? `<p class="data-unavailable">Campaign funding data is unavailable right now.</p>`
              : funds.length
                ? funds.map((fund) => `
                    <div class="ov-fund">
                      <div class="ov-fund__top">
                        <strong>${esc(fund.title)}</strong>
                        <span>${fund.target ? money(fund.funded) + ' / ' + money(fund.target) : money(fund.funded)}</span>
                      </div>
                      <div class="ov-fund__bar"><i class="${fund.target ? '' : 'is-muted'}" style="width:${fund.progress.toFixed(1)}%"></i></div>
                      <div class="ov-fund__meta">
                        <span>${fund.target ? fund.progress.toFixed(1) + '% of target' : 'No target set'}</span>
                        <span>${money(fund.spent)} paid out</span>
                      </div>
                    </div>
                  `).join('')
                : `<div class="ov-empty"><strong>No campaigns yet</strong>Create a campaign and record sponsor funding to see progress here.</div>`
            }
          </div>
        </section>

        <section class="ov-panel">
          <div class="ov-panel__head">
            <div>
              <h2>Accounts</h2>
              <p>Status of every registered account.</p>
            </div>
            <a class="link-more" href="admin.html#users">Manage users</a>
          </div>
          <div class="ov-panel__body">
            ${!ok.accounts
              ? `<p class="data-unavailable">Account data is unavailable right now.</p>`
              : total
                ? `
                  <div class="ov-seg" role="img" aria-label="${num(st.activeAccounts)} active and ${num(st.suspendedAccounts)} suspended accounts">
                    <i class="is-active" style="width:${activeShare}%"></i>
                    <i class="is-suspended" style="width:${suspendedShare}%"></i>
                  </div>
                  <dl class="ov-legend">
                    <div><dt>Active</dt><dd>${num(st.activeAccounts)}</dd></div>
                    <div><dt>Suspended</dt><dd>${num(st.suspendedAccounts)}</dd></div>
                    <div><dt>Admins</dt><dd>${num(st.adminAccounts)}</dd></div>
                  </dl>
                  <p class="small muted" style="margin:10px 0 0">
                    ${num(st.unverifiedAccounts)} account${st.unverifiedAccounts === 1 ? '' : 's'} ${st.unverifiedAccounts === 1 ? 'has' : 'have'} not verified ${st.unverifiedAccounts === 1 ? 'its' : 'their'} email.
                  </p>
                `
                : `<div class="ov-empty"><strong>No accounts yet</strong>Registered students and admins will appear here.</div>`
            }
          </div>
        </section>

        <section class="ov-panel">
          <div class="ov-panel__head">
            <div>
              <h2>Recent activity</h2>
              <p>Latest entries from the audit log.</p>
            </div>
            <a class="link-more" href="admin.html#audit">Audit log</a>
          </div>
          <div class="ov-panel__body">
            ${!ok.audit
              ? `<p class="data-unavailable">Audit records are unavailable right now.</p>`
              : activity.length
                ? `<ul class="ov-timeline">
                    ${activity.map((entry) => `
                      <li>
                        <strong>${esc(entry.actor)} · ${esc(entry.action)}</strong>
                        <time datetime="${esc(entry.created_at)}">${esc(new Date(entry.created_at).toLocaleString('en-GB'))}</time>
                      </li>
                    `).join('')}
                  </ul>`
                : `<div class="ov-empty"><strong>No activity recorded</strong>Admin actions will be listed here as they happen.</div>`
            }
          </div>
        </section>
      </div>
    `;
  }

  function extractProofDetails(submission) {
    const rawProof = submission?.proof;
    const proofObj =
      rawProof && typeof rawProof === 'object' && !Array.isArray(rawProof)
        ? rawProof
        : {};

    const proofText =
      proofObj.text ??
      proofObj.written_text ??
      submission.proof_text ??
      submission.submission_text ??
      submission.note ??
      (typeof rawProof === 'string' ? rawProof : '');

    const proofUrl =
      proofObj.url ??
      proofObj.link ??
      proofObj.proof_url ??
      submission.proof_url ??
      submission.link_url ??
      '';

    const extraProofEntries = Object.entries(proofObj).filter(
      ([k, v]) => !['text', 'written_text', 'url', 'link', 'proof_url'].includes(k) && v != null && v !== ''
    );

    const rawData = submission?.proof_data;
    const dataObj =
      rawData && typeof rawData === 'object' && !Array.isArray(rawData)
        ? rawData
        : {};

    const extraDataEntries = Object.entries(dataObj).filter(
      ([, v]) => v != null && v !== ''
    );

    return {
      proofText: String(proofText || '').trim(),
      proofUrl: String(proofUrl || '').trim(),
      extraEntries: [...extraProofEntries, ...extraDataEntries]
    };
  }

  function renderProofExtra(entries) {
    if (!entries || !entries.length) return '';

    return `
      <div class="notice" style="margin:8px 0">
        ${entries.map(([k, v]) => `
          <div class="small"><strong>${esc(String(k))}:</strong> ${esc(typeof v === 'object' ? JSON.stringify(v) : String(v))}</div>
        `).join('')}
      </div>
    `;
  }

  function reviewSection(d) {
    const submissions = d.submissions || [];
    const tasks = d.tasks || [];
    const profiles = d.profiles || [];
    const signedUrls = d.signedUrls || new Map();

    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const counts = {
      pending: submissions.filter((s) => s.status === 'pending').length,
      approved: submissions.filter((s) => s.status === 'approved').length,
      rejected: submissions.filter((s) => s.status === 'rejected').length
    };

    const list = submissions
      .filter((s) => s.status === tab)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return `
      <div class="filters" role="group" aria-label="Submission status">
        ${['pending', 'approved', 'rejected'].map((status) => `
          <button type="button" class="chip" data-tab="${status}" aria-pressed="${tab === status}">
            ${status[0].toUpperCase() + status.slice(1)} (${counts[status]})
          </button>
        `).join('')}
      </div>

      ${list.length
        ? list.map((s) => {
            const student = profileMap.get(s.user_id);
            const task = taskMap.get(s.task_id);
            const rewardKobo = s.reward_kobo ?? task?.reward_kobo ?? 0;
            const { proofText, proofUrl, extraEntries } = extractProofDetails(s);
            const proofImage = s.proof_image_path || s.image_path || '';
            const signedUrl = proofImage ? signedUrls.get(proofImage) : '';
            const reviewNotes = s.review_notes || s.rejection_reason || s.feedback || '';

            return `
              <article class="card submission" data-submission-id="${esc(s.id)}">
                <div class="row between">
                  <h3 style="margin:0">${esc(task ? task.title : 'Campaign task')}</h3>
                  ${badge(s.status)}
                </div>

                <p class="small muted">
                  ${esc(student ? (student.full_name || 'Student') : (s.user_id || 'Unknown student'))} ·
                  submitted ${date(s.created_at)} ·
                  <strong>${money(rewardKobo)}</strong>
                </p>

                ${renderProofExtra(extraEntries)}

                ${proofText
                  ? `<p class="quote">${esc(proofText)}</p>`
                  : ''
                }

                ${proofUrl
                  ? `<p class="proof-link small">
                      Proof link:
                      <a href="${esc(proofUrl)}" target="_blank" rel="noopener noreferrer nofollow">${esc(proofUrl)}</a>
                      <span class="muted">(opens an external site, treat with care)</span>
                    </p>`
                  : ''
                }

                ${proofImage
                  ? signedUrl
                    ? `<div style="margin:10px 0">
                        <a href="${esc(signedUrl)}" target="_blank" rel="noopener noreferrer">
                          <img src="${esc(signedUrl)}" alt="Student proof screenshot" style="max-height:220px;border-radius:10px;border:1px solid var(--line,#e5e7eb)">
                        </a>
                      </div>`
                    : `<p class="small muted">Proof image file: <code>${esc(proofImage)}</code></p>`
                  : ''
                }

                ${!proofText && !proofUrl && !proofImage && !extraEntries.length
                  ? `<p class="small muted">No proof content was attached to this submission.</p>`
                  : ''
                }

                ${s.status === 'pending'
                  ? `
                    <label>
                      <span class="sr-only">Review notes</span>
                      <input name="feedback" maxlength="500" placeholder="Review notes (required if rejecting)">
                    </label>
                    <div class="form-error" role="alert" hidden></div>
                    <div class="row">
                      <button class="btn btn-sm" type="button" data-decide="approved">Approve</button>
                      <button class="btn btn-sm btn-danger" type="button" data-decide="rejected">Reject</button>
                    </div>
                  `
                  : reviewNotes
                    ? `<p class="small"><strong>Review notes:</strong> ${esc(reviewNotes)}</p>`
                    : ''
                }
              </article>
            `;
          }).join('')
        : empty(
            tab === 'pending'
              ? 'Review queue is clear'
              : tab === 'approved'
                ? 'No approved submissions yet'
                : 'No rejected submissions yet',
            tab === 'pending'
              ? 'New student task submissions from Supabase will appear here.'
              : tab === 'approved'
                ? 'Submissions you approve will be listed here.'
                : 'Submissions you reject, with the reason, will be listed here.',
            '',
            '✅'
          )
      }
    `;
  }

  function taskStatusButtons(task) {
    const status = String(task.status || 'draft').toLowerCase();
    const id = esc(task.id);
    const buttons = [];

    if (status === 'draft' || status === 'paused') {
      buttons.push(`
        <button class="btn btn-sm" type="button" data-task-id="${id}" data-task-status="active">
          Activate
        </button>
      `);
    }

    if (status === 'active') {
      buttons.push(`
        <button class="btn btn-sm btn-ghost" type="button" data-task-id="${id}" data-task-status="paused">
          Pause
        </button>
      `);
    }

    if (status !== 'closed') {
      buttons.push(`
        <button class="btn btn-sm btn-danger" type="button" data-task-id="${id}" data-task-status="closed">
          Close
        </button>
      `);
    }

    return buttons.join('');
  }

  function tasksSection(d) {
    const campaigns = d.campaigns || [];
    const tasks = d.tasks || [];
    const opt = (v, label) =>
      `<option value="${esc(v)}">${esc(label)}</option>`;

    return `
      <div class="columns">
        <section class="card" id="create">
          <h2>Create a sponsored task</h2>

          <form id="create-form" novalidate>
            <div class="form-error" role="alert" hidden></div>

            <div class="form-grid">
              <label class="field full">
                <span>Task title</span>
                <input name="taskTitle" maxlength="120" required placeholder="e.g. Summarise a lecture in five bullets">
              </label>

              <label class="field">
                <span>Campaign</span>
                <select name="campaignId" required>
                  ${opt('', 'Choose campaign…')}
                  ${campaigns.map((c) =>
                    opt(c.id, `${c.title || c.name} (${c.status || 'campaign'})`)
                  ).join('')}
                </select>
              </label>

              <label class="field">
                <span>Reward (NGN)</span>
                <input name="reward" type="number" min="1" step="0.01" inputmode="decimal" required placeholder="e.g. 500">
              </label>

              <label class="field">
                <span>Maximum completions</span>
                <input name="maxCompletions" type="number" min="1" step="1" inputmode="numeric" required placeholder="e.g. 50">
              </label>

              <label class="field full">
                <span>Description</span>
                <textarea name="description" maxlength="500" required placeholder="What students will see on the task card."></textarea>
              </label>

              <label class="field full">
                <span>Instructions</span>
                <textarea name="instructions" maxlength="2000" required placeholder="Step-by-step instructions for completing the task."></textarea>
              </label>

              <label class="field">
                <span>Accepted proof types</span>
                <select name="proofTypes" multiple size="3" required>
                  ${opt('text', 'Written response')}
                  ${opt('link', 'Proof link')}
                  ${opt('image', 'Image')}
                </select>
                <span class="hint">Hold Ctrl (or Cmd on Mac) to select more than one.</span>
              </label>

              <label class="field">
                <span>Proof instructions</span>
                <textarea name="proofInstructions" maxlength="1000" required placeholder="Tell students exactly what proof to submit."></textarea>
              </label>
            </div>

            <details style="margin:14px 0">
              <summary><strong>Sponsor extras (optional: promo code, badge/asset, custom fields)</strong></summary>
              <div class="form-grid" style="margin-top:12px">
                <label class="field">
                  <span>Required code / tag</span>
                  <input name="promoCode" maxlength="100" placeholder="e.g. CIRCLE20 or #EarnCircle">
                </label>

                <label class="field">
                  <span>Badge / asset link</span>
                  <input name="badgeUrl" type="url" maxlength="300" placeholder="https://...">
                </label>

                <label class="field full">
                  <span>Custom student input fields (comma-separated)</span>
                  <input name="customFields" maxlength="300" placeholder="e.g. TikTok Username, Referral Code Used">
                  <span class="hint">Each label becomes a required input box on the student's submission form.</span>
                </label>

                <label class="field full">
                  <span>Extra sponsor note</span>
                  <input name="extraNotes" maxlength="300" placeholder="e.g. Must keep badge visible for 24 hours">
                </label>
              </div>
            </details>

            <button class="btn" type="submit">Create task</button>
          </form>
        </section>

        <section class="card">
          <h2>All tasks (${tasks.length})</h2>
          ${tasks.length
            ? `<ul class="list">
                ${tasks.map((t) => {
                  const campaign = campaigns.find((c) => c.id === t.campaign_id);
                  const status = t.status || 'draft';
                  return `
                    <li>
                      <div class="main">
                        <strong>${esc(t.title)}</strong>
                        <div class="small muted">
                          ${esc(campaign ? campaign.title : 'Campaign')} · ${money(t.reward_kobo)} · Max ${esc(t.max_completions ?? '—')}
                        </div>
                      </div>

                      <div class="side">
                        ${badge(status)}
                        <div class="row">
                          ${taskStatusButtons(t)}
                          <button
                            class="btn btn-sm btn-danger"
                            type="button"
                            data-delete-task="${esc(t.id)}"
                            data-task-title="${esc(t.title)}"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </li>
                  `;
                }).join('')}
              </ul>`
            : empty('No tasks yet', 'Create your first task using the form.', '', '📝')
          }
        </section>
      </div>
    `;
  }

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

  function campaignCreateSection() {
    return `
      <section class="card">
        <h2>Create a campaign</h2>
        <p class="small muted">
          Create a campaign first. You can then record sponsor funding,
          verify the payment and activate the campaign.
        </p>

        <form id="campaign-create-form" novalidate>
          <div class="form-error" role="alert" hidden></div>

          <div class="form-grid">
            <label class="field full">
              <span>Campaign title</span>
              <input name="title" maxlength="120" required placeholder="e.g. Campus learning rewards">
            </label>

            <label class="field full">
              <span>Sponsor name</span>
              <input name="sponsor_name" maxlength="120" required placeholder="Business or organisation name">
            </label>

            <label class="field full">
              <span>Description</span>
              <textarea name="description" minlength="10" maxlength="5000" required placeholder="Explain what this campaign is about and what students need to do."></textarea>
            </label>

            <label class="field">
              <span>Target prize pool (NGN)</span>
              <input name="target_pool" type="number" min="0.01" step="0.01" placeholder="Optional">
              <span class="hint">This is a target, not verified funding.</span>
            </label>

            <label class="field">
              <span>Start date</span>
              <input name="starts_at" type="datetime-local">
            </label>

            <label class="field">
              <span>End date</span>
              <input name="ends_at" type="datetime-local">
            </label>
          </div>

          <button class="btn" type="submit">Create campaign</button>
        </form>
      </section>
    `;
  }

  function campaignFundingSection(campaign, funding) {
    const records = funding.filter((f) => f.campaign_id === campaign.id);

    if (!records.length) {
      return `
        <p class="small muted">No funding records have been added yet.</p>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="responsive">
          <thead>
            <tr>
              <th>Amount</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Status</th>
              <th>Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${records.map((f) => `
              <tr>
                <td data-label="Amount">${money(f.amount_kobo)}</td>
                <td data-label="Method">${esc(f.payment_method || '—')}</td>
                <td data-label="Reference">${esc(f.payment_reference || '—')}</td>
                <td data-label="Status">${badge(f.status)}</td>
                <td data-label="Date">${date(f.created_at)}</td>
                <td data-label="Action">
                  ${f.status === 'pending'
                    ? `
                      <div class="row">
                        <button
                          type="button"
                          class="btn btn-sm"
                          data-campaign-action="approve-funding"
                          data-funding-id="${esc(f.id)}"
                        >Verify</button>
                        <button
                          type="button"
                          class="btn btn-sm btn-danger"
                          data-campaign-action="reject-funding"
                          data-funding-id="${esc(f.id)}"
                        >Reject</button>
                      </div>
                    `
                    : f.rejection_reason
                      ? `<span class="small muted">${esc(f.rejection_reason)}</span>`
                      : '—'
                  }
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function campaignActions(campaign) {
    const status = campaign.status;
    const actions = [];

    if (['draft', 'pending_funding', 'paused'].includes(status)) {
      actions.push(`
        <button type="button" class="btn btn-sm btn-ghost"
          data-campaign-action="edit"
          data-campaign-id="${esc(campaign.id)}">
          Edit details
        </button>
      `);

      actions.push(`
        <button type="button" class="btn btn-sm btn-ghost"
          data-campaign-action="cover"
          data-campaign-id="${esc(campaign.id)}">
          Upload cover
        </button>
      `);
    }

    if (['draft', 'pending_funding', 'paused'].includes(status)) {
      actions.push(`
        <button type="button" class="btn btn-sm btn-ghost"
          data-campaign-action="funding-form"
          data-campaign-id="${esc(campaign.id)}">
          Record funding
        </button>
      `);
    }

    if (['draft', 'pending_funding', 'paused'].includes(status)) {
      actions.push(`
        <button type="button" class="btn btn-sm"
          data-campaign-action="activate"
          data-campaign-id="${esc(campaign.id)}">
          Activate
        </button>
      `);
    }

    if (status === 'active') {
      actions.push(`
        <button type="button" class="btn btn-sm btn-ghost"
          data-campaign-action="pause"
          data-campaign-id="${esc(campaign.id)}">
          Pause
        </button>
      `);
    }

    if (['active', 'paused'].includes(status)) {
      actions.push(`
        <button type="button" class="btn btn-sm btn-ghost"
          data-campaign-action="complete"
          data-campaign-id="${esc(campaign.id)}">
          Complete
        </button>
      `);
    }

    actions.push(`
      <button type="button" class="btn btn-sm btn-danger"
        data-campaign-action="delete"
        data-campaign-id="${esc(campaign.id)}"
        data-campaign-title="${esc(campaign.title)}">
        Delete campaign
      </button>
    `);

    return actions.join('');
  }

  function campaignCard(campaign, pool, funding) {
    const funded = Number(pool?.funded_kobo || 0);
    const remaining = Number(pool?.remaining_kobo || 0);
    const committed = Number(pool?.committed_kobo || 0);
    const paid = Number(pool?.spent_kobo || 0);
    const target = Number(campaign.target_pool_kobo || 0);

    const used = Math.max(0, funded - remaining);
    const progress = funded > 0
      ? Math.min(100, Math.max(0, (used / funded) * 100))
      : 0;

    const targetProgress = target > 0
      ? Math.min(100, Math.max(0, (funded / target) * 100))
      : null;

    const image = campaign.cover_image_path
      ? `<img
          src="${esc(EC.auth.getClient ? '' : '')}"
          data-campaign-cover="${esc(campaign.id)}"
          alt="${esc(campaign.title)} cover"
          style="width:100%;max-height:190px;object-fit:cover;border-radius:12px"
        >`
      : '';

    return `
      <article class="card campaign-card" data-campaign-card="${esc(campaign.id)}">
        ${image}

        <div class="row between">
          <div>
            <h2 style="margin-bottom:5px">${esc(campaign.title)}</h2>
            <p class="small muted" style="margin:0">
              Sponsor: ${esc(campaign.sponsor_name)}
            </p>
          </div>
          ${badge(campaign.status)}
        </div>

        <p>${esc(campaign.description)}</p>

        <div class="stats">
          <div class="card stat">
            <span class="label">Verified funding</span>
            <span class="value">${money(funded)}</span>
            <span class="unit">NGN</span>
          </div>

          <div class="card stat">
            <span class="label">Available balance</span>
            <span class="value">${money(remaining)}</span>
            <span class="unit">NGN</span>
          </div>

          <div class="card stat">
            <span class="label">Reserved</span>
            <span class="value">${money(committed)}</span>
            <span class="unit">NGN</span>
          </div>

          <div class="card stat">
            <span class="label">Paid out</span>
            <span class="value">${money(paid)}</span>
            <span class="unit">NGN</span>
          </div>
        </div>

        <div style="margin:14px 0">
          <div class="row between">
            <strong class="small">Campaign pool usage</strong>
            <span class="small muted">${progress.toFixed(1)}%</span>
          </div>
          <div style="height:10px;background:var(--line,#e5e7eb);border-radius:20px;overflow:hidden">
            <div style="height:100%;width:${progress}%;background:var(--primary,#2563eb);border-radius:20px"></div>
          </div>
          <p class="small muted">
            ${money(used)} allocated or paid from ${money(funded)} verified funding.
          </p>
        </div>

        ${target > 0
          ? `
            <p class="small muted">
              Funding target: ${money(target)} · ${targetProgress.toFixed(1)}% reached.
            </p>
          `
          : ''
        }

        <div class="small muted">
          <p>Starts: ${campaign.starts_at ? date(campaign.starts_at) : 'Not set'}</p>
          <p>Ends: ${campaign.ends_at ? date(campaign.ends_at) : 'No deadline set'}</p>
          <p>Cover: ${campaign.cover_image_path ? 'Uploaded' : 'No cover image'}</p>
        </div>

        <div class="row" style="flex-wrap:wrap;margin:14px 0">
          ${campaignActions(campaign)}
        </div>

        <details style="margin-top:14px">
          <summary><strong>Record sponsor funding</strong></summary>
          <form data-funding-form="${esc(campaign.id)}" novalidate style="margin-top:12px">
            <div class="form-error" role="alert" hidden></div>

            <label class="field">
              <span>Amount received (NGN)</span>
              <input name="amount" type="number" min="0.01" step="0.01" required placeholder="e.g. 50000">
            </label>

            <label class="field">
              <span>Payment method</span>
              <select name="payment_method" required>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label class="field">
              <span>Payment reference</span>
              <input name="payment_reference" maxlength="200" placeholder="Bank transfer reference">
            </label>

            <button class="btn btn-sm" type="submit">Record funding for verification</button>
          </form>
        </details>

        <details style="margin-top:12px">
          <summary><strong>Upload campaign cover image</strong></summary>
          <form data-cover-form="${esc(campaign.id)}" style="margin-top:12px">
            <div class="form-error" role="alert" hidden></div>
            <label class="field">
              <span>Cover image (JPG, PNG or WebP; maximum 5 MB)</span>
              <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" required>
            </label>
            <button class="btn btn-sm" type="submit">Upload cover</button>
          </form>
        </details>

        <details style="margin-top:12px">
          <summary><strong>Funding records (${funding.filter((f) => f.campaign_id === campaign.id).length})</strong></summary>
          <div style="margin-top:12px">
            ${campaignFundingSection(campaign, funding)}
          </div>
        </details>
      </article>
    `;
  }

  function campaignEditForm(campaign) {
    return `
      <section class="card" id="campaign-edit-panel">
        <div class="row between">
          <h2>Edit campaign</h2>
          <button type="button" class="btn btn-sm btn-ghost" data-campaign-action="close-edit">Close</button>
        </div>

        <form id="campaign-edit-form" data-campaign-id="${esc(campaign.id)}" novalidate>
          <div class="form-error" role="alert" hidden></div>

          <div class="form-grid">
            <label class="field full">
              <span>Campaign title</span>
              <input name="title" maxlength="120" required value="${esc(campaign.title)}">
            </label>

            <label class="field full">
              <span>Sponsor name</span>
              <input name="sponsor_name" maxlength="120" required value="${esc(campaign.sponsor_name)}">
            </label>

            <label class="field full">
              <span>Description</span>
              <textarea name="description" minlength="10" maxlength="5000" required>${esc(campaign.description)}</textarea>
            </label>

            <label class="field">
              <span>Target prize pool (NGN)</span>
              <input name="target_pool" type="number" min="0.01" step="0.01"
                value="${campaign.target_pool_kobo ? Number(campaign.target_pool_kobo) / 100 : ''}">
            </label>

            <label class="field">
              <span>Start date</span>
              <input name="starts_at" type="datetime-local" value="${localDateValue(campaign.starts_at)}">
            </label>

            <label class="field">
              <span>End date</span>
              <input name="ends_at" type="datetime-local" value="${localDateValue(campaign.ends_at)}">
            </label>
          </div>

          <button class="btn" type="submit">Save campaign changes</button>
        </form>
      </section>
    `;
  }

  function campaignsSection(campaigns, pools, funding, editingId) {
    const poolMap = new Map(pools.map((p) => [p.campaign_id, p]));
    const ordered = [...campaigns].sort((a, b) =>
      new Date(b.created_at) - new Date(a.created_at)
    );

    const pendingFunding = funding.filter((f) => f.status === 'pending').length;
    const verifiedFunding = funding
      .filter((f) => f.status === 'verified')
      .reduce((sum, f) => sum + Number(f.amount_kobo || 0), 0);
    const paidOut = pools.reduce((sum, p) => sum + Number(p.spent_kobo || 0), 0);

    const editing = editingId
      ? campaigns.find((c) => c.id === editingId)
      : null;

    return `
      <dl class="funding-strip" data-funding-summary>
        <div>
          <dt>Total campaigns</dt>
          <dd>${num(campaigns.length)}</dd>
          <span>${num(campaigns.filter((c) => c.status === 'active').length)} active</span>
        </div>
        <div>
          <dt>Pending funding</dt>
          <dd>${num(pendingFunding)}</dd>
          <span>record${pendingFunding === 1 ? '' : 's'} awaiting verification</span>
        </div>
        <div>
          <dt>Verified funding</dt>
          <dd>${money(verifiedFunding)}</dd>
          <span>recorded from sponsors</span>
        </div>
        <div>
          <dt>Paid out</dt>
          <dd>${money(paidOut)}</dd>
          <span>across all campaign pools</span>
        </div>
      </dl>

      ${campaignCreateSection()}

      ${editing ? campaignEditForm(editing) : ''}

      <section>
        <h2>All campaigns (${campaigns.length})</h2>

        ${ordered.length
          ? ordered.map((campaign) =>
              campaignCard(campaign, poolMap.get(campaign.id), funding)
            ).join('')
          : empty(
              'No campaigns created yet',
              'Create your first campaign using the form above.',
              '',
              '📢'
            )
        }
      </section>
    `;
  }

  function transactionsSection(transactions) {
    const H = [
      ['Date'],
      ['Student'],
      ['Description'],
      ['Type'],
      ['Status'],
      ['Amount', 'num']
    ];

    const rows = (transactions || []).filter((t) =>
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
              esc(t.type),
              badge(t.status),
              `<span class="${t.status === 'rejected' ? 'struck' : ''}">${money(t.rewardKobo)}</span>`
            ])))
          : empty('No transactions', 'Nothing matches this filter.', '', '🧾')
        }
      </section>
    `;
  }

  function referralsSection(referrals) {
    const H = [
      ['Invited by'],
      ['Friend'],
      ['Joined'],
      ['Status'],
      ['Reward', 'num']
    ];

    return `
      <section class="card">
        <h2>Referral activity (${referrals.length})</h2>

        ${referrals.length
          ? table(H, referrals.map((r) => row(H, [
              esc(r.referrerName),
              esc(r.inviteeName),
              date(r.created_at),
              badge(r.status === 'verified' ? 'verified' : 'joined'),
              r.status === 'verified' ? money(r.reward_kobo) : '–'
            ])))
          : empty(
              'No referrals yet',
              'They appear here when a student applies a referral code.',
              '',
              '🤝'
            )
        }

        <p class="small muted" style="margin:14px 0 0">
          A referral is verified automatically when the invited student gets an approved task submission.
        </p>
      </section>
    `;
  }

  function withdrawalsSection(withdrawals) {
    const list = withdrawals || [];
    const filtered = list.filter((w) => wdFilter === 'all' || w.status === wdFilter);

    const pendingKobo = list
      .filter((w) => w.status === 'pending')
      .reduce((sum, w) => sum + Number(w.amount_kobo || 0), 0);

    const paidKobo = list
      .filter((w) => w.status === 'paid')
      .reduce((sum, w) => sum + Number(w.amount_kobo || 0), 0);

    const H = [
      ['Date'],
      ['Student'],
      ['Bank & Account'],
      ['Amount', 'num'],
      ['Status'],
      ['Reference / Notes'],
      ['Action']
    ];

    return `
      <section class="stats">
        ${stat('Total requests', list.length, 'REQUESTS')}
        <div class="card stat">
          <span class="label">Pending payouts</span>
          <span class="value" style="font-size:1.3rem">${money(pendingKobo)}</span>
          <span class="unit">NGN</span>
        </div>
        <div class="card stat">
          <span class="label">Total paid out</span>
          <span class="value" style="font-size:1.3rem">${money(paidKobo)}</span>
          <span class="unit">NGN</span>
        </div>
      </section>

      <section class="card">
        <div class="row between">
          <h2>Withdrawals (${filtered.length})</h2>

          <div class="filters" role="group" aria-label="Filter withdrawals">
            ${['all', 'pending', 'paid', 'rejected'].map((f) => `
              <button type="button" class="chip" data-wd="${f}" aria-pressed="${f === wdFilter}">
                ${f[0].toUpperCase() + f.slice(1)}
              </button>
            `).join('')}
          </div>
        </div>

        ${filtered.length
          ? table(H, filtered.map((w) => row(H, [
              date(w.created_at),
              esc(w.studentName),
              `<div>
                <strong>${esc(w.bank_name)}</strong>
                <div class="small muted">${esc(w.account_number)} · ${esc(w.account_name)}</div>
              </div>`,
              `<span class="${w.status === 'rejected' ? 'struck' : ''}">${money(w.amount_kobo)}</span>`,
              badge(w.status),
              w.payment_reference
                ? `<code>${esc(w.payment_reference)}</code>${w.admin_notes ? `<div class="small muted">${esc(w.admin_notes)}</div>` : ''}`
                : w.admin_notes
                  ? `<span class="small muted">${esc(w.admin_notes)}</span>`
                  : '—',
              w.status === 'pending'
                ? `<div class="row">
                    <button type="button" class="btn btn-sm" data-wd-action="paid" data-wd-id="${esc(w.id)}">Mark paid</button>
                    <button type="button" class="btn btn-sm btn-danger" data-wd-action="reject" data-wd-id="${esc(w.id)}">Reject</button>
                  </div>`
                : date(w.reviewed_at || w.created_at)
            ])))
          : empty('No withdrawal requests', 'Student NGN withdrawal requests will appear here.', '', '💸')
        }
      </section>
    `;
  }

  async function getClient() {
    return await EC.auth.getClient();
  }

  function readResult(result) {
    if (!result || result.status !== 'fulfilled') {
      return { ok: false, data: [], count: null };
    }
    const value = result.value || {};
    if (value.error) return { ok: false, data: [], count: null };
    return { ok: true, data: value.data || [], count: value.count ?? null };
  }

  async function loadOverview(client) {
    const [profilesR, rolesR, pendingR, tasksR, campaignsR, fundingR, poolsR, auditsR] = await Promise.allSettled([
      client.from('profiles').select('id,full_name,status,email_verified_at,created_at'),

      client.from('user_roles').select('user_id,role'),

      client
        .from('task_submissions')
        .select('id,user_id,task_id,status,reward_kobo,created_at', { count: 'exact' })
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(5),

      client
        .from('campaign_tasks')
        .select('id,title,status,campaign_id'),

      client
        .from('campaigns')
        .select('id,title,status,target_pool_kobo,created_at'),

      client
        .from('campaign_funding')
        .select('id,campaign_id,amount_kobo,status'),

      client
        .from('campaign_pool_summary')
        .select('campaign_id,funded_kobo,remaining_kobo,committed_kobo,spent_kobo'),

      client
        .from('audit_logs')
        .select('id,actor_id,action,target_type,target_id,created_at')
        .order('created_at', { ascending: false })
        .limit(6)
    ]);

    const profiles = readResult(profilesR);
    const roles = readResult(rolesR);
    const pending = readResult(pendingR);
    const tasks = readResult(tasksR);
    const campaigns = readResult(campaignsR);
    const funding = readResult(fundingR);
    const pools = readResult(poolsR);
    const audits = readResult(auditsR);

    const adminIds = new Set(
      roles.data.filter((r) => r.role === 'admin').map((r) => r.user_id)
    );

    const admins = profiles.data.filter((p) => adminIds.has(p.id)).length;
    const students = Math.max(0, profiles.data.length - admins);

    const profileNames = new Map(
      profiles.data.map((p) => [p.id, p.full_name || 'Student'])
    );

    const taskMap = new Map(tasks.data.map((t) => [t.id, t]));
    const campaignMap = new Map(campaigns.data.map((c) => [c.id, c]));
    const poolMap = new Map(pools.data.map((p) => [p.campaign_id, p]));

    const pendingRows = pending.data.map((s) => {
      const task = taskMap.get(s.task_id);
      return {
        ...s,
        student: profileNames.get(s.user_id) || 'Student',
        taskTitle: task ? task.title : 'Campaign task',
        reward_kobo: Number(s.reward_kobo ?? task?.reward_kobo ?? 0)
      };
    });

    const fundRows = campaigns.data
      .map((campaign) => {
        const pool = poolMap.get(campaign.id);
        const funded = Number(pool?.funded_kobo || 0);
        const target = Number(campaign.target_pool_kobo || 0);
        return {
          title: campaign.title,
          funded,
          target,
          spent: Number(pool?.spent_kobo || 0),
          progress: target > 0 ? pct(funded, target) : 0
        };
      })
      .filter((fund) => fund.funded > 0 || fund.target > 0)
      .sort((a, b) => b.funded - a.funded)
      .slice(0, 4);

    const activity = audits.data.map((log) => ({
      ...log,
      actor: log.actor_id ? (profileNames.get(log.actor_id) || log.actor_id) : 'System',
      action: String(log.action || 'Event').replace(/[._]/g, ' ')
    }));

    const verifiedFunding = funding.data
      .filter((f) => f.status === 'verified')
      .reduce((sum, f) => sum + Number(f.amount_kobo || 0), 0);

    const unavailable = [];
    if (!profiles.ok || !roles.ok) unavailable.push('accounts');
    if (!pending.ok) unavailable.push('submissions');
    if (!tasks.ok) unavailable.push('tasks');
    if (!campaigns.ok) unavailable.push('campaigns');
    if (!funding.ok || !pools.ok) unavailable.push('campaign funding');
    if (!audits.ok) unavailable.push('audit log');

    return {
      ok: {
        accounts: profiles.ok && roles.ok,
        review: pending.ok,
        tasks: tasks.ok,
        campaigns: campaigns.ok,
        funding: funding.ok && pools.ok,
        audit: audits.ok
      },
      totalAccounts: profiles.data.length,
      students,
      adminAccounts: admins,
      activeAccounts: profiles.data.filter((p) => p.status === 'active').length,
      suspendedAccounts: profiles.data.filter((p) => p.status === 'suspended').length,
      unverifiedAccounts: profiles.data.filter((p) => !p.email_verified_at).length,
      pendingReviews: pending.count ?? pending.data.length,
      activeCampaigns: campaigns.data.filter((c) => c.status === 'active').length,
      totalCampaigns: campaigns.data.length,
      activeTasks: tasks.data.filter((t) => t.status === 'active').length,
      totalTasks: tasks.data.length,
      verifiedFunding,
      fundingRecords: funding.data.filter((f) => f.status === 'verified').length,
      queue: pendingRows,
      funds: fundRows,
      activity,
      unavailable
    };
  }

  async function loadCampaigns(client) {
    const [campaignsResult, poolsResult, fundingResult] = await Promise.all([
      client
        .from('campaigns')
        .select('id,title,description,sponsor_name,cover_image_path,target_pool_kobo,currency,status,starts_at,ends_at,created_at,updated_at')
        .order('created_at', { ascending: false }),

      client
        .from('campaign_pool_summary')
        .select('campaign_id,funded_kobo,reserved_total_kobo,released_total_kobo,paid_total_kobo,remaining_kobo,committed_kobo,spent_kobo'),

      client
        .from('campaign_funding')
        .select('id,campaign_id,amount_kobo,payment_method,payment_reference,status,recorded_by,verified_by,verified_at,rejection_reason,created_at')
        .order('created_at', { ascending: false })
    ]);

    if (campaignsResult.error) throw new Error(campaignsResult.error.message);
    if (poolsResult.error) throw new Error(poolsResult.error.message);
    if (fundingResult.error) throw new Error(fundingResult.error.message);

    return {
      campaigns: campaignsResult.data || [],
      pools: poolsResult.data || [],
      funding: fundingResult.data || []
    };
  }

  async function loadTasksAndCampaigns(client) {
    const [campaignsResult, tasksResult] = await Promise.all([
      client
        .from('campaigns')
        .select('id,title,description,sponsor_name,cover_image_path,target_pool_kobo,currency,status,starts_at,ends_at,created_at,updated_at')
        .order('created_at', { ascending: false }),

      client
        .from('campaign_tasks')
        .select('id,campaign_id,title,description,instructions,reward_kobo,max_completions,proof_types,proof_instructions,requirements,status,created_at,updated_at')
        .order('created_at', { ascending: false })
    ]);

    if (campaignsResult.error) throw new Error(campaignsResult.error.message);
    if (tasksResult.error) throw new Error(tasksResult.error.message);

    return {
      campaigns: campaignsResult.data || [],
      tasks: tasksResult.data || []
    };
  }

  async function loadSubmissions(client) {
    const [submissionsResult, tasksResult, profilesResult] = await Promise.all([
      client
        .from('task_submissions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),

      client
        .from('campaign_tasks')
        .select('id,title,reward_kobo,campaign_id'),

      client
        .from('profiles')
        .select('id,full_name')
    ]);

    if (submissionsResult.error) throw new Error(submissionsResult.error.message);
    if (tasksResult.error) throw new Error(tasksResult.error.message);
    if (profilesResult.error) throw new Error(profilesResult.error.message);

    const subs = submissionsResult.data || [];
    const signedUrls = new Map();

    for (const s of subs) {
      const path = s.proof_image_path || s.image_path;
      if (path && !signedUrls.has(path)) {
        const { data } = await client.storage
          .from('task-proofs')
          .createSignedUrl(path, 3600);
        if (data?.signedUrl) {
          signedUrls.set(path, data.signedUrl);
        }
      }
    }

    return {
      submissions: subs,
      tasks: tasksResult.data || [],
      profiles: profilesResult.data || [],
      signedUrls
    };
  }

  async function loadReferrals(client) {
    const [refsResult, profilesResult] = await Promise.all([
      client
        .from('referrals')
        .select('id, referrer_id, invitee_id, status, reward_kobo, created_at, verified_at')
        .order('created_at', { ascending: false }),

      client
        .from('profiles')
        .select('id, full_name')
    ]);

    if (refsResult.error) throw new Error(refsResult.error.message);
    if (profilesResult.error) throw new Error(profilesResult.error.message);

    const names = new Map(
      (profilesResult.data || []).map((p) => [p.id, p.full_name || 'Student'])
    );

    return (refsResult.data || []).map((r) => ({
      ...r,
      referrerName: names.get(r.referrer_id) || r.referrer_id,
      inviteeName: names.get(r.invitee_id) || r.invitee_id
    }));
  }

  async function loadTransactions(client) {
    const [subsResult, tasksResult, profilesResult] = await Promise.all([
      client
        .from('task_submissions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),

      client
        .from('campaign_tasks')
        .select('id,title,reward_kobo'),

      client
        .from('profiles')
        .select('id,full_name')
    ]);

    if (subsResult.error) throw new Error(subsResult.error.message);
    if (tasksResult.error) throw new Error(tasksResult.error.message);
    if (profilesResult.error) throw new Error(profilesResult.error.message);

    const taskMap = new Map((tasksResult.data || []).map((t) => [t.id, t]));
    const profileMap = new Map((profilesResult.data || []).map((p) => [p.id, p.full_name || 'Student']));

    return (subsResult.data || []).map((s) => {
      const task = taskMap.get(s.task_id);
      return {
        id: s.id,
        date: s.reviewed_at || s.created_at,
        user: profileMap.get(s.user_id) || s.user_id || 'Student',
        title: task ? task.title : 'Campaign task',
        type: 'Task reward',
        status: s.status || 'pending',
        rewardKobo: Number(s.reward_kobo ?? task?.reward_kobo ?? 0)
      };
    });
  }

  async function loadWithdrawals(client) {
    const [wdResult, profilesResult] = await Promise.all([
      client
        .from('withdrawals')
        .select('id, user_id, amount_kobo, bank_name, account_number, account_name, status, payment_reference, admin_notes, reviewed_at, created_at')
        .order('created_at', { ascending: false })
        .limit(200),

      client
        .from('profiles')
        .select('id, full_name')
    ]);

    if (wdResult.error) throw new Error(wdResult.error.message);
    if (profilesResult.error) throw new Error(profilesResult.error.message);

    const names = new Map(
      (profilesResult.data || []).map((p) => [p.id, p.full_name || 'Student'])
    );

    return (wdResult.data || []).map((w) => ({
      ...w,
      studentName: names.get(w.user_id) || w.user_id
    }));
  }

  async function reviewWithdrawal(client, withdrawalId, approve) {
    let paymentReference = null;
    let adminNotes = null;

    if (approve) {
      paymentReference = window.prompt('Enter the transfer / payment reference for this payout:');
      if (paymentReference === null) return false;
      paymentReference = paymentReference.trim();
      if (paymentReference.length < 3) {
        throw new Error('Enter a valid payment reference (at least 3 characters).');
      }
      adminNotes = (window.prompt('Optional admin note (leave blank if none):') || '').trim() || null;
    } else {
      adminNotes = window.prompt('Enter the reason for rejecting this withdrawal:');
      if (adminNotes === null) return false;
      adminNotes = adminNotes.trim();
      if (adminNotes.length < 3) {
        throw new Error('Enter a rejection reason (at least 3 characters).');
      }
    }

    const { error } = await client.rpc('admin_review_withdrawal', {
      p_withdrawal_id: withdrawalId,
      p_approve: approve,
      p_payment_reference: paymentReference,
      p_admin_notes: adminNotes
    });

    if (error) throw new Error(error.message);
    return true;
  }

  async function reviewSubmission(client, submissionId, approve, notes) {
    const trimmedNotes = (notes || '').trim();

    if (!approve && trimmedNotes.length < 3) {
      throw new Error('Enter a clear rejection note (at least 3 characters).');
    }

    const { error } = await client.rpc('admin_review_task_submission', {
      p_submission_id: submissionId,
      p_approve: approve,
      p_review_notes: trimmedNotes || null
    });

    if (error) throw new Error(error.message);
  }

  async function setTaskStatus(client, taskId, newStatus) {
    const allowed = ['active', 'paused', 'closed'];
    if (!allowed.includes(newStatus)) {
      throw new Error('Invalid task status.');
    }

    if (newStatus === 'closed') {
      const confirmed = window.confirm(
        'Close this task? Students will no longer be able to submit it.'
      );
      if (!confirmed) return false;
    }

    const { error } = await client.rpc('admin_set_campaign_task_status', {
      p_task_id: taskId,
      p_new_status: newStatus
    });

    if (error) throw new Error(error.message);

    return true;
  }

  async function deleteTask(client, taskId, taskTitle) {
    const confirmed = window.confirm(
      `Delete task "${taskTitle}"? This cannot be undone.`
    );
    if (!confirmed) return false;

    const { count, error: countError } = await client
      .from('task_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('task_id', taskId);

    if (countError) throw new Error(countError.message);

    if ((count || 0) > 0) {
      throw new Error(
        `Cannot delete "${taskTitle}" because ${count} submission(s) already exist. Pause or close it instead.`
      );
    }

    const { error } = await client
      .from('campaign_tasks')
      .delete()
      .eq('id', taskId);

    if (error) throw new Error(error.message);

    return true;
  }

  async function deleteCampaign(client, campaignId, campaignTitle) {
    const confirmed = window.confirm(
      `Delete campaign "${campaignTitle}"? This cannot be undone.`
    );
    if (!confirmed) return false;

    const { error } = await client
      .from('campaigns')
      .delete()
      .eq('id', campaignId);

    if (error) throw new Error(error.message);

    return true;
  }

  async function runCampaignAction(client, action, campaignId) {
    const statusMap = {
      activate: 'active',
      pause: 'paused',
      complete: 'completed'
    };

    if (!statusMap[action]) {
      throw new Error('Unknown campaign action.');
    }

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this campaign?`
    );

    if (!confirmed) return false;

    const { error } = await client.rpc('admin_set_campaign_status', {
      p_campaign_id: campaignId,
      p_new_status: statusMap[action]
    });

    if (error) throw new Error(error.message);

    return true;
  }

  async function reviewFunding(client, fundingId, approve) {
    let reason = null;

    if (!approve) {
      reason = window.prompt('Enter the reason for rejecting this funding record:');

      if (reason === null) return false;

      reason = reason.trim();

      if (reason.length < 3) {
        throw new Error('Please provide a rejection reason of at least 3 characters.');
      }
    }

    const { error } = await client.rpc('admin_review_campaign_funding', {
      p_funding_id: fundingId,
      p_approve: approve,
      p_rejection_reason: reason
    });

    if (error) throw new Error(error.message);

    return true;
  }

  async function createCampaign(client, form) {
    const f = form.elements;

    const title = f.title.value.trim();
    const sponsor = f.sponsor_name.value.trim();
    const description = f.description.value.trim();

    let target = null;

    if (f.target_pool.value.trim()) {
      target = toKobo(f.target_pool.value);
    }

    const startsAt = dateValue(f.starts_at.value);
    const endsAt = dateValue(f.ends_at.value);

    if (!title || !sponsor || !description) {
      throw new Error('Complete the title, sponsor name and description.');
    }

    if (title.length < 3 || title.length > 120) {
      throw new Error('Campaign title must be between 3 and 120 characters.');
    }

    if (sponsor.length < 2 || sponsor.length > 120) {
      throw new Error('Sponsor name must be between 2 and 120 characters.');
    }

    if (description.length < 10 || description.length > 5000) {
      throw new Error('Description must be between 10 and 5000 characters.');
    }

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      throw new Error('Campaign end date must be after the start date.');
    }

    const { error } = await client.rpc('admin_create_campaign', {
      p_title: title,
      p_description: description,
      p_sponsor_name: sponsor,
      p_target_pool_kobo: target,
      p_starts_at: startsAt,
      p_ends_at: endsAt
    });

    if (error) throw new Error(error.message);
  }

  async function updateCampaign(client, form) {
    const f = form.elements;
    const campaignId = form.dataset.campaignId;

    const title = f.title.value.trim();
    const sponsor = f.sponsor_name.value.trim();
    const description = f.description.value.trim();

    let target = null;

    if (f.target_pool.value.trim()) {
      target = toKobo(f.target_pool.value);
    }

    const startsAt = dateValue(f.starts_at.value);
    const endsAt = dateValue(f.ends_at.value);

    if (!title || !sponsor || !description) {
      throw new Error('Complete the title, sponsor name and description.');
    }

    if (title.length < 3 || title.length > 120) {
      throw new Error('Campaign title must be between 3 and 120 characters.');
    }

    if (sponsor.length < 2 || sponsor.length > 120) {
      throw new Error('Sponsor name must be between 2 and 120 characters.');
    }

    if (description.length < 10 || description.length > 5000) {
      throw new Error('Description must be between 10 and 5000 characters.');
    }

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      throw new Error('Campaign end date must be after the start date.');
    }

    const { error } = await client.rpc('admin_update_campaign', {
      p_campaign_id: campaignId,
      p_title: title,
      p_description: description,
      p_sponsor_name: sponsor,
      p_target_pool_kobo: target,
      p_starts_at: startsAt,
      p_ends_at: endsAt
    });

    if (error) throw new Error(error.message);
  }

  async function recordFunding(client, campaignId, form) {
    const f = form.elements;
    const amount = toKobo(f.amount.value);
    const method = f.payment_method.value;
    const reference = f.payment_reference.value.trim() || null;

    const { error } = await client.rpc('admin_record_campaign_funding', {
      p_campaign_id: campaignId,
      p_amount_kobo: amount,
      p_payment_method: method,
      p_payment_reference: reference
    });

    if (error) throw new Error(error.message);
  }

  async function uploadCampaignCover(client, campaignId, form) {
    const file = form.elements.cover.files[0];

    if (!file) throw new Error('Choose a cover image first.');

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowed.includes(file.type)) {
      throw new Error('Only JPG, PNG and WebP images are accepted.');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error('The image must not exceed 5 MB.');
    }

    const extensionMap = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp'
    };

    const extension = extensionMap[file.type];
    const unique = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now() + '-' + Math.random().toString(36).slice(2);

    const path = `${campaignId}/${unique}.${extension}`;

    const { error: uploadError } = await client.storage
      .from('campaign-covers')
      .upload(path, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw new Error(uploadError.message);

    const { error: coverError } = await client.rpc('admin_set_campaign_cover', {
      p_campaign_id: campaignId,
      p_cover_image_path: path
    });

    if (coverError) {
      throw new Error(
        'Image uploaded, but the campaign cover could not be saved: ' +
        coverError.message
      );
    }
  }

  async function draw() {
    const section = SECTIONS[location.hash] || 'overview';

    if (section === 'review') tab = reviewTab();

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

        const client = await getClient();
        const dashboard = await loadOverview(client);

        if (version !== draw.version) return;

        body = overview(dashboard);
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

        const client = await getClient();

        const [profilesResult, rolesResult] = await Promise.all([
          client.from('profiles')
            .select('id, full_name, status, email_verified_at, created_at')
            .order('created_at', { ascending: false }),

          client.from('user_roles')
            .select('user_id, role')
        ]);

        if (version !== draw.version) return;

        if (profilesResult.error) throw new Error(profilesResult.error.message);
        if (rolesResult.error) throw new Error(rolesResult.error.message);

        const rolesByUser = {};

        (rolesResult.data || []).forEach((item) => {
          if (item.role === 'admin') {
            rolesByUser[item.user_id] = 'admin';
          } else if (!rolesByUser[item.user_id]) {
            rolesByUser[item.user_id] = 'student';
          }
        });

        const users = (profilesResult.data || []).map((user) => ({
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

        const client = await getClient();

        const [logsResult, profilesResult] = await Promise.all([
          client.from('audit_logs')
            .select('id, actor_id, action, target_type, target_id, metadata, created_at')
            .order('created_at', { ascending: false })
            .limit(200),

          client.from('profiles')
            .select('id, full_name')
        ]);

        if (version !== draw.version) return;

        if (logsResult.error) throw new Error(logsResult.error.message);
        if (profilesResult.error) throw new Error(profilesResult.error.message);

        body = auditSection(
          logsResult.data || [],
          profilesResult.data || []
        );

        live = true;

      } else if (section === 'campaigns') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Campaign management</h1>
              <p class="muted">Loading campaigns and sponsor funding from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading campaign records...</section>
        `;

        const client = await getClient();
        const result = await loadCampaigns(client);

        if (version !== draw.version) return;

        body = campaignsSection(
          result.campaigns,
          result.pools,
          result.funding,
          draw.editingId || null
        );

        live = true;

      } else if (section === 'tasks') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Sponsored tasks</h1>
              <p class="muted">Loading campaigns and tasks from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading tasks...</section>
        `;

        const client = await getClient();
        const taskData = await loadTasksAndCampaigns(client);

        if (version !== draw.version) return;

        body = tasksSection(taskData);
        live = true;

      } else if (section === 'review') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Review submissions</h1>
              <p class="muted">Loading task submissions from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading submissions...</section>
        `;

        const client = await getClient();
        const submissionData = await loadSubmissions(client);

        if (version !== draw.version) return;

        body = reviewSection(submissionData);
        live = true;

      } else if (section === 'referrals') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Referral activity</h1>
              <p class="muted">Loading referral records from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading referrals...</section>
        `;

        const client = await getClient();
        const referralRows = await loadReferrals(client);

        if (version !== draw.version) return;

        body = referralsSection(referralRows);
        live = true;

      } else if (section === 'transactions') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Transactions</h1>
              <p class="muted">Loading reward transactions from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading transactions...</section>
        `;

        const client = await getClient();
        const txRows = await loadTransactions(client);

        if (version !== draw.version) return;

        body = transactionsSection(txRows);
        live = true;

      } else if (section === 'withdrawals') {
        view.innerHTML = `
          <div class="page-head">
            <div>
              <h1>Withdrawals</h1>
              <p class="muted">Loading withdrawal requests from Supabase...</p>
            </div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card">Loading withdrawals...</section>
        `;

        const client = await getClient();
        const wdRows = await loadWithdrawals(client);

        if (version !== draw.version) return;

        body = withdrawalsSection(wdRows);
        live = true;

      } else {
        const d = EC.store.adminData();
        body = empty('Unknown section', 'Select a section from the sidebar.', '', '❓');
        void d;
      }

    } catch (err) {
      if (version !== draw.version) return;

      const label = {
        users: 'users',
        audit: 'audit logs',
        campaigns: 'campaigns',
        tasks: 'tasks',
        review: 'submissions',
        referrals: 'referrals',
        transactions: 'transactions',
        withdrawals: 'withdrawals',
        overview: 'account statistics'
      }[section] || section;

      body = `
        <section class="card">
          <h2>Could not load ${esc(label)}</h2>
          <p class="small muted">${esc(err.message)}</p>
          <button class="btn" type="button" id="retry-overview">
            Try again
          </button>
        </section>
      `;

      if (!['overview', 'users', 'audit', 'campaigns', 'tasks', 'review', 'referrals', 'transactions', 'withdrawals'].includes(section)) {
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

    const auditSearchInput = $('#audit-search', view);
    const auditActionSelect = $('#audit-action', view);

    function filterAuditLogs() {
      const search = (auditSearchInput?.value || '').toLowerCase();
      const action = auditActionSelect?.value || 'all';

      view.querySelectorAll('[data-audit-row]').forEach((item) => {
        const matchesSearch = item.dataset.search.includes(search);
        const matchesAction = action === 'all' || item.dataset.action === action;

        item.hidden = !(matchesSearch && matchesAction);
      });
    }

    auditSearchInput?.addEventListener('input', filterAuditLogs);
    auditActionSelect?.addEventListener('change', filterAuditLogs);

    const navHash = section === 'review' ? '#review-' + tab : (location.hash || '');
    if (EC.ui.syncAdminNav) EC.ui.syncAdminNav('admin.html' + navHash);

    const deepLink = location.hash;
    const scrollSelector =
      deepLink === '#tasks-create' || deepLink === '#create'
        ? '#create'
        : deepLink === '#campaigns-create'
          ? '#campaign-create-form'
          : deepLink === '#funding'
            ? '[data-funding-summary]'
            : '';

    if (scrollSelector) {
      const target = $(scrollSelector, view);
      if (target) {
        const reduce = window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setTimeout(() => target.scrollIntoView({
          behavior: reduce ? 'auto' : 'smooth',
          block: 'start'
        }), 0);
      }
    }

    // LIVE TASK CREATION
    const taskForm = $('#create-form', view);

    if (taskForm) {
      taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const button = taskForm.querySelector('[type="submit"]');
        if (button) button.disabled = true;

        const f = taskForm.elements;

        try {
          const title = f.taskTitle.value.trim();
          const campaignId = f.campaignId.value;
          const description = f.description.value.trim();
          const instructions = f.instructions.value.trim();
          const proofInstructions = f.proofInstructions.value.trim();
          const maxCompletions = Number.parseInt(f.maxCompletions.value, 10);
          const proofTypes = Array.from(f.proofTypes.selectedOptions).map((o) => o.value);

          if (!title) throw new Error('Enter a task title.');
          if (!campaignId) throw new Error('Select a campaign.');
          if (!description) throw new Error('Enter a task description.');
          if (!instructions) throw new Error('Enter task instructions.');
          if (!Number.isInteger(maxCompletions) || maxCompletions < 1) {
            throw new Error('Enter a valid maximum completions number (at least 1).');
          }
          if (!proofTypes.length) {
            throw new Error('Select at least one accepted proof type.');
          }
          if (!proofInstructions) throw new Error('Enter proof instructions.');

          const promoCode = (f.promoCode?.value || '').trim();
          const badgeUrl = (f.badgeUrl?.value || '').trim();
          const extraNotes = (f.extraNotes?.value || '').trim();
          const customFields = (f.customFields?.value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

          const requirements = {};
          if (promoCode) requirements.promo_code = promoCode;
          if (badgeUrl) requirements.badge_url = badgeUrl;
          if (extraNotes) requirements.extra_notes = extraNotes;
          if (customFields.length) requirements.custom_fields = customFields;

          const rewardKobo = toKobo(f.reward.value);
          const client = await getClient();

          const { error } = await client.rpc('admin_create_campaign_task', {
            p_campaign_id: campaignId,
            p_title: title,
            p_description: description,
            p_instructions: instructions,
            p_reward_kobo: rewardKobo,
            p_max_completions: maxCompletions,
            p_proof_types: proofTypes,
            p_proof_instructions: proofInstructions,
            p_requirements: requirements
          });

          if (error) throw new Error(error.message);

          await draw();
          toast('Task created in Supabase.');

        } catch (err) {
          formError(taskForm, err.message);
        } finally {
          if (button) button.disabled = false;
        }
      });
    }

    const createCampaignForm = $('#campaign-create-form', view);

    if (createCampaignForm) {
      createCampaignForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const button = createCampaignForm.querySelector('[type="submit"]');
        if (button) button.disabled = true;

        try {
          const client = await getClient();
          await createCampaign(client, createCampaignForm);

          draw.editingId = null;
          await draw();
          toast('Campaign created successfully.');

        } catch (err) {
          formError(createCampaignForm, err.message);
        } finally {
          if (button) button.disabled = false;
        }
      });
    }

    const editCampaignForm = $('#campaign-edit-form', view);

    if (editCampaignForm) {
      editCampaignForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const button = editCampaignForm.querySelector('[type="submit"]');
        if (button) button.disabled = true;

        try {
          const client = await getClient();
          await updateCampaign(client, editCampaignForm);

          draw.editingId = null;
          await draw();
          toast('Campaign updated successfully.');

        } catch (err) {
          formError(editCampaignForm, err.message);
        } finally {
          if (button) button.disabled = false;
        }
      });
    }

    view.querySelectorAll('[data-funding-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const button = form.querySelector('[type="submit"]');
        if (button) button.disabled = true;

        try {
          const client = await getClient();
          await recordFunding(client, form.dataset.fundingForm, form);

          await draw();
          toast('Funding recorded. It is awaiting admin verification.');

        } catch (err) {
          formError(form, err.message);
        } finally {
          if (button) button.disabled = false;
        }
      });
    });

    view.querySelectorAll('[data-cover-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const button = form.querySelector('[type="submit"]');
        if (button) button.disabled = true;

        try {
          const client = await getClient();
          await uploadCampaignCover(client, form.dataset.coverForm, form);

          await draw();
          toast('Campaign cover uploaded successfully.');

        } catch (err) {
          formError(form, err.message);
        } finally {
          if (button) button.disabled = false;
        }
      });
    });
  }

  page({
    file: 'admin.html',
    role: 'admin',

    render(el) {
      view = el;

      view.onclick = async (e) => {
        const t = e.target.closest('[data-tab]');
        const d = e.target.closest('[data-decide]');
        const taskStatusBtn = e.target.closest('[data-task-status]');
        const deleteTaskBtn = e.target.closest('[data-delete-task]');
        const tx = e.target.closest('[data-tx]');
        const wdChip = e.target.closest('[data-wd]');
        const wdActionBtn = e.target.closest('[data-wd-action]');
        const campaignButton = e.target.closest('[data-campaign-action]');

        try {
          if (t) {
            const nextTab = t.dataset.tab;
            tab = nextTab;
            const nextHash = '#review-' + nextTab;
            if (location.hash === nextHash) await draw();
            else location.hash = nextHash;
            return;
          }

          if (tx) {
            txFilter = tx.dataset.tx;
            await draw();
            return;
          }

          if (wdChip) {
            wdFilter = wdChip.dataset.wd;
            await draw();
            return;
          }

          if (wdActionBtn) {
            const wdId = wdActionBtn.dataset.wdId;
            const approve = wdActionBtn.dataset.wdAction === 'paid';
            const client = await getClient();
            const changed = await reviewWithdrawal(client, wdId, approve);

            if (changed) {
              await draw();
              toast(approve ? 'Withdrawal marked as paid.' : 'Withdrawal rejected.');
            }
            return;
          }

          if (taskStatusBtn) {
            const taskId = taskStatusBtn.dataset.taskId;
            const newStatus = taskStatusBtn.dataset.taskStatus;
            const client = await getClient();
            const changed = await setTaskStatus(client, taskId, newStatus);

            if (changed) {
              await draw();
              toast(`Task marked as ${newStatus}.`);
            }
            return;
          }

          if (deleteTaskBtn) {
            const taskId = deleteTaskBtn.dataset.deleteTask;
            const taskTitle = deleteTaskBtn.dataset.taskTitle || 'this task';
            const client = await getClient();
            const deleted = await deleteTask(client, taskId, taskTitle);

            if (deleted) {
              await draw();
              toast('Task deleted.');
            }
            return;
          }

          if (campaignButton) {
            const action = campaignButton.dataset.campaignAction;
            const campaignId = campaignButton.dataset.campaignId;

            if (action === 'edit') {
              draw.editingId = campaignId;
              await draw();

              const panel = $('#campaign-edit-panel', view);
              if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
              return;
            }

            if (action === 'close-edit') {
              draw.editingId = null;
              await draw();
              return;
            }

            if (action === 'funding-form') {
              const form = view.querySelector(`[data-funding-form="${CSS.escape(campaignId)}"]`);
              if (form) {
                const details = form.closest('details');
                if (details) details.open = true;
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
              return;
            }

            if (action === 'cover') {
              const form = view.querySelector(`[data-cover-form="${CSS.escape(campaignId)}"]`);
              if (form) {
                const details = form.closest('details');
                if (details) details.open = true;
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
              return;
            }

            const client = await getClient();

            if (['activate', 'pause', 'complete'].includes(action)) {
              const changed = await runCampaignAction(client, action, campaignId);

              if (changed) {
                await draw();
                toast('Campaign status updated.');
              }
              return;
            }

            if (action === 'delete') {
              const campaignTitle = campaignButton.dataset.campaignTitle || 'this campaign';
              const deleted = await deleteCampaign(client, campaignId, campaignTitle);

              if (deleted) {
                if (draw.editingId === campaignId) draw.editingId = null;
                await draw();
                toast('Campaign deleted.');
              }
              return;
            }

            if (action === 'approve-funding' || action === 'reject-funding') {
              const fundingId = campaignButton.dataset.fundingId;
              const approve = action === 'approve-funding';

              const changed = await reviewFunding(client, fundingId, approve);

              if (changed) {
                await draw();
                toast(approve
                  ? 'Funding verified successfully.'
                  : 'Funding rejected.'
                );
              }
              return;
            }
          }

        } catch (err) {
          toast(err.message, 'error');
        }

        if (d) {
          const card = d.closest('[data-submission-id]');
          const submissionId = card.dataset.submissionId;
          const approve = d.dataset.decide === 'approved';
          const notes = $('[name=feedback]', card)?.value || '';

          d.disabled = true;

          try {
            const client = await getClient();
            await reviewSubmission(client, submissionId, approve, notes);

            await draw();
            toast(approve ? 'Submission approved.' : 'Submission rejected.');

          } catch (err) {
            formError(card, err.message);
          } finally {
            d.disabled = false;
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