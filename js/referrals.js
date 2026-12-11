(function () {
  const { esc, empty, page } = EC.ui;

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  page({
    file: 'referrals.html',
    role: 'student',
    render(view) {
      view.innerHTML = `
        <div class="page-head">
          <div><h1>Referral centre</h1><p class="muted">Invite friends to join EarnCircle and complete tasks.</p></div>
          <span class="badge neutral">LIVE</span>
        </div>

        ${empty(
          'Referral tracking not enabled yet',
          'Referral links and verified referral rewards will appear here once referral tracking is connected in Supabase.',
          '<a class="btn" href="dashboard.html">Back to dashboard</a>',
          '🤝'
        )}

        <section class="card" style="margin-top:16px">
          <h2>How referral rewards work</h2>
          <ol class="numbered">
            <li><strong>Share your link.</strong> A friend registers for an EarnCircle account.</li>
            <li><strong>They complete qualifying activity.</strong> Their task submission is reviewed and approved.</li>
            <li><strong>Reward is recorded.</strong> Qualifying referral rewards (${esc(money(0))} configured until referral rules are added) are tracked on your account.</li>
          </ol>
        </section>
      `;
    }
  });
})();