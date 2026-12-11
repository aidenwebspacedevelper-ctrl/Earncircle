(function () {
  const { $, esc, date, badge, empty, toast, page } = EC.ui;
  let filter = 'all';

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  async function loadWalletData(userId) {
    const client = await EC.auth.getClient();

    const [subsRes, tasksRes] = await Promise.all([
      client
        .from('task_submissions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),

      client
        .from('campaign_tasks')
        .select('id,title,reward_kobo')
    ]);

    if (subsRes.error) throw new Error(subsRes.error.message);
    if (tasksRes.error) throw new Error(tasksRes.error.message);

    const taskMap = new Map((tasksRes.data || []).map((t) => [t.id, t]));

    const entries = (subsRes.data || []).map((s) => {
      const task = taskMap.get(s.task_id);
      const rewardKobo = Number(s.reward_kobo ?? task?.reward_kobo ?? 0);
      return {
        id: s.id,
        date: s.reviewed_at || s.created_at,
        title: task ? task.title : 'Sponsored task reward',
        type: 'Task reward',
        status: s.status || 'pending',
        rewardKobo
      };
    });

    const approvedKobo = entries
      .filter((e) => e.status === 'approved')
      .reduce((sum, e) => sum + e.rewardKobo, 0);

    const pendingKobo = entries
      .filter((e) => e.status === 'pending')
      .reduce((sum, e) => sum + e.rewardKobo, 0);

    return {
      approvedKobo,
      pendingKobo,
      entries
    };
  }

  page({
    file: 'wallet.html',
    role: 'student',
    async render(view, user) {
      view.innerHTML = `
        <div class="page-head">
          <div><h1>Wallet</h1><p class="muted">Loading your live reward balance from Supabase…</p></div>
          <span class="badge neutral">LIVE</span>
        </div>
        <section class="card">Loading wallet…</section>
      `;

      let summary;
      try {
        summary = await loadWalletData(user.id);
      } catch (err) {
        view.innerHTML = `
          <div class="page-head">
            <div><h1>Wallet</h1><p class="muted">Could not load wallet data.</p></div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card"><p class="small muted">${esc(err.message)}</p></section>
        `;
        toast(err.message, 'error');
        return;
      }

      view.innerHTML = `
        <div class="page-head">
          <div><h1>Wallet</h1><p class="muted">Track approved and pending task rewards in Naira (NGN).</p></div>
          <span class="badge neutral">LIVE</span>
        </div>
        <div class="columns">
          <section class="card balance">
            <div class="row between"><span>Approved balance</span><span class="badge neutral">NGN</span></div>
            <div class="amount">${esc(money(summary.approvedKobo))}</div>
            <div>Pending review: <strong>${esc(money(summary.pendingKobo))}</strong></div>
          </section>
          <section class="card">
            <h2>Withdrawals</h2>
            <button class="btn btn-block" type="button" disabled aria-describedby="why">Withdraw (coming soon)</button>
            <p class="small muted" id="why" style="margin:12px 0 0">Direct bank payouts are not enabled yet. Approved task rewards remain recorded in your balance.</p>
          </section>
        </div>
        <section class="card">
          <div class="row between">
            <h2>Transaction history</h2>
            <div class="filters" role="group" aria-label="Filter history">
              ${['all', 'pending', 'approved', 'rejected'].map((f) =>
                `<button type="button" class="chip" data-f="${f}" aria-pressed="${f === filter}">${f[0].toUpperCase() + f.slice(1)}</button>`
              ).join('')}
            </div>
          </div>
          <div id="history"></div>
        </section>
      `;

      const draw = () => {
        const rows = summary.entries.filter((t) => filter === 'all' || t.status === filter);
        $('#history', view).innerHTML = rows.length
          ? `<div class="table-wrap"><table class="responsive"><thead><tr><th>Date</th><th>Description</th><th>Type</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>${rows.map((t) => `
              <tr>
                <td data-label="Date">${date(t.date)}</td>
                <td data-label="Description">${esc(t.title)}</td>
                <td data-label="Type">${esc(t.type)}</td>
                <td data-label="Status">${badge(t.status)}</td>
                <td data-label="Amount" class="num"><span class="${t.status === 'rejected' ? 'struck' : ''}">${esc(money(t.rewardKobo))}</span></td>
              </tr>`).join('')}</tbody></table></div>`
          : empty(
              'Nothing here yet',
              filter === 'all' ? 'Your rewards will appear after you submit a task and it is reviewed.' : 'You have no ' + filter + ' entries.',
              '<a class="btn" href="tasks.html">Browse tasks</a>',
              '🧾'
            );
      };

      view.onclick = (e) => {
        const b = e.target.closest('[data-f]');
        if (!b) return;
        filter = b.dataset.f;
        view.querySelectorAll('[data-f]').forEach((c) => c.setAttribute('aria-pressed', c === b));
        draw();
      };

      draw();
    }
  });
})();