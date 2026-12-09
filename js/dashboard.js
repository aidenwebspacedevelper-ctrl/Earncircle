(function () {
  const { esc, num, demo, date, badge, empty, page } = EC.ui;

  const activityList = (items) => `<ul class="list">${items.map((t) => `
    <li><div class="lead"><span class="dot-ico" aria-hidden="true">${t.type === 'Referral' ? '🤝' : '✓'}</span>
      <div class="main"><strong>${esc(t.title)}</strong><div class="small muted">${esc(t.type)} · ${date(t.date)}</div>
      ${t.status === 'rejected' && t.feedback ? `<div class="small muted">Reviewer: ${esc(t.feedback)}</div>` : ''}</div></div>
    <div class="side"><span class="amt ${t.status === 'rejected' ? 'struck' : ''}">${demo(t.reward)}</span>${badge(t.status)}</div></li>`).join('')}</ul>`;

  page({
    file: 'dashboard.html', role: 'student',
    render(view, user) {
      const s = EC.store.summaryFor(user.id);
      const open = EC.store.tasksFor(user.id).filter((t) => t.funded && (!t.submission || t.submission.status === 'rejected'));
      const hasRef = !!user.refCode;
      const link = hasRef ? new URL('signup.html?ref=' + encodeURIComponent(user.refCode), location.href).href : '';
      const stat = (label, value, unit, href, cls = '') => `<a class="card stat ${cls}" href="${href}"><span class="label">${label}</span><span class="value">${num(value)}</span><span class="unit">${unit}</span></a>`;
      const total = s.approved + s.pending || 1;
      view.innerHTML = `
        <section class="card welcome" aria-label="Welcome and demo balance">
          <div class="row between"><span class="eyebrow-s">Welcome back, ${esc(user.name.split(' ')[0])}</span><span class="badge demo">DEMO</span></div>
          <div class="amount">${num(s.available)}<small>DEMO CREDITS</small></div>
          <div class="small">Available balance. Not real money: credits cannot be withdrawn, exchanged or spent.</div>
          <div class="row"><a class="btn" href="tasks.html">Explore tasks</a><a class="btn btn-ghost" href="wallet.html">Open wallet</a></div>
        </section>
        <section class="stats" aria-label="Summary">
          ${stat('Total earnings', s.earned, 'DEMO · APPROVED', 'wallet.html', 'accent')}
          ${stat('Pending earnings', s.pending, 'DEMO · IN REVIEW', 'wallet.html', 'warn')}
          ${stat('Completed tasks', s.completed, 'APPROVED', 'tasks.html?tab=mine')}
          ${stat('Referrals', s.referrals, s.referralVerified + ' VERIFIED', 'referrals.html')}
        </section>
        <div class="columns">
          <div class="stackv">
            <section class="card"><div class="section-h"><h2>Available sponsored tasks</h2><a class="link-more" href="tasks.html">View all</a></div>
              ${open.length ? `<ul class="list">${open.slice(0, 4).map((t) => `<li><div class="main"><a href="tasks.html?task=${encodeURIComponent(t.id)}"><strong>${esc(t.title)}</strong></a><div class="small muted">⏱ ${t.minutes} min · ${esc(t.category)}</div></div><div class="side"><span class="reward">${demo(t.reward)}</span>${t.submission ? badge('rejected') : ''}</div></li>`).join('')}</ul>`
                : empty('All caught up', 'There are no open tasks for you right now.', '', '🎉')}
            </section>
            <section class="card"><div class="section-h"><h2>Recent transactions</h2><a class="link-more" href="wallet.html">View wallet</a></div>
              ${s.transactions.length ? activityList(s.transactions.slice(0, 5)) : empty('No activity yet', 'Submit your first sample task and it will show up here.', '<a class="btn" href="tasks.html">Find a task</a>')}
            </section>
          </div>
          <div class="stackv">
            <section class="card"><h2>Reward status</h2>
              <div class="meter" role="img" aria-label="${s.approved} approved and ${s.pending} pending DEMO credits"><i style="width:${s.approved / total * 100}%"></i><i class="reserved" style="width:${s.pending / total * 100}%"></i></div>
              <div class="small"><span class="dot"></span>Approved ${demo(s.approved)}<br><span class="dot reserved"></span>Pending ${demo(s.pending)}<br><span class="dot rej"></span>${s.rejectedCount} rejected submission${s.rejectedCount === 1 ? '' : 's'} (no reward)</div>
            </section>
            <section class="card"><div class="section-h"><h2>Referrals</h2><a class="link-more" href="referrals.html">Open</a></div>
              <p class="small muted">${hasRef ? `Your code <strong>${esc(user.refCode)}</strong>. ` : 'Referral links arrive with the next backend milestone. '}Rewards apply only after a friend’s activity is verified.</p>
              <div class="stats three" style="grid-template-columns:repeat(3,minmax(0,1fr))">
                <div><span class="small muted">Invited</span><br><strong>${s.referrals}</strong></div>
                <div><span class="small muted">Verified</span><br><strong>${s.referralVerified}</strong></div>
                <div><span class="small muted">Earned</span><br><strong>${num(s.referralEarned)}</strong> <span class="small muted">DEMO</span></div>
              </div>
              ${hasRef ? '<div class="row" style="margin-top:14px"><button class="btn btn-ghost btn-sm" type="button" id="copy-dash">Copy link</button></div>' : ''}
            </section>
          </div>
        </div>`;
      const copyBtn = document.getElementById('copy-dash');
      if (copyBtn) copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(link); EC.ui.toast('Referral link copied.'); }
        catch (e) { EC.ui.toast('Copy blocked by the browser. Open Referrals to copy manually.', 'error'); }
      });
    }
  });
})();
