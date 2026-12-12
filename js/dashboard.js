(function () {
  const { esc, num, date, badge, empty, toast, page } = EC.ui;

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  async function loadDashboardData(userId) {
    const client = await EC.auth.getClient();

    const [tasksRes, campaignsRes, subsRes, refsRes] = await Promise.all([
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
        .eq('referrer_id', userId)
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
        feedback: s.review_notes || s.rejection_reason || s.feedback || ''
      };
    });

    const approvedKobo = activity
      .filter((a) => a.status === 'approved')
      .reduce((sum, a) => sum + a.rewardKobo, 0);

    const pendingKobo = activity
      .filter((a) => a.status === 'pending')
      .reduce((sum, a) => sum + a.rewardKobo, 0);

    const rejectedCount = activity.filter((a) => a.status === 'rejected').length;
    const completedCount = activity.filter((a) => a.status === 'approved').length;

    const referralInvitedCount = referrals.length;
    const verifiedReferrals = referrals.filter((r) => r.status === 'verified');
    const referralVerifiedCount = verifiedReferrals.length;
    const referralEarnedKobo = verifiedReferrals.reduce(
      (sum, r) => sum + Number(r.reward_kobo || 0),
      0
    );

    return {
      availableKobo: approvedKobo,
      approvedKobo,
      pendingKobo,
      completedCount,
      rejectedCount,
      openTasks,
      activity,
      referralInvitedCount,
      referralVerifiedCount,
      referralEarnedKobo
    };
  }

  const activityList = (items) => `<ul class="list">${items.map((t) => `
    <li>
      <div class="lead">
        <span class="dot-ico" aria-hidden="true">✓</span>
        <div class="main">
          <strong>${esc(t.title)}</strong>
          <div class="small muted">${esc(t.type)} · ${date(t.date)}</div>
          ${t.status === 'rejected' && t.feedback ? `<div class="small muted">Reviewer: ${esc(t.feedback)}</div>` : ''}
        </div>
      </div>
      <div class="side">
        <span class="amt ${t.status === 'rejected' ? 'struck' : ''}">${esc(money(t.rewardKobo))}</span>
        ${badge(t.status)}
      </div>
    </li>
  `).join('')}</ul>`;

  page({
    file: 'dashboard.html',
    role: 'student',
    async render(view, user) {
      view.innerHTML = `
        <div class="page-head">
          <div><h1>Dashboard</h1><p class="muted">Loading your live account summary from Supabase…</p></div>
          <span class="badge neutral">LIVE</span>
        </div>
        <section class="card">Loading dashboard…</section>
      `;

      let s;
      try {
        s = await loadDashboardData(user.id);
      } catch (err) {
        view.innerHTML = `
          <div class="page-head">
            <div><h1>Dashboard</h1><p class="muted">Could not load dashboard summary.</p></div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card"><p class="small muted">${esc(err.message)}</p></section>
        `;
        toast(err.message, 'error');
        return;
      }

      const firstName = (user.name || 'Student').trim().split(/\s+/)[0];
      const total = s.approvedKobo + s.pendingKobo || 1;
      const stat = (label, valueText, unit, href, cls = '') =>
        `<a class="card stat ${cls}" href="${href}"><span class="label">${label}</span><span class="value" style="font-size:1.3rem">${esc(valueText)}</span><span class="unit">${unit}</span></a>`;

      view.innerHTML = `
        <section class="card welcome" aria-label="Welcome and balance">
          <div class="row between">
            <span class="eyebrow-s">Welcome back, ${esc(firstName)}</span>
            <span class="badge neutral">NGN</span>
          </div>
          <div class="amount">${esc(money(s.availableKobo))}</div>
          <div class="small">Approved balance from verified task submissions.</div>
          <div class="row">
            <a class="btn" href="tasks.html">Explore tasks</a>
            <a class="btn btn-ghost" href="wallet.html">Open wallet</a>
          </div>
        </section>

        <section class="stats" aria-label="Summary">
          ${stat('Approved earnings', money(s.approvedKobo), 'APPROVED', 'wallet.html', 'accent')}
          ${stat('Pending earnings', money(s.pendingKobo), 'IN REVIEW', 'wallet.html', 'warn')}
          ${stat('Completed tasks', num(s.completedCount), 'APPROVED', 'tasks.html?tab=mine')}
          ${stat('Referrals', num(s.referralInvitedCount), `${num(s.referralVerifiedCount)} VERIFIED`, 'referrals.html')}
        </section>

        <div class="columns">
          <div class="stackv">
            <section class="card">
              <div class="section-h"><h2>Available sponsored tasks</h2><a class="link-more" href="tasks.html">View all</a></div>
              ${s.openTasks.length
                ? `<ul class="list">${s.openTasks.slice(0, 4).map((t) => `
                    <li>
                      <div class="main">
                        <a href="tasks.html?task=${encodeURIComponent(t.id)}"><strong>${esc(t.title)}</strong></a>
                        <div class="small muted">${esc(t.campaignTitle)}</div>
                      </div>
                      <div class="side">
                        <span class="reward">${esc(money(t.reward_kobo))}</span>
                        ${t.submission ? badge('rejected') : ''}
                      </div>
                    </li>
                  `).join('')}</ul>`
                : empty('All caught up', 'There are no open tasks available for you right now.', '', '🎉')
              }
            </section>

            <section class="card">
              <div class="section-h"><h2>Recent activity</h2><a class="link-more" href="wallet.html">View wallet</a></div>
              ${s.activity.length
                ? activityList(s.activity.slice(0, 5))
                : empty('No activity yet', 'Submit your first task and it will show up here.', '<a class="btn" href="tasks.html">Find a task</a>')
              }
            </section>
          </div>

          <div class="stackv">
            <section class="card">
              <h2>Reward status</h2>
              <div class="meter" role="img" aria-label="Approved and pending rewards">
                <i style="width:${(s.approvedKobo / total) * 100}%"></i>
                <i class="reserved" style="width:${(s.pendingKobo / total) * 100}%"></i>
              </div>
              <div class="small">
                <span class="dot"></span>Approved ${esc(money(s.approvedKobo))}<br>
                <span class="dot reserved"></span>Pending ${esc(money(s.pendingKobo))}<br>
                <span class="dot rej"></span>${num(s.rejectedCount)} rejected submission${s.rejectedCount === 1 ? '' : 's'}
              </div>
            </section>

            <section class="card">
              <div class="section-h"><h2>Referrals</h2><a class="link-more" href="referrals.html">Open</a></div>
              <p class="small muted">Share your referral code and earn when invited students get approved.</p>
              <div class="stats three" style="grid-template-columns:repeat(3,minmax(0,1fr))">
                <div><span class="small muted">Invited</span><br><strong>${num(s.referralInvitedCount)}</strong></div>
                <div><span class="small muted">Verified</span><br><strong>${num(s.referralVerifiedCount)}</strong></div>
                <div><span class="small muted">Earned</span><br><strong>${esc(money(s.referralEarnedKobo))}</strong></div>
              </div>
            </section>
          </div>
        </div>
      `;
    }
  });
})();