/* Login and sign-up screens. Works with real Supabase auth, or the local store when Supabase is not configured. */
(function () {
  const { $, formError } = EC.ui;
  const params = new URLSearchParams(location.search);
  // Supabase removes the URL hash after reading it, so remember now whether this is a password-recovery link.
  const isRecoveryLink = /type=recovery/.test(location.hash);
  const STUDENT_PAGES = ['dashboard.html', 'tasks.html', 'referrals.html', 'wallet.html'];
  const real = EC.auth.mode === 'supabase';

  const modeName = real ? 'real' : 'demo';
  document.querySelectorAll('[data-mode]').forEach((el) => { el.hidden = el.dataset.mode !== modeName; });

  function go(user) {
    const next = params.get('next');
    location.href = user.role === 'admin' ? 'admin.html' : (STUDENT_PAGES.includes(next) ? next : 'dashboard.html');
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Please wait…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  function note(el, text, tone) {
    el.className = 'notice' + (tone ? ' ' + tone : ''); el.textContent = text; el.hidden = !text;
  }

  /* ------------------------- log in ------------------------- */
  const login = $('#login-form');
  if (login) {
    const f = login.elements, notice = $('#login-notice'), resendBox = $('#resend-box');
    const forgot = $('#forgot-form'), recovery = $('#recovery-form');
    const showRecovery = () => {
      login.hidden = true; forgot.hidden = true; resendBox.hidden = true; recovery.hidden = false;
      // Old login notices (resend, reset confirmation) do not belong to recovery.
      notice.hidden = true;
      document.querySelectorAll('[data-mode="real"], [data-mode="demo"]').forEach((el) => { if (!recovery.contains(el)) el.hidden = true; });
      // The page header and create-account link belong to the login state, not recovery.
      const head = document.querySelector('.auth-head');
      if (head) head.hidden = true;
      document.querySelectorAll('.auth-switch').forEach((el) => { el.hidden = true; });
      $('h1').textContent = 'Reset your password';
      document.title = 'Reset your password · EarnCircle';
    };

    if (real) {
      EC.auth.onRecovery = showRecovery;
      EC.auth.init().then((user) => {
        if (isRecoveryLink || EC.auth.recovering) return showRecovery();
        if (user) {
          if (params.get('confirmed')) note(notice, 'Email confirmed. Taking you to your dashboard…');
          setTimeout(() => go(user), params.get('confirmed') ? 900 : 0);
        } else if (params.get('confirmed')) note(notice, 'Email confirmed. You can log in now.');
      }).catch((e) => formError(login, e.message));
    } else {
      document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => {
        try { formError(login, ''); go(EC.store.login(b.dataset.demo)); } catch (e) { formError(login, e.message); }
      }));
    }

    login.addEventListener('submit', async (e) => {
      e.preventDefault();
      formError(login, ''); resendBox.hidden = true;
      const btn = login.querySelector('[type=submit]');
      try {
        if (!real) return go(EC.store.login(f.email.value));
        busy(btn, true, 'Logging in…');
        go(await EC.auth.signIn(f.email.value, f.password.value));
      } catch (err) {
        busy(btn, false);
        formError(login, err.message);
        if (err.code === 'unconfirmed') resendBox.hidden = false;
      }
    });

    $('#resend').addEventListener('click', async (e) => {
      try {
        busy(e.target, true, 'Sending…');
        await EC.auth.resendConfirmation(f.email.value);
        note(notice, 'If that address is waiting for confirmation, a new email is on its way.');
      } catch (err) { formError(login, err.message); }
      busy(e.target, false);
    });

    const head = document.querySelector('.auth-head');
    const switchLinks = () => document.querySelectorAll('.auth-switch');
    const showLoginView = () => {
      login.hidden = false;
      if (head) head.hidden = false;
      switchLinks().forEach((el) => { el.hidden = false; });
      document.title = 'Log in · EarnCircle';
    };
    $('#forgot').addEventListener('click', () => {
      login.hidden = true;
      if (head) head.hidden = true;
      // A focused task: reset the password, or cancel. The signup link is noise.
      switchLinks().forEach((el) => { el.hidden = true; });
      forgot.hidden = false;
      forgot.elements.email.value = f.email.value;
      forgot.elements.email.focus();
      document.title = 'Reset your password · EarnCircle';
    });
    $('#forgot-cancel').addEventListener('click', () => {
      forgot.hidden = true;
      showLoginView();
      $('#forgot').focus();
    });
    forgot.addEventListener('submit', async (e) => {
      e.preventDefault();
      formError(forgot, '');
      const btn = forgot.querySelector('[type=submit]');
      try {
        busy(btn, true, 'Sending…');
        await EC.auth.requestPasswordReset(forgot.elements.email.value);
        forgot.hidden = true;
        showLoginView();
        note(notice, 'If that email has an account, a password reset link is on its way.');
      } catch (err) { formError(forgot, err.message); }
      busy(btn, false);
    });

    recovery.addEventListener('submit', async (e) => {
      e.preventDefault();
      formError(recovery, '');
      const r = recovery.elements, btn = recovery.querySelector('[type=submit]');
      if (r.password.value !== r.confirm.value) return formError(recovery, 'The two passwords do not match.');
      try {
        busy(btn, true, 'Saving…');
        await EC.auth.updatePassword(r.password.value);
        await EC.auth.signOut();
        location.href = 'login.html?reset=1';
      } catch (err) { busy(btn, false); formError(recovery, err.message); }
    });
    if (params.get('reset')) note(notice, 'Password updated. Log in with your new password.');
  }

  /* ------------------------- sign up ------------------------- */
  const signup = $('#signup-form');
  if (signup) {
    const f = signup.elements;
    const refParam = (params.get('ref') || '').trim().slice(0, 32).toUpperCase();
    if (refParam && f.referralCode) {
      f.referralCode.value = refParam;
      const refNote = $('#ref-note');
      if (refNote) refNote.hidden = false;
    }

    if (real) {
      const max = new Date(); max.setFullYear(max.getFullYear() - 18);
      f.dateOfBirth.max = max.toISOString().slice(0, 10);
      EC.auth.init().then((user) => { if (user) go(user); }).catch((e) => formError(signup, e.message));
    }

    signup.addEventListener('submit', async (e) => {
      e.preventDefault();
      formError(signup, '');
      const btn = signup.querySelector('[type=submit]');
      const referralCode = (f.referralCode ? f.referralCode.value : '').trim().toUpperCase();
      try {
        if (!real) {
          if (!f.agree.checked) throw new Error('Please accept the terms to continue.');
          return go(EC.store.register({ name: f.fullName.value, email: f.email.value, refCode: referralCode }));
        }
        if (f.password.value !== f.confirm.value) throw new Error('The two passwords do not match.');
        busy(btn, true, 'Creating account…');
        const result = await EC.auth.signUp({
          fullName: f.fullName.value,
          email: f.email.value,
          password: f.password.value,
          dateOfBirth: f.dateOfBirth.value,
          accepted: f.agree.checked,
          referralCode
        });
        if (result.status === 'signed_in') return go(result.user);
        $('#done-email').textContent = result.email;
        $('#signup-main').hidden = true; $('#signup-done').hidden = false;
      } catch (err) { busy(btn, false); formError(signup, err.message); }
    });

    const again = $('#resend-signup');
    if (again) again.addEventListener('click', async () => {
      const n = $('#done-notice');
      try {
        busy(again, true, 'Sending…');
        await EC.auth.resendConfirmation(f.email.value);
        note(n, 'If that address is waiting for confirmation, a new email is on its way.');
      } catch (err) { note(n, err.message, 'error'); }
      busy(again, false);
    });
  }

  const resetBtn = $('#reset-demo');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (confirm('Clear local browser cache for this site? This does not affect your Supabase account.')) {
        EC.store.reset();
        location.href = location.pathname;
      }
    });
  }
})();