(function () {
  const { $, esc, num, demo, date, badge, toast, empty, formError, page } = EC.ui;
  let view, tab = 'pending', txFilter = 'all';
  const SECTIONS = { '#review': 'review', '#tasks': 'tasks', '#create': 'tasks', '#users': 'users', '#transactions': 'transactions', '#referrals': 'referrals', '#withdrawals': 'withdrawals' };
  const TITLES = {
    overview: ['Admin dashboard', 'Platform statistics, sample campaigns and demo budgets.'],
    review: ['Review submissions', 'Approve or reject demo submissions from students.'],
    tasks: ['Sponsored tasks', 'Create demo tasks and pause or resume existing ones.'],
    users: ['Users', 'Everyone with a demo account in this browser.'],
    transactions: ['Transactions', 'Every demo reward across the platform.'],
    referrals: ['Referral activity', 'Who invited whom, and whether it qualified.'],
    withdrawals: ['Withdrawals', 'Not available in this prototype.']
  };
  const stat = (label, value, unit, cls = '') => `<div class="card stat ${cls}"><span class="label">${label}</span><span class="value">${num(value)}</span><span class="unit">${unit}</span></div>`;
  const table = (heads, rows) => `<div class="table-wrap"><table class="responsive"><thead><tr>${heads.map(([h, c]) => `<th class="${c || ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const row = (heads, cells) => `<tr>${cells.map((c, i) => `<td data-label="${heads[i][0]}" class="${heads[i][1] || ''}">${c}</td>`).join('')}</tr>`;

  function overview(d) {
    const st = d.stats;
    const attention = st.pendingReviews ? `<div class="notice warn"><strong>${st.pendingReviews} submission${st.pendingReviews === 1 ? '' : 's'}</strong> waiting for review. <a href="#review">Review now</a></div>` : '';
    return `${attention}
      <section class="stats">
        ${stat('Students', st.students, 'ACCOUNTS')}${stat('Active tasks', st.activeTasks, 'OF ' + st.totalTasks)}
        ${stat('Pending reviews', st.pendingReviews, 'SUBMISSIONS', 'warn')}${stat('Approved credits', st.approvedCredits, 'DEMO', 'accent')}
        ${stat('Pending credits', st.pendingCredits, 'DEMO')}${stat('Referrals', st.referralsTotal, st.referralsVerified + ' VERIFIED')}
        ${stat('Total budget', st.budget, 'DEMO')}${stat('Budget remaining', st.remaining, 'DEMO')}
      </section>
      <div class="section-h"><h2>Sample campaigns</h2></div>
      <section class="task-grid">${d.campaigns.map((c) => `<article class="card"><h3>${esc(c.name)}</h3><p class="small muted">${esc(c.sponsor)} · ${c.taskCount} tasks</p>
        <div class="row between small"><span>Budget</span><strong>${demo(c.budget)}</strong></div>
        <div class="meter" role="img" aria-label="${c.approved} approved and ${c.reserved} reserved of ${c.budget} DEMO"><i style="width:${c.approved / c.budget * 100}%"></i><i class="reserved" style="width:${c.reserved / c.budget * 100}%"></i></div>
        <div class="small"><span class="dot"></span>Approved ${demo(c.approved)}<br><span class="dot reserved"></span>Reserved ${demo(c.reserved)}<br><strong>Remaining ${demo(c.remaining)}</strong></div></article>`).join('')}</section>
      <p class="small muted">Budgets cover task rewards only. Referral rewards are tracked separately in this prototype.</p>`;
  }

  function reviewSection(d) {
    const data = d.data;
    const list = data.submissions.filter((s) => (s.status === 'pending') === (tab === 'pending'))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return `<div class="filters" role="group" aria-label="Submission status">
        <button type="button" class="chip" data-tab="pending" aria-pressed="${tab === 'pending'}">Pending (${data.submissions.filter((s) => s.status === 'pending').length})</button>
        <button type="button" class="chip" data-tab="done" aria-pressed="${tab === 'done'}">Reviewed</button></div>
      ${list.length ? list.map((s) => {
        const u = data.users.find((x) => x.id === s.userId), t = data.tasks.find((x) => x.id === s.taskId);
        return `<article class="card submission" data-id="${esc(s.id)}">
          <div class="row between"><h3 style="margin:0">${esc(t ? t.title : 'Removed task')}</h3>${badge(s.status)}</div>
          <p class="small muted">${esc(u ? u.name : 'Unknown')} · submitted ${date(s.submittedAt)} · <strong>${demo(s.reward)}</strong></p>
          <p class="quote">${esc(s.note)}</p>
          ${s.proofUrl ? `<p class="proof-link small">Proof link: <a href="${esc(s.proofUrl)}" target="_blank" rel="noopener noreferrer nofollow">${esc(s.proofUrl)}</a> <span class="muted">(opens an external site, treat with care)</span></p>` : ''}
          ${s.status === 'pending' ? `<label><span class="sr-only">Feedback</span><input name="feedback" maxlength="300" placeholder="Feedback (required to reject)"></label>
            <div class="form-error" role="alert" hidden></div>
            <div class="row"><button class="btn btn-sm" type="button" data-decide="approved">Approve</button><button class="btn btn-sm btn-danger" type="button" data-decide="rejected">Reject</button></div>`
            : s.feedback ? `<p class="small"><strong>Feedback:</strong> ${esc(s.feedback)}</p>` : ''}
        </article>`;
      }).join('') : empty(tab === 'pending' ? 'Review queue is clear' : 'Nothing reviewed yet', tab === 'pending' ? 'New student submissions will appear here.' : 'Approved and rejected submissions will appear here.', '', '✅')}`;
  }

  function tasksSection(d) {
    const data = d.data;
    const opt = (v, label) => `<option value="${esc(v)}">${esc(label)}</option>`;
    return `<div class="columns">
      <section class="card" id="create"><h2>Create a demo task</h2>
        <form id="create-form" novalidate><div class="form-error" role="alert" hidden></div>
        <div class="form-grid">
          <label class="field full"><span>Title</span><input name="taskTitle" maxlength="80" placeholder="e.g. Summarise a lecture in five bullets"></label>
          <label class="field"><span>Campaign</span><select name="campaignId">${opt('', 'Choose…')}${data.campaigns.map((c) => opt(c.id, c.name + ' (' + EC.store.campaignStats(c.id, data).remaining + ' DEMO left)')).join('')}</select></label>
          <label class="field"><span>Category</span><select name="category">${opt('', 'Choose…')}${EC.CONFIG.CATEGORIES.map((c) => opt(c, c)).join('')}</select></label>
          <label class="field"><span>Estimated time (minutes)</span><input name="minutes" type="number" min="1" max="240" inputmode="numeric" placeholder="15"></label>
          <label class="field"><span>Reward (DEMO credits)</span><input name="reward" type="number" min="1" max="500" inputmode="numeric" placeholder="40"></label>
          <label class="field full"><span>Description</span><textarea name="description" maxlength="300" placeholder="One or two sentences students will see on the task card."></textarea><span class="hint">20–300 characters.</span></label>
          <label class="field full"><span>Instructions (one per line)</span><textarea name="instructions" placeholder="Read the article&#10;Write a summary"></textarea></label>
        </div><button class="btn" type="submit">Publish demo task</button></form></section>
      <section class="card"><h2>All tasks (${data.tasks.length})</h2><ul class="list">${data.tasks.map((t) => `<li><div class="main"><strong>${esc(t.title)}</strong><div class="small muted">${esc(t.category)} · ${t.minutes} min · ${demo(t.reward)}</div></div>
        <div class="side">${badge(t.active ? 'active' : 'paused')}<button class="btn btn-sm btn-ghost" type="button" data-toggle="${esc(t.id)}">${t.active ? 'Pause' : 'Resume'}</button></div></li>`).join('')}</ul></section></div>`;
  }

  function usersSection(d) {
    const H = [['Name'], ['Email'], ['Role'], ['Joined'], ['Submissions', 'num'], ['Approved', 'num'], ['Referrals', 'num']];
    return `<section class="card"><h2>Users (${d.users.length})</h2>${table(H, d.users.map((u) => row(H, [
      `<strong>${esc(u.name)}</strong>`, esc(u.email), u.role === 'admin' ? '<span class="badge neutral">Admin</span>' : 'Student', date(u.joined),
      u.role === 'admin' ? '–' : u.submissions, u.role === 'admin' ? '–' : demo(u.approved), u.role === 'admin' ? '–' : u.referrals])))}
      <p class="small muted" style="margin:14px 0 0">Read-only. Suspending, deleting or changing roles needs a real backend (see README).</p></section>`;
  }

  function transactionsSection(d) {
    const H = [['Date'], ['Student'], ['Description'], ['Type'], ['Status'], ['Amount', 'num']];
    const rows = d.transactions.filter((t) => txFilter === 'all' || t.status === txFilter);
    return `<section class="card"><div class="row between"><h2>Transactions (${rows.length})</h2>
        <div class="filters" role="group" aria-label="Filter transactions">${['all', 'pending', 'approved', 'rejected'].map((f) => `<button type="button" class="chip" data-tx="${f}" aria-pressed="${f === txFilter}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div></div>
      ${rows.length ? table(H, rows.map((t) => row(H, [date(t.date), esc(t.user), esc(t.title), t.type, badge(t.status), `<span class="${t.status === 'rejected' ? 'struck' : ''}">${demo(t.reward)}</span>`]))) : empty('No transactions', 'Nothing matches this filter.', '', '🧾')}</section>`;
  }

  function referralsSection(d) {
    const H = [['Invited by'], ['Friend'], ['Joined'], ['Status'], ['Reward', 'num']];
    return `<section class="card"><h2>Referral activity (${d.referrals.length})</h2>
      ${d.referrals.length ? table(H, d.referrals.map((r) => row(H, [esc(r.referrer), esc(r.name), date(r.joinedAt), badge(r.status), r.status === 'joined' ? '–' : demo(r.reward)]))) : empty('No referrals yet', 'They appear here when a student signs up with a referral code.', '', '🤝')}
      <p class="small muted" style="margin:14px 0 0">A referral is verified automatically when the invited student has an approved task. Manual overrides need a backend.</p></section>`;
  }

  function withdrawalsSection() {
    return `<section class="card"><div class="state" style="margin:0"><span class="icon" aria-hidden="true">🔒</span><h3>Withdrawals are not part of this prototype</h3>
      <p>DEMO credits have no monetary value, so there is nothing to pay out and no withdrawal requests to manage.</p><button class="btn" type="button" disabled>Process withdrawals (unavailable)</button></div></section>
      <section class="card"><h2>Needed before real payouts</h2><ul class="todo"><li>Server-side ledger and authentication</li><li>Identity and age verification</li><li>A payment provider and payout approval workflow</li><li>Fraud checks, audit logs, tax and legal review</li></ul></section>`;
  }

  function draw() {
    const section = SECTIONS[location.hash] || 'overview';
    let d;
    try { d = EC.store.adminData(); } catch (e) { throw e; }
    const body = { overview, review: reviewSection, tasks: tasksSection, users: usersSection, transactions: transactionsSection, referrals: referralsSection, withdrawals: withdrawalsSection }[section](d);
    view.innerHTML = `<div class="page-head"><div><h1>${TITLES[section][0]}</h1><p class="muted">${TITLES[section][1]}</p></div><span class="badge demo">DEMO</span></div>${body}`;
    const current = 'admin.html' + (section === 'overview' ? '' : '#' + section);
    document.querySelectorAll('.sidebar nav a, .subnav a').forEach((a) =>
      a.getAttribute('href') === current ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const active = $('.subnav a[aria-current=page]'); if (active && active.scrollIntoView) active.scrollIntoView({ inline: 'center', block: 'nearest' });

    const form = $('#create-form', view);
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = form.elements;
      try {
        EC.store.createTask({ title: f.taskTitle.value, campaignId: f.campaignId.value, category: f.category.value, minutes: f.minutes.value, reward: f.reward.value, description: f.description.value, instructions: f.instructions.value });
        draw(); toast('Demo task published. Students can see it now.');
      } catch (err) { formError(form, err.message); }
    });
  }

  page({
    file: 'admin.html', role: 'admin',
    render(el) {
      view = el;
      view.onclick = (e) => {
        const t = e.target.closest('[data-tab]'), d = e.target.closest('[data-decide]'), tg = e.target.closest('[data-toggle]'), tx = e.target.closest('[data-tx]');
        try {
          if (t) { tab = t.dataset.tab; draw(); }
          if (tx) { txFilter = tx.dataset.tx; draw(); }
          if (tg) { const on = EC.store.toggleTask(tg.dataset.toggle); draw(); toast(on ? 'Task resumed.' : 'Task paused. Students no longer see it.'); }
        } catch (err) { toast(err.message, 'error'); }
        if (d) {
          const card = d.closest('[data-id]');
          try {
            EC.store.review(card.dataset.id, d.dataset.decide, $('[name=feedback]', card).value);
            draw(); toast('Submission ' + d.dataset.decide + '.');
          } catch (err) { formError(card, err.message); }
        }
      };
      window.addEventListener('hashchange', () => { try { draw(); } catch (e) { toast(e.message, 'error'); } window.scrollTo(0, 0); });
      draw();
    }
  });
})();
