(function () {
  const { $, esc, num, demo, date, badge, empty, page } = EC.ui;
  let filter = 'all';

  page({
    file: 'wallet.html', role: 'student',
    render(view, user) {
      const s = EC.store.summaryFor(user.id);
      view.innerHTML = `
        <div class="page-head"><div><h1>Wallet</h1><p class="muted">A record of your sample rewards.</p></div><span class="badge demo">DEMO</span></div>
        <div class="columns">
          <section class="card balance"><div class="row between"><span>Approved balance</span><span class="badge demo">DEMO</span></div>
            <div class="amount">${num(s.approved)}<small>DEMO CREDITS</small></div>
            <div>Pending balance: <strong>${demo(s.pending)}</strong></div></section>
          <section class="card"><h2>Withdrawals</h2>
            <button class="btn btn-block" type="button" disabled aria-describedby="why">Withdraw (unavailable)</button>
            <p class="small muted" id="why" style="margin:12px 0 0">Real payouts are not available in this prototype. DEMO credits have no monetary value and cannot be withdrawn, transferred or redeemed.</p></section>
        </div>
        <section class="card"><div class="row between"><h2>Transaction history</h2>
          <div class="filters" role="group" aria-label="Filter history">${['all', 'pending', 'approved', 'rejected'].map((f) => `<button type="button" class="chip" data-f="${f}" aria-pressed="${f === filter}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div></div>
          <div id="history"></div></section>`;
      const draw = () => {
        const rows = s.transactions.filter((t) => filter === 'all' || t.status === filter);
        $('#history', view).innerHTML = rows.length ? `<div class="table-wrap"><table class="responsive"><thead><tr><th>Date</th><th>Description</th><th>Type</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>${rows.map((t) => `
          <tr><td data-label="Date">${date(t.date)}</td><td data-label="Description">${esc(t.title)}</td><td data-label="Type">${t.type}</td><td data-label="Status">${badge(t.status)}</td><td data-label="Amount" class="num"><span class="${t.status === 'rejected' ? 'struck' : ''}">${demo(t.reward)}</span></td></tr>`).join('')}</tbody></table></div>`
          : empty('Nothing here yet', filter === 'all' ? 'Your demo rewards will appear after you submit a task.' : 'You have no ' + filter + ' entries.', '<a class="btn" href="tasks.html">Browse tasks</a>', '🧾');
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
