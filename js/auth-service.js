/*
 * Authentication service.
 *   • Real mode (Supabase configured): email + password with email confirmation.
 *   • Demo mode (no config): falls back to the local demo store, exactly as before.
 * Only the public (anon) key is ever used in the browser.
 */
(function () {
  const cfg = window.EC_CONFIG || {};
  const real = !!(cfg.SUPABASE_URL || cfg.SUPABASE_ANON_KEY);
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  const PASSWORD_HELP = 'Use at least 8 characters, including a lowercase letter, an uppercase letter and a number.';

  let client = null, initPromise = null, user = null;

  /* ---------- configuration safety ---------- */
  function checkConfig() {
    const url = String(cfg.SUPABASE_URL || ''), key = String(cfg.SUPABASE_ANON_KEY || '');
    if (!url || !key) throw new Error('Supabase is only partly configured. Fill in both SUPABASE_URL and SUPABASE_ANON_KEY in js/config.js, or clear both to use demo mode.');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
      throw new Error('SUPABASE_URL does not look like a Supabase project address.');
    if (/^sb_secret_/i.test(key)) throw new Error('A secret key was found in js/config.js. Remove it and use the public (publishable/anon) key instead.');
    const parts = key.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.role === 'service_role') throw new Error('SERVICE_ROLE');
      } catch (e) {
        if (e.message === 'SERVICE_ROLE') throw new Error('A service_role key was found in js/config.js. Remove it immediately, rotate it in Supabase, and use the anon key instead.');
      }
    }
  }

  function loadSdk() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SDK_URL; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => (window.supabase && window.supabase.createClient ? resolve() : reject(new Error('The sign-in library loaded incorrectly.')));
      s.onerror = () => reject(new Error('Could not load the sign-in library. Check your internet connection and try again.'));
      document.head.appendChild(s);
    });
  }

  /* ---------- helpers ---------- */
  const clean = (v) => String(v == null ? '' : v).trim();
  function announce(event, account) {
    // Presentation-only notification so the theme controller and other UI can
    // react to the real auth state without duplicating authentication logic.
    document.dispatchEvent(new CustomEvent('ec:authchange', {
      detail: { event: event, user: account || null }
    }));
  }
  const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  function passwordProblem(p) {
    if (typeof p !== 'string' || p.length < 8 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/[0-9]/.test(p)) return PASSWORD_HELP;
    if (p.length > 72) return 'Passwords can be at most 72 characters.';
    return '';
  }
  function isAdult(dob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
    const d = new Date(dob + 'T00:00:00');
    if (isNaN(d)) return false;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setFullYear(cutoff.getFullYear() - 18);
    return d >= new Date('1900-01-01T00:00:00') && d <= cutoff;
  }
  function fail(message, code) {
    const e = new Error(message);
    e.code = code || '';
    return e;
  }
  function mapError(err, context) {
    const code = err && (err.code || '');
    const msg = (err && err.message) || '';
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return fail('Incorrect email or password.', 'invalid_credentials');
    if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return fail('Please confirm your email first. Check your inbox for the confirmation link.', 'unconfirmed');
    if (code === 'weak_password') return fail(PASSWORD_HELP, 'weak_password');
    if (/rate limit|too many/i.test(msg) || /rate_limit/.test(code)) return fail('Too many attempts. Please wait a few minutes and try again.', 'rate_limited');
    if (code === 'signup_disabled') return fail('Sign-ups are currently closed.', 'signup_disabled');
    if (context === 'signup') return fail('We could not create your account. Check your details and try again. You must be 18 or older.', 'signup_failed');
    if (/network|fetch/i.test(msg)) return fail('Network problem. Check your connection and try again.', 'network');
    return fail('Something went wrong. Please try again.', 'unknown');
  }

  /* ---------- user loading ---------- */
  async function loadUser(session) {
    const uid = session.user.id;
    const [p, r] = await Promise.all([
      client.from('profiles').select('id, full_name, status, email_verified_at, created_at').eq('id', uid).maybeSingle(),
      client.from('user_roles').select('role').eq('user_id', uid)
    ]);
    if (p.error || r.error) throw new Error('Could not load your profile. Please try again.');
    if (!p.data) throw new Error('Your account has no profile yet. Please contact support.');
    if (p.data.status === 'suspended') {
      await client.auth.signOut();
      user = null;
      throw fail('This account is suspended.', 'suspended');
    }
    const roles = (r.data || []).map((x) => x.role);
    user = {
      id: uid,
      role: roles.includes('admin') ? 'admin' : 'student',
      name: p.data.full_name,
      email: session.user.email,
      emailVerified: !!p.data.email_verified_at,
      refCode: null,
      joined: p.data.created_at
    };
    announce('SIGNED_IN', user);
    return user;
  }

  /* ---------- public API ---------- */
  const api = {
    mode: real ? 'supabase' : 'demo',
    passwordHelp: PASSWORD_HELP,
    recovering: false,
    onRecovery: null,
    get user() { return user; },

    // Provides the existing authenticated Supabase client to authorized app modules.
    async getClient() {
      if (!real) throw new Error('Supabase backend is not configured.');
      await api.init();
      return client;
    },

    validate: { email: validEmail, password: passwordProblem, adult: isAdult },

    /** Resolves to the signed-in user, or null. Safe to call many times. */
    init() {
      if (!real) return Promise.resolve(null);
      if (!initPromise) {
        initPromise = (async () => {
          checkConfig();
          await loadSdk();
          client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
          });
          client.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
              api.recovering = true;
              if (api.onRecovery) api.onRecovery();
            }
            if (event === 'SIGNED_OUT') {
              user = null;
              announce('SIGNED_OUT', null);
            }
            if (event === 'TOKEN_REFRESHED' && session) {
              announce('TOKEN_REFRESHED', user);
            }
          });
          const { data, error } = await client.auth.getSession();
          if (error) throw new Error('Could not check your sign-in status.');
          return data.session ? loadUser(data.session) : null;
        })();
        initPromise.catch(() => { initPromise = null; });
      }
      return initPromise;
    },

    async signUp({ fullName, email, password, dateOfBirth, accepted, referralCode }) {
      fullName = clean(fullName);
      email = clean(email).toLowerCase();
      referralCode = clean(referralCode).toUpperCase().slice(0, 32);
      if (fullName.length < 2 || fullName.length > 60) throw fail('Enter your full name (2–60 characters).');
      if (!validEmail(email)) throw fail('Enter a valid email address.');
      const pw = passwordProblem(password);
      if (pw) throw fail(pw);
      if (!isAdult(dateOfBirth)) throw fail('You must be 18 or older to use EarnCircle. Enter your date of birth.');
      if (!accepted) throw fail('Please accept the notice below to continue.');
      await api.init();
      const { data, error } = await client.auth.signUp({
        email, password,
        options: {
          data: {
            full_name: fullName,
            date_of_birth: dateOfBirth,
            terms_accepted: true,
            referral_code: referralCode || null
          },
          emailRedirectTo: new URL('login.html?confirmed=1', location.href).href
        }
      });
      if (error) throw mapError(error, 'signup');
      if (data.session) {
        await loadUser(data.session);
        return { status: 'signed_in', user };
      }
      return { status: 'confirm_email', email };
    },

    async signIn(email, password) {
      email = clean(email).toLowerCase();
      if (!validEmail(email)) throw fail('Enter a valid email address.');
      if (!password) throw fail('Enter your password.');
      await api.init();
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw mapError(error, 'login');
      return loadUser(data.session);
    },

    async resendConfirmation(email) {
      email = clean(email).toLowerCase();
      if (!validEmail(email)) throw fail('Enter a valid email address.');
      await api.init();
      const { error } = await client.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: new URL('login.html?confirmed=1', location.href).href }
      });
      if (error) throw mapError(error, 'resend');
    },

    async requestPasswordReset(email) {
      email = clean(email).toLowerCase();
      if (!validEmail(email)) throw fail('Enter a valid email address.');
      await api.init();
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: new URL('login.html?recovery=1', location.href).href
      });
      if (error && /rate/i.test(error.message || '')) throw mapError(error, 'reset');
    },

    async updatePassword(password) {
      const pw = passwordProblem(password);
      if (pw) throw fail(pw);
      await api.init();
      const { error } = await client.auth.updateUser({ password });
      if (error) throw mapError(error, 'update');
      api.recovering = false;
    },

    async signOut() {
      if (real && client) {
        try {
          await client.auth.signOut();
        } catch (e) {
          /* ignore: we still clear locally */
        }
      }
      user = null;
      if (!real) EC.store.logout();
      announce('SIGNED_OUT', null);
    }
  };

  EC.auth = api;
})();