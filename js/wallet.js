(function () {
  const { $, esc, date, badge, empty, formError, toast, page } = EC.ui;
  let filter = 'all';
  let editingBank = false;

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  function getLagosWindowStatus() {
    const dayName = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Lagos',
      weekday: 'long'
    }).format(new Date());

    const isOpen = dayName === 'Thursday' || dayName === 'Friday';
    return { isOpen, dayName };
  }

  function renderWithdrawRulesBox(dayName, isOpen) {
    return `
      <div class="notice" style="margin:12px 0">
        <strong>Before you withdraw</strong>
        <ul class="small" style="margin:6px 0 0;padding-left:18px">
          <li><strong>Minimum:</strong> ₦100.00 per withdrawal request.</li>
          <li><strong>Payout window:</strong> Thursdays &amp; Fridays (Lagos time)${!isOpen ? ` — today is ${esc(dayName)}` : ''}.</li>
          <li><strong>Account details:</strong> double-check your 10-digit NUBAN account number and name before submitting.</li>
        </ul>
      </div>
    `;
  }

  async function loadWalletData(userId) {
    const client = await EC.auth.getClient();

    const [subsRes, tasksRes, profileRes, availRes, wdRes, refsRes] = await Promise.all([
      client
        .from('task_submissions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),

      client
        .from('campaign_tasks')
        .select('id,title,reward_kobo'),

      client
        .from('profiles')
        .select('payout_bank_name,payout_account_number,payout_account_name')
        .eq('id', userId)
        .single(),

      client.rpc('user_available_balance_kobo', { p_user_id: userId }),

      client
        .from('withdrawals')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),

      client
        .from('referrals')
        .select('id,invitee_id,status,reward_kobo,created_at,verified_at')
        .eq('referrer_id', userId)
        .order('created_at', { ascending: false })
    ]);

    if (subsRes.error) throw new Error(subsRes.error.message);
    if (tasksRes.error) throw new Error(tasksRes.error.message);
    if (refsRes.error) throw new Error(refsRes.error.message);

    const taskMap = new Map((tasksRes.data || []).map((t) => [t.id, t]));

    const referrals = refsRes.data || [];
    const inviteeIds = [...new Set(referrals.map((r) => r.invitee_id).filter(Boolean))];
    let inviteeMap = new Map();

    if (inviteeIds.length > 0) {
      const inviteesRes = await client
        .from('profiles')
        .select('id,full_name')
        .in('id', inviteeIds);

      if (!inviteesRes.error && inviteesRes.data) {
        inviteeMap = new Map(inviteesRes.data.map((p) => [p.id, p]));
      }
    }

    const taskEntries = (subsRes.data || []).map((s) => {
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

    const referralEntries = referrals.map((r) => {
      const inv = inviteeMap.get(r.invitee_id);
      const isVerified = r.status === 'verified';
      return {
        id: `ref-${r.id}`,
        date: r.verified_at || r.created_at,
        title: `Referral bonus · ${inv?.full_name || 'Invited student'}`,
        type: 'Referral reward',
        status: isVerified ? 'approved' : 'pending',
        rewardKobo: Number(r.reward_kobo || 0)
      };
    });

    const withdrawalEntries = (wdRes.data || []).map((w) => ({
      id: w.id,
      date: w.reviewed_at || w.created_at,
      title: `Withdrawal · ${w.bank_name} (${w.account_number})${w.payment_reference ? ' · Ref: ' + w.payment_reference : ''}`,
      type: 'Payout',
      status: w.status || 'pending',
      rewardKobo: Number(w.amount_kobo || 0)
    }));

    const entries = [...taskEntries, ...referralEntries, ...withdrawalEntries].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    const taskApprovedKobo = taskEntries
      .filter((e) => e.status === 'approved')
      .reduce((sum, e) => sum + e.rewardKobo, 0);

    const referralApprovedKobo = referrals
      .filter((r) => r.status === 'verified')
      .reduce((sum, r) => sum + Number(r.reward_kobo || 0), 0);

    const approvedKobo = taskApprovedKobo + referralApprovedKobo;

    const pendingKobo = taskEntries
      .filter((e) => e.status === 'pending')
      .reduce((sum, e) => sum + e.rewardKobo, 0);

    const availableKobo = availRes.error
      ? approvedKobo
      : Number(availRes.data ?? approvedKobo);

    return {
      availableKobo,
      approvedKobo,
      referralApprovedKobo,
      pendingKobo,
      profile: profileRes.data || {},
      entries
    };
  }

  page({
    file: 'wallet.html',
    role: 'student',
    async render(view, user) {
      async function refresh() {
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

        const win = getLagosWindowStatus();
        const savedBank = summary.profile.payout_bank_name || '';
        const savedAcct = summary.profile.payout_account_number || '';
        const savedName = summary.profile.payout_account_name || '';
        const hasSavedBank = Boolean(savedBank && savedAcct && savedName);
        const showBankInputs = !hasSavedBank || editingBank;

        view.innerHTML = `
          <div class="page-head">
            <div><h1>Wallet</h1><p class="muted">Track approved and pending task and referral rewards in Naira (NGN).</p></div>
            <span class="badge neutral">LIVE</span>
          </div>
          <div class="columns">
            <section class="card balance">
              <div class="row between"><span>Available balance</span><span class="badge neutral">NGN</span></div>
              <div class="amount">${esc(money(summary.availableKobo))}</div>
              <div class="small">
                Total earned: <strong>${esc(money(summary.approvedKobo))}</strong> ·
                Referrals: <strong>${esc(money(summary.referralApprovedKobo))}</strong> ·
                In review: <strong>${esc(money(summary.pendingKobo))}</strong>
              </div>
            </section>

            <section class="card">
              <div class="row between">
                <h2 style="margin:0">Withdrawals</h2>
                <span class="badge ${win.isOpen ? '' : 'neutral'}">${win.isOpen ? 'Window Open' : 'Thu & Fri Only'}</span>
              </div>

              ${!win.isOpen ? `
                ${renderWithdrawRulesBox(win.dayName, false)}
              ` : `
                <form id="withdraw-form" novalidate>
                  <div class="form-error" role="alert" hidden></div>

                  ${!showBankInputs ? `
                    <div class="notice" style="margin:12px 0">
                      <div class="row between">
                        <div>
                          <strong>${esc(savedBank)}</strong>
                          <div class="small muted">${esc(savedAcct)} · ${esc(savedName)}</div>
                        </div>
                        <button type="button" class="btn btn-sm btn-ghost" id="change-bank-btn">Change</button>
                      </div>
                    </div>
                  ` : `
                    <label class="field">
                      <span>Bank name</span>
                      <input name="bankName" maxlength="80" required value="${esc(savedBank)}" placeholder="e.g. OPay, PalmPay, GTBank, Kuda">
                    </label>
                    <label class="field">
                      <span>10-digit account number</span>
                      <input name="accountNumber" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required value="${esc(savedAcct)}" placeholder="0123456789">
                    </label>
                    <label class="field">
                      <span>Account name</span>
                      <input name="accountName" maxlength="120" required value="${esc(savedName)}" placeholder="Full name on bank account">
                    </label>
                  `}

                  <label class="field">
                    <span>Amount to withdraw (NGN)</span>
                    <input name="amount" type="number" min="100" step="0.01" inputmode="decimal" required placeholder="e.g. 1000">
                    <span class="hint">Available: ${esc(money(summary.availableKobo))}</span>
                  </label>

                  ${renderWithdrawRulesBox(win.dayName, true)}

                  <button class="btn btn-block" type="submit" ${summary.availableKobo < 10000 ? 'disabled' : ''}>
                    ${summary.availableKobo < 10000 ? 'Minimum ₦100 required' : 'Request withdrawal'}
                  </button>
                </form>
              `}
            </section>
          </div>

          <section class="card">
            <div class="row between">
              <h2>Transaction & payout history</h2>
              <div class="filters" role="group" aria-label="Filter history">
                ${['all', 'pending', 'approved', 'paid', 'rejected'].map((f) =>
                  `<button type="button" class="chip" data-f="${f}" aria-pressed="${f === filter}">${f[0].toUpperCase() + f.slice(1)}</button>`
                ).join('')}
              </div>
            </div>
            <div id="history"></div>
          </section>
        `;

        const drawHistory = () => {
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
                filter === 'all' ? 'Your rewards and payouts will appear here.' : 'You have no ' + filter + ' entries.',
                '<a class="btn" href="tasks.html">Browse tasks</a>',
                '🧾'
              );
        };

        drawHistory();

        const changeBtn = $('#change-bank-btn', view);
        if (changeBtn) {
          changeBtn.addEventListener('click', () => {
            editingBank = true;
            refresh();
          });
        }

        const wdForm = $('#withdraw-form', view);
        if (wdForm) {
          wdForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            formError(wdForm, '');

            const btn = $('[type=submit]', wdForm);
            if (btn) {
              btn.disabled = true;
              btn.textContent = 'Submitting…';
            }

            try {
              const amountNgn = Number(wdForm.elements.amount.value);
              if (!Number.isFinite(amountNgn) || amountNgn < 100) {
                throw new Error('Minimum withdrawal is ₦100.00.');
              }
              const amountKobo = Math.round(amountNgn * 100);
              if (amountKobo > summary.availableKobo) {
                throw new Error('Amount exceeds your available balance.');
              }

              const bankName = showBankInputs ? wdForm.elements.bankName.value.trim() : savedBank;
              const accountNumber = showBankInputs ? wdForm.elements.accountNumber.value.trim() : savedAcct;
              const accountName = showBankInputs ? wdForm.elements.accountName.value.trim() : savedName;

              if (!bankName || !/^[0-9]{10}$/.test(accountNumber) || !accountName) {
                throw new Error('Enter a valid bank name, 10-digit account number, and account name.');
              }

              const client = await EC.auth.getClient();
              const { error } = await client.rpc('request_withdrawal', {
                p_amount_kobo: amountKobo,
                p_bank_name: bankName,
                p_account_number: accountNumber,
                p_account_name: accountName
              });

              if (error) throw new Error(error.message);

              editingBank = false;
              toast('Withdrawal requested! Your payout will be reviewed shortly.');
              await refresh();
            } catch (err) {
              formError(wdForm, err.message);
              if (btn) {
                btn.disabled = false;
                btn.textContent = 'Request withdrawal';
              }
            }
          });
        }

        view.onclick = (e) => {
          const b = e.target.closest('[data-f]');
          if (!b) return;
          filter = b.dataset.f;
          view.querySelectorAll('[data-f]').forEach((c) => c.setAttribute('aria-pressed', c === b));
          drawHistory();
        };
      }

      await refresh();
    }
  });
})();