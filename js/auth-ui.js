/*
 * Authentication UI enhancements.
 * Presentation only: password visibility, strength feedback, caps-lock warning
 * and inline field validation. The sign-in / sign-up rules and all network
 * calls stay in js/auth.js and js/auth-service.js.
 */
(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const validator = window.EC && EC.auth && EC.auth.validate;
  const EMAIL_FALLBACK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const visible = (el) => !!el && !el.closest('[hidden]') && el.offsetParent !== null;

  /* ----------------------------- password visibility ----------------------------- */
  $$('[data-password-toggle]').forEach((button) => {
    const input = document.getElementById(button.getAttribute('aria-controls'));
    if (!input) return;

    button.dataset.visible = 'false';
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.dataset.visible = String(show);
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      // Keep focus on the toggle so keyboard users can switch back without hunting.
    });
  });

  /* ----------------------------- password strength ------------------------------ */
  const STRENGTH_LABELS = [
    'Add a password to see its strength.',
    'Weak password',
    'Fair password',
    'Good password',
    'Strong password'
  ];

  function scorePassword(value) {
    if (!value) return 0;
    let score = 0;
    if (value.length >= 8) score += 1;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
    if (/[0-9]/.test(value)) score += 1;
    if (value.length >= 12 || /[^A-Za-z0-9]/.test(value)) score += 1;
    return Math.max(1, score);
  }

  function paintStrength(input) {
    const field = input.closest('.field');
    const meter = field && field.querySelector('[data-pw-strength]');
    if (!meter) return;

    const score = scorePassword(input.value);
    const previous = meter.dataset.score;
    meter.dataset.score = String(score);
    $$('.pw-strength__bar', meter).forEach((bar, index) => {
      bar.classList.toggle('is-on', index < score);
    });

    // Only rewrite the live text when the band changes, so screen readers are
    // not asked to announce every keystroke.
    if (previous !== String(score)) {
      const label = $('.pw-strength__label', meter);
      if (label) label.textContent = STRENGTH_LABELS[score];
    }
  }

  $$('input[data-strength]').forEach((input) => {
    paintStrength(input);
    input.addEventListener('input', () => paintStrength(input));
  });

  /* ----------------------------- inline validation ------------------------------ */
  function passwordMessage(input) {
    const value = input.value;
    if (!value) return 'Choose a password.';
    if (value.length < 8) return 'Use at least 8 characters.';
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value)) return 'Add an upper case and a lower case letter.';
    if (!/[0-9]/.test(value)) return 'Add a number.';
    if (value.length > 72) return 'Use 72 characters or fewer.';
    return '';
  }

  function messageFor(input) {
    const name = input.name;
    const value = input.value.trim();

    if (name === 'fullName') {
      if (!value) return 'Enter your full name.';
      if (value.length < 2 || value.length > 60) return 'Use between 2 and 60 characters.';
      return '';
    }

    if (name === 'email') {
      if (!value) return 'Enter your email address.';
      const ok = validator ? validator.email(value) : EMAIL_FALLBACK.test(value);
      return ok ? '' : 'Enter a valid email address, like you@example.com.';
    }

    if (name === 'password') {
      // Login only checks the password exists; signup and recovery keep the full rule.
      if (input.form && input.form.id === 'login-form') {
        return input.value ? '' : 'Enter your password.';
      }
      return passwordMessage(input);
    }

    if (name === 'confirm') {
      const password = input.form && input.form.elements.password;
      if (!input.value) return 'Confirm your password.';
      if (password && input.value !== password.value) return 'The two passwords do not match.';
      return '';
    }

    if (name === 'dateOfBirth') {
      if (!value) return 'Enter your date of birth.';
      if (value < '1900-01-01') return 'Enter a valid date of birth.';
      if (validator && !validator.adult(value)) return 'You must be 18 or older to use EarnCircle.';
      return '';
    }

    if (name === 'agree') {
      return input.checked ? '' : 'Please accept the notice to continue.';
    }

    return '';
  }

  function setMessage(field, text, tone) {
    const message = field.querySelector('.field-msg');
    if (!message) return;
    message.textContent = text || '';
    message.hidden = !text;
    message.classList.toggle('is-error', tone === 'error');
    message.classList.toggle('is-ok', tone === 'ok');
  }

  function validateField(input) {
    const field = input.closest('.field');
    if (!field) return true;

    const message = messageFor(input);
    if (message) {
      field.classList.add('is-invalid');
      field.classList.remove('is-valid');
      input.setAttribute('aria-invalid', 'true');
      setMessage(field, message, 'error');
      return false;
    }

    field.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');

    // A matching confirmation is the only field with a useful positive message.
    const isMatch = input.dataset.match && input.value &&
      input.form && input.form.elements[input.dataset.match] &&
      input.value === input.form.elements[input.dataset.match].value;
    if (isMatch) {
      field.classList.add('is-valid');
      setMessage(field, 'Passwords match.', 'ok');
    } else {
      field.classList.remove('is-valid');
      setMessage(field, '', '');
    }
    return true;
  }

  function markTouched(input) {
    input.dataset.touched = '1';
  }

  function clearFormErrorWhenClean(form) {
    if (form.querySelector('.field.is-invalid')) return;
    const box = form.querySelector('.form-error');
    if (box && !box.hidden) {
      box.textContent = '';
      box.hidden = true;
    }
  }

  function bindForm(form) {
    const inputs = $$('[data-validate]', form);

    inputs.forEach((input) => {
      const field = input.closest('.field');
      const eventName = input.type === 'checkbox' ? 'change' : 'input';

      input.addEventListener('blur', () => {
        markTouched(input);
        validateField(input);
      });

      input.addEventListener(eventName, () => {
        if (input.type === 'checkbox') markTouched(input);
        if (field && (input.dataset.touched || field.classList.contains('is-invalid') || field.classList.contains('is-valid'))) {
          validateField(input);
        }

        if (input.name === 'password') {
          const confirm = form.querySelector('[data-match="password"]');
          if (confirm && confirm.dataset.touched) validateField(confirm);
        }

        clearFormErrorWhenClean(form);
      });
    });

  }

  const authForms = $$('#signup-form, #login-form, #forgot-form, #recovery-form');
  authForms.forEach(bindForm);

  // Capture at document level so inline validation can stop an invalid submit
  // before auth.js receives it. Valid submits pass through unchanged.
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!authForms.includes(form)) return;

    const invalid = [];
    $$('[data-validate]', form).forEach((input) => {
      if (!visible(input)) return;
      markTouched(input);
      if (!validateField(input)) invalid.push(input);
    });

    if (!invalid.length) return;

    event.preventDefault();
    event.stopPropagation();
    if (window.EC && EC.ui && EC.ui.formError) {
      EC.ui.formError(form, 'Check the highlighted fields and try again.');
    }
    const first = invalid[0];
    first.focus({ preventScroll: true });
    first.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, true);

  /* ----------------------------- caps lock warning ------------------------------ */
  $$('input[type="password"]').forEach((input) => {
    const field = input.closest('.field');
    const warning = field && field.querySelector('.field-caps');
    if (!warning) return;
    warning.setAttribute('role', 'status');

    const check = (event) => {
      const on = typeof event.getModifierState === 'function' && event.getModifierState('CapsLock');
      warning.hidden = !on;
    };
    input.addEventListener('keydown', check);
    input.addEventListener('keyup', check);
    input.addEventListener('blur', () => { warning.hidden = true; });
  });
})();
