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

  function buildShareLink(code) {
    if (!code) return '';
    const url = new URL('signup.html', window.location.href);
    url.searchParams.set('ref', code);
    return url.toString();
  }

  async function loadReferralsData(userId) {
    const client = await EC.auth.getClient();

    const [profileRes, refsRes] = await Promise.all([
      client
        .from('profiles')
        .select('id,full_name,referral_code,referred_by')
        .eq('id', userId)
        .single(),

      client
        .from('referrals')
        .select('id,referrer_id,invitee_id,status,reward_kobo,created_at,verified_at')
        .eq('referrer_id', userId)
        .order('created_at', { ascending: false })
    ]);

    if (profileRes.error) throw new Error(profileRes.error.message);
    if (refsRes.error) throw new Error(refsRes.error.message);

    const profile = profileRes.data || {};
    const referrals = refsRes.data || [];

    const inviteeIds = [...new Set(referrals.map((r) => r.invitee_id).filter(Boolean))];
    let inviteeMap = new Map();

    if (inviteeIds.length > 0) {
      const inviteesRes = await client
        .from('profiles')
        .select('id,full_name,created_at')
        .in('id', inviteeIds);

      if (!inviteesRes.error && inviteesRes.data) {
        inviteeMap = new Map(inviteesRes.data.map((p) => [p.id, p]));
      }
    }

    let referrerName = '';
    if (profile.referred_by) {
      const refByRes = await client
        .from('profiles')
        .select('id,full_name,referral_code')
        .eq('id', profile.referred_by)
        .maybeSingle();

      if (!refByRes.error && refByRes.data) {
        referrerName = refByRes.data.full_name || refByRes.data.referral_code || 'Referred member';
      }
    }

    const items = referrals.map((r) => {
      const inv = inviteeMap.get(r.invitee_id);
      return {
        id: r.id,
        inviteeName: inv?.full_name || 'Student member',
        status: r.status || 'joined',
        rewardKobo: Number(r.reward_kobo || 0),
        createdAt: r.created_at,
        verifiedAt: r.verified_at
      };
    });

    const invitedCount = items.length;
    const verifiedItems = items.filter((i) => i.status === 'verified');
    const verifiedCount = verifiedItems.length;
    const earnedKobo = verifiedItems.reduce((sum, i) => sum + i.rewardKobo, 0);

    return {
      referralCode: profile.referral_code || '',
      referredBy: profile.referred_by || null,
      referrerName,
      items,
      invitedCount,
      verifiedCount,
      earnedKobo
    };
  }

  page({
    file: 'referrals.html',
    role: 'student',
    async render(view, user) {
      document.title = 'Referral centre · EarnCircle';

      view.innerHTML = `
        <div class="page-head">
          <div><h1>Referral centre</h1><p class="muted">Loading your live referral code and rewards from Supabase…</p></div>
          <span class="badge neutral">LIVE</span>
        </div>
        <section class="card">Loading referrals…</section>
      `;

      let data;
      try {
        data = await loadReferralsData(user.id);
      } catch (err) {
        view.innerHTML = `
          <div class="page-head">
            <div><h1>Referral centre</h1><p class="muted">Could not load referral data.</p></div>
            <span class="badge neutral">LIVE</span>
          </div>
          <section class="card"><p class="small muted">${esc(err.message)}</p></section>
        `;
        toast(err.message, 'error');
        return;
      }

      const shareLink = buildShareLink(data.referralCode);

      view.innerHTML = `
        <div class="page-head">
          <div><h1>Referral centre</h1><p class="muted">Share your referral code and earn when invited students get approved.</p></div>
          <span class="badge neutral">LIVE</span>
        </div>

        <section class="stats" aria-label="Referral summary">
          <div class="card stat accent">
            <span class="label">Invited</span>
            <span class="value" style="font-size:1.3rem">${num(data.invitedCount)}</span>
            <span class="unit">STUDENTS</span>
          </div>
          <div class="card stat">
            <span class="label">Verified</span>
            <span class="value" style="font-size:1.3rem">${num(data.verifiedCount)}</span>
            <span class="unit">APPROVED</span>
          </div>
          <div class="card stat warn">
            <span class="label">Referral earned</span>
            <span class="value" style="font-size:1.3rem">${esc(money(data.earnedKobo))}</span>
            <span class="unit">VERIFIED</span>
          </div>
        </section>

        <div class="columns">
          <div class="stackv">
            <section class="card">
              <h2>Your referral code &amp; link</h2>
              ${data.referralCode
                ? `
                  <p class="small muted">Share this code or link with classmates signing up for EarnCircle.</p>
                  <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">
                    <input type="text" class="input" readonly value="${esc(data.referralCode)}" aria-label="Your referral code" style="max-width:220px;font-weight:700">
                    <button type="button" class="btn" id="copy-code-btn">Copy code</button>
                  </div>
                  ${shareLink
                    ? `
                      <label class="small muted" for="referral-link-input">Invite link</label>
                      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
                        <input id="referral-link-input" type="text" class="input" readonly value="${esc(shareLink)}" style="flex:1;min-width:200px">
                        <button type="button" class="btn btn-ghost" id="copy-link-btn">Copy link</button>
                      </div>
                    `
                    : ''
                  }
                `
                : `<p class="small muted">No referral code assigned to your profile yet.</p>`
              }
            </section>

            <section class="card">
              <h2>Claim a referral code</h2>
              ${data.referredBy
                ? `<p class="small muted">Referral already applied to your account${data.referrerName ? ` (invited by <strong>${esc(data.referrerName)}</strong>)` : ''}.</p>`
                : `
                  <p class="small muted">Invited by another student? Enter their referral code below.</p>
                  <form id="claim-referral-form" class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
                    <input id="claim-code-input" type="text" class="input" placeholder="e.g. EARN123" maxlength="32" style="max-width:220px;text-transform:uppercase" required>
                    <button type="submit" class="btn" id="claim-code-btn">Apply code</button>
                  </form>
                `
              }
            </section>
          </div>

          <div class="stackv">
            <section class="card">
              <div class="section-h"><h2>Your referrals</h2><span class="small muted">${num(data.items.length)} total</span></div>
              ${data.items.length
                ? `<ul class="list">${data.items.map((item) => `
                    <li>
                      <div class="lead">
                        <div class="main">
                          <strong>${esc(item.inviteeName)}</strong>
                          <div class="small muted">Joined ${date(item.createdAt)}${item.verifiedAt ? ` · Verified ${date(item.verifiedAt)}` : ''}</div>
                        </div>
                      </div>
                      <div class="side">
                        <span class="amt">${esc(money(item.rewardKobo))}</span>
                        ${badge(item.status === 'verified' ? 'approved' : 'pending')}
                      </div>
                    </li>
                  `).join('')}</ul>`
                : empty('No referrals yet', 'Share your referral code with classmates to start tracking signups and rewards.')
              }
            </section>

            <section class="card">
              <h2>How referral rewards work</h2>
              <p class="small muted">1. Share your referral code or invite link with a classmate.</p>
              <p class="small muted">2. They sign up and claim your referral code (status starts as joined).</p>
              <p class="small muted">3. Once their task submission is approved, the referral moves to verified.</p>
            </section>
          </div>
        </div>
      `;

      const copyCodeBtn = view.querySelector('#copy-code-btn');
      if (copyCodeBtn && data.referralCode) {
        copyCodeBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(data.referralCode);
            toast('Referral code copied');
          } catch {
            toast('Could not copy code automatically', 'error');
          }
        });
      }

      const copyLinkBtn = view.querySelector('#copy-link-btn');
      if (copyLinkBtn && shareLink) {
        copyLinkBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(shareLink);
            toast('Invite link copied');
          } catch {
            toast('Could not copy link automatically', 'error');
          }
        });
      }

      const claimForm = view.querySelector('#claim-referral-form');
      if (claimForm) {
        claimForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const input = view.querySelector('#claim-code-input');
          const submitBtn = view.querySelector('#claim-code-btn');
          const code = (input?.value || '').trim().toUpperCase();

          if (!code) {
            toast('Enter a referral code first', 'error');
            return;
          }

          if (submitBtn) submitBtn.disabled = true;
          try {
            const client = await EC.auth.getClient();
            const { error } = await client.rpc('claim_referral_code', { p_code: code });
            if (error) throw new Error(error.message);

            toast('Referral code claimed');
            await render(view, user);
          } catch (err) {
            toast(err.message || 'Could not claim referral code', 'error');
            if (submitBtn) submitBtn.disabled = false;
          }
        });
      }
    }
  });
})();