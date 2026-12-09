(function () {
  const { $, esc, num, demo, date, badge, toast, empty, page } = EC.ui;

  async function copy(input) {
    try { await navigator.clipboard.writeText(input.value); return true; }
    catch (e) {
      input.focus(); input.select();
      try { return document.execCommand('copy'); } catch (err) { return false; }
    }
  }

  page({
    file: 'referrals.html', role: 'student',
    render(view, user) {
      if (!user.refCode) {
        view.innerHTML = `<div class="page-head"><div><h1>Referral centre</h1><p class="muted">Invite friends to try sample activities.</p></div><span class="badge demo">DEMO</span></div>
          ${empty('Referral links are coming soon', 'Referral codes and tracking are added in the next backend milestone. Nothing is lost: your account is ready for them.', '<a class="btn" href="dashboard.html">Back to dashboard</a>', '🤝')}`;
        return;
      }
      const s = EC.store.summaryFor(user.id);
      const list = EC.store.referralsFor(user.id);
      const reviewing = list.filter((r) => r.status === 'in_review').length;
      const reward = EC.CONFIG.REFERRAL_REWARD;
      const link = new URL('signup.html?ref=' + encodeURIComponent(user.refCode), location.href).href;
      const canShare = typeof navigator.share === 'function';
      const stat = (label, value, unit, cls = '') => `<div class="card stat ${cls}"><span class="label">${label}</span><span class="value">${num(value)}</span><span class="unit">${unit}</span></div>`;
      view.innerHTML = `
        <div class="page-head"><div><h1>Referral centre</h1><p class="muted">Invite friends to try sample activities.</p></div><span class="badge demo">DEMO</span></div>
        <section class="card invite"><h2>Your referral link</h2>
          <p class="small" style="margin:0">Your demo code is <span class="code-pill">${esc(user.refCode)}</span>. In this prototype the link only works in this browser.</p>
          <div class="linkbox"><input id="ref-link" readonly aria-label="Referral link" value="${esc(link)}"><button class="btn" type="button" id="copy">Copy link</button></div>
          ${canShare ? '<div class="btn-row" style="margin-top:10px"><button class="btn btn-ghost" type="button" id="share">Share with friends</button></div>' : ''}
          <p class="small" id="copy-status" aria-live="polite" style="margin:10px 0 0;min-height:1.4em"></p>
        </section>
        <section class="stats" aria-label="Referral statistics">
          ${stat('Total referrals', list.length, 'FRIENDS JOINED')}
          ${stat('Successful referrals', s.referralVerified, 'VERIFIED', 'accent')}
          ${stat('Pending earnings', reviewing * reward, 'DEMO · IN REVIEW', 'warn')}
          ${stat('Referral earnings', s.referralEarned, 'DEMO · APPROVED', 'accent')}
        </section>
        <div class="columns">
          <section class="card"><h2>Referral history</h2>
            ${list.length ? `<ul class="list">${list.map((r) => `<li><div class="lead"><span class="dot-ico" aria-hidden="true">${esc(r.name.charAt(0).toUpperCase())}</span><div class="main"><strong>${esc(r.name)}</strong><div class="small muted">Joined ${date(r.joinedAt)}</div></div></div><div class="side">${r.status === 'joined' ? '<span class="amt muted">No reward yet</span>' : `<span class="amt">${demo(r.reward)}</span>`}${badge(r.status)}</div></li>`).join('')}</ul>`
              : empty('No referrals yet', 'Copy your link, log out and sign up a second demo student to see one appear.', '', '🤝')}
          </section>
          <section class="card"><h2>How referral rewards qualify</h2>
            <ol class="numbered"><li><strong>Share your link.</strong> A friend signs up with it. Signing up alone earns nothing.</li><li><strong>They complete a task.</strong> The referral shows as <em>In review</em>.</li><li><strong>An admin verifies it.</strong> Only then is a one-time ${demo(reward)} reward approved.</li></ol>
            <div class="notice warn">Referral rewards require verified qualifying activity. Self-referrals and duplicate accounts do not qualify under the programme rules. All rewards here are DEMO only.</div>
          </section>
        </div>`;
      const say = (ok, good, bad) => { const msg = ok ? good : bad; $('#copy-status', view).textContent = msg; toast(msg, ok ? 'ok' : 'error'); };
      $('#copy', view).addEventListener('click', async () => say(await copy($('#ref-link', view)), 'Link copied to clipboard.', 'Copying was blocked. The link is selected, so copy it manually.'));
      const share = $('#share', view);
      if (share) share.addEventListener('click', async () => {
        try { await navigator.share({ title: 'EarnCircle (demo)', text: 'Try the EarnCircle prototype with my link.', url: link }); }
        catch (e) { if (e.name !== 'AbortError') say(false, '', 'Sharing is unavailable. Use Copy link instead.'); }
      });
    }
  });
})();
