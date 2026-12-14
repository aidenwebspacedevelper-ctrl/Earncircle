(function () {
  const { esc, num, date, badge, toast, errorState, page } = EC.ui;

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  const countLabel = (value, one, many) =>
    `${num(value)} ${value === 1 ? one : many}`;

  const dateLabel = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : date(value);
  };

  const monthYear = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  };

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const todayLabel = () =>
    new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });

  async function loadDashboardData(userId) {
    const client = await EC.auth.getClient();

    const balanceCall = typeof client.rpc === 'function'
      ? client.rpc('user_available_balance_kobo', { p_user_id: userId })
      : Promise.resolve({ data: null, error: new Error('Balance helper unavailable') });

    const [tasksRes, campaignsRes, subsRes, refsRes, balanceRes] = await Promise.all([
      client
        .from('campaign_tasks')
        .select('id,campaign_id,title,description,reward_kobo,status,created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false }),

      client
        .from('campaigns')
        .select('id,title,sponsor_name,status'),

      client
        .from('task_submissions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),

      client
        .from('referrals')
        .select('id,referrer_id,invitee_id,status,reward_kobo,created_at,verified_at')
        .eq('referrer_id', userId),

      balanceCall
    ]);

    if (tasksRes.error) throw new Error(tasksRes.error.message);
    if (campaignsRes.error) throw new Error(campaignsRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (refsRes.error) throw new Error(refsRes.error.message);

    const tasks = tasksRes.data || [];
    const campaigns = campaignsRes.data || [];
    const submissions = subsRes.data || [];
    const referrals = refsRes.data || [];

    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const campMap = new Map(campaigns.map((c) => [c.id, c]));

    const latestSubByTask = new Map();
    for (const s of submissions) {
      const existing = latestSubByTask.get(s.task_id);
      if (!existing || new Date(s.created_at) > new Date(existing.created_at)) {
        latestSubByTask.set(s.task_id, s);
      }
    }

    const openTasks = tasks
      .map((t) => {
        const sub = latestSubByTask.get(t.id) || null;
        const camp = campMap.get(t.campaign_id);
        return {
          ...t,
          campaignTitle: camp ? camp.title : 'Sponsored campaign',
          sponsorName: camp && camp.sponsor_name ? camp.sponsor_name : '',
          submission: sub
        };
      })
      .filter((t) => !t.submission || t.submission.status === 'rejected');

    const activity = submissions.map((s) => {
      const t = taskMap.get(s.task_id);
      return {
        id: s.id,
        type: 'Task reward',
        title: t ? t.title : 'Campaign task',
        rewardKobo: Number(s.reward_kobo ?? t?.reward_kobo ?? 0),
        status: s.status || 'pending',
        date: s.reviewed_at || s.created_at,
        feedback: s.rejection_reason || ''
      };
    });

    const taskApprovedKobo = activity
      .filter((a) => a.status === 'approved')
      .reduce((sum, a) => sum + a.rewardKobo, 0);

    const pendingKobo = activity
      .filter((a) => a.status === 'pending')
      .reduce((sum, a) => sum + a.rewardKobo, 0);

    const approvedCount = activity.filter((a) => a.status === 'approved').length;
    const pendingCount = activity.filter((a) => a.status === 'pending').length;
    const rejectedCount = activity.filter((a) => a.status === 'rejected').length;
    const completedCount = approvedCount;

    const referralInvitedCount = referrals.length;
    const verifiedReferrals = referrals.filter((r) => r.status === 'verified');
    const referralVerifiedCount = verifiedReferrals.length;
    const referralEarnedKobo = verifiedReferrals.reduce(
      (sum, r) => sum + Number(r.reward_kobo || 0),
      0
    );

    const totalEarnedKobo = taskApprovedKobo + referralEarnedKobo;
    const availableKobo = balanceRes.error
      ? totalEarnedKobo
      : Number(balanceRes.data ?? totalEarnedKobo);

    return {
      availableKobo,
      totalEarnedKobo,
      taskApprovedKobo,
      pendingKobo,
      approvedCount,
      pendingCount,
      completedCount,
      rejectedCount,
      openTasks,
      activity,
      referralInvitedCount,
      referralVerifiedCount,
      referralEarnedKobo
    };
  }

  const taskRow = (task) => {
    const href = `tasks.html?task=${encodeURIComponent(task.id)}`;
    const note = task.submission
      ? 'Previous submission needs another try'
      : [task.campaignTitle, task.sponsorName].filter(Boolean).join(' · ');

    return `
      <a class="dash-opp" href="${href}">
        <span class="dash-opp__reward">
          <span>Reward</span>
          <strong>${esc(money(task.reward_kobo))}</strong>
        </span>
        <span class="dash-opp__main">
          <strong>${esc(task.title)}</strong>
          <span>${esc(note)}</span>
        </span>
        <span class="dash-opp__go" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>
        </span>
      </a>`;
  };

  const activityRow = (item) => `
    <li class="dash-act">
      <span class="dash-act__mark is-${esc(item.status)}" aria-hidden="true"></span>
      <span class="dash-act__main">
        <strong>${esc(item.title)}</strong>
        <span>${esc(item.type)} · ${esc(dateLabel(item.date))}</span>
        ${item.status === 'rejected' && item.feedback
          ? `<span class="dash-act__note">Reviewer: ${esc(item.feedback)}</span>`
          : ''}
      </span>
      <span class="dash-act__side">
        <span class="dash-act__amt ${item.status === 'rejected' ? 'is-struck' : ''}">${esc(money(item.rewardKobo))}</span>
        ${badge(item.status)}
      </span>
    </li>`;

  const fact = (href, label, value, meta) => `
    <a class="dash-fact" href="${href}">
      <span class="dash-fact__label">${esc(label)}</span>
      <strong class="dash-fact__value">${value}</strong>
      <span class="dash-fact__meta">${esc(meta)}</span>
    </a>`;

  const loadingMarkup = () => `
    <div class="dash" aria-busy="true">
      <header class="dash-greet">
        <div class="dash-greet__lead">
          <span class="dash-greet__eyebrow">Live account</span>
          <h1>Preparing your dashboard</h1>
          <p>Reading your submissions, rewards and referrals from Supabase.</p>
        </div>
      </header>
      <div class="dash-top">
        <section class="dash-balance is-loading" aria-hidden="true">
          <span class="dash-skel dash-skel--label"></span>
          <span class="dash-skel dash-skel--amount"></span>
          <span class="dash-skel dash-skel--line"></span>
        </section>
        <section class="dash-pulse is-loading" aria-hidden="true">
          <span class="dash-skel dash-skel--line"></span>
          <span class="dash-skel dash-skel--line"></span>
          <span class="dash-skel dash-skel--line"></span>
        </section>
      </div>
      <div class="dash-grid">
        <section class="dash-panel is-loading" aria-hidden="true">
          <span class="dash-skel dash-skel--line"></span>
          <span class="dash-skel dash-skel--row"></span>
          <span class="dash-skel dash-skel--row"></span>
        </section>
        <section class="dash-panel is-loading" aria-hidden="true">
          <span class="dash-skel dash-skel--line"></span>
          <span class="dash-skel dash-skel--row"></span>
          <span class="dash-skel dash-skel--row"></span>
        </section>
      </div>
      <span class="sr-only" role="status">Loading dashboard</span>
    </div>`;

  page({
    file: 'dashboard.html',
    role: 'student',
    async render(view, user) {
      view.innerHTML = loadingMarkup();

      let s;
      try {
        s = await loadDashboardData(user.id);
      } catch (err) {
        view.innerHTML = `
          <div class="dash">
            <header class="dash-greet">
              <div class="dash-greet__lead">
                <span class="dash-greet__eyebrow">Live account</span>
                <h1>Dashboard unavailable</h1>
                <p>Your live account summary could not be read just now.</p>
              </div>
            </header>
            ${errorState(
              'Could not load your summary',
              err.message,
              '<button class="btn" type="button" data-retry>Try again</button>'
            )}
          </div>`;

        const retry = view.querySelector('[data-retry]');
        if (retry) retry.addEventListener('click', () => location.reload());
        toast(err.message, 'error');
        return;
      }

      const firstName = (user.name || 'Student').trim().split(/\s+/)[0];
      const since = monthYear(user.joined);
      const flowTotal = s.totalEarnedKobo + s.pendingKobo;
      const clearedShare = flowTotal ? Math.round((s.totalEarnedKobo / flowTotal) * 100) : 0;
      const openPreview = s.openTasks.slice(0, 4);
      const activityPreview = s.activity.slice(0, 5);

      view.innerHTML = `
        <div class="dash">
          <header class="dash-greet">
            <div class="dash-greet__lead">
              <span class="dash-greet__eyebrow">${esc(todayLabel())}</span>
              <h1>${esc(greeting())}, ${esc(firstName)}</h1>
              <p>Your earning position, updated from live submissions and referrals.</p>
            </div>
            <div class="dash-greet__meta">
              <span class="dash-greet__live"><span aria-hidden="true"></span>Live account data</span>
              ${since ? `<span class="dash-greet__since">Member since ${esc(since)}</span>` : ''}
            </div>
          </header>

          <div class="dash-top">
            <section class="dash-balance" aria-labelledby="dash-balance-label">
              <div class="dash-balance__top">
                <span class="dash-balance__label" id="dash-balance-label">Available balance</span>
                <span class="dash-balance__currency">NGN</span>
              </div>
              <p class="dash-balance__amount">${esc(money(s.availableKobo))}</p>

              <div class="dash-balance__split">
                <div>
                  <span>Total earned</span>
                  <strong>${esc(money(s.totalEarnedKobo))}</strong>
                </div>
                <div>
                  <span>In review</span>
                  <strong>${esc(money(s.pendingKobo))}</strong>
                </div>
              </div>

              <div class="dash-balance__progress">
                <div class="dash-balance__bar" role="img" aria-label="${esc(money(s.totalEarnedKobo))} cleared and ${esc(money(s.pendingKobo))} in review">
                  <i style="width:${clearedShare}%"></i>
                </div>
                <div class="dash-balance__legend">
                  <span>${clearedShare}% cleared</span>
                  <span>${s.pendingCount ? `${countLabel(s.pendingCount, 'submission', 'submissions')} awaiting review` : 'Nothing awaiting review'}</span>
                </div>
              </div>

              <div class="dash-balance__actions">
                <a class="btn" href="tasks.html">Find a task</a>
                <a class="btn dash-btn-quiet" href="wallet.html">Open wallet</a>
              </div>
            </section>

            <section class="dash-pulse" aria-label="Account pulse">
              ${fact(
                'tasks.html?tab=mine',
                'Pending review',
                esc(money(s.pendingKobo)),
                s.pendingCount ? `${countLabel(s.pendingCount, 'submission', 'submissions')} in queue` : 'Queue is clear'
              )}
              ${fact(
                'tasks.html?tab=mine',
                'Approved tasks',
                num(s.completedCount),
                `${esc(money(s.taskApprovedKobo))} earned`
              )}
              ${fact(
                'referrals.html',
                'Referral rewards',
                esc(money(s.referralEarnedKobo)),
                s.referralInvitedCount
                  ? `${num(s.referralVerifiedCount)} verified of ${num(s.referralInvitedCount)} invited`
                  : 'No invites yet'
              )}
            </section>
          </div>

          <div class="dash-grid">
            <section class="dash-panel dash-opps" aria-labelledby="dash-opps-title">
              <div class="dash-panel__head">
                <div>
                  <h2 id="dash-opps-title">Open opportunities</h2>
                  <p>Sponsored tasks you can submit right now.</p>
                </div>
                <a class="link-more" href="tasks.html">Browse all</a>
              </div>
              ${openPreview.length
                ? `<div class="dash-opps__list">${openPreview.map(taskRow).join('')}</div>`
                : `<div class="dash-empty">
                    <strong>You are all caught up</strong>
                    <span>No open sponsored tasks are available for your account right now.</span>
                    <a class="link-more" href="tasks.html?tab=mine">Check your submissions</a>
                  </div>`
              }
            </section>

            <section class="dash-panel dash-activity" aria-labelledby="dash-activity-title">
              <div class="dash-panel__head">
                <div>
                  <h2 id="dash-activity-title">Recent submissions</h2>
                  <p>Reviewed rewards and what is still in review.</p>
                </div>
                <a class="link-more" href="wallet.html">Wallet</a>
              </div>
              ${s.activity.length
                ? `<div class="dash-status" aria-label="Submission status">
                    <span><i class="is-approved"></i>${num(s.approvedCount)} approved</span>
                    <span><i class="is-pending"></i>${num(s.pendingCount)} in review</span>
                    ${s.rejectedCount ? `<span><i class="is-rejected"></i>${num(s.rejectedCount)} rejected</span>` : ''}
                  </div>
                  <ul class="dash-acts">${activityPreview.map(activityRow).join('')}</ul>`
                : `<div class="dash-empty">
                    <strong>No submissions yet</strong>
                    <span>Your first approved task reward will appear here.</span>
                    <a class="link-more" href="tasks.html">Find your first task</a>
                  </div>`
              }
            </section>
          </div>

          <section class="dash-referral" aria-labelledby="dash-ref-title">
            <div class="dash-referral__lead">
              <span class="dash-referral__eyebrow">Referral rewards</span>
              <h2 id="dash-ref-title">Grow your circle</h2>
              <p>Invite other students. When their account is verified, the bonus lands in your wallet.</p>
              <a class="btn" href="referrals.html">Manage referrals</a>
            </div>
            <dl class="dash-referral__stats">
              <div><dt>Invited</dt><dd>${num(s.referralInvitedCount)}</dd></div>
              <div><dt>Verified</dt><dd>${num(s.referralVerifiedCount)}</dd></div>
              <div><dt>Earned</dt><dd>${esc(money(s.referralEarnedKobo))}</dd></div>
            </dl>
          </section>
        </div>`;
    }
  });
})();
