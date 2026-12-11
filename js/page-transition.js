/* EarnCircle shared page-transition loader
 * - Inserts a consistent overlay (logo mark + status) on every page.
 * - Exit: intercepts internal .html navigations and plays a brief overlay-in.
 * - Enter: overlay starts visible (no flash) and is revealed away on load.
 * - Handles bfcache/pageshow restores and respects reduced motion.
 */
(function () {
  'use strict';

  var OVERLAY_ID = 'ec-page-transition';
  var HIDE_DELAY = 120;   // ms after ready before reveal (keeps it smooth but snappy)
  var EXIT_DELAY = 260;   // ms to show overlay before navigating
  var FALLBACK = 2800;    // ms failsafe hide
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var navigating = false;

  function isModifiedClick(e) {
    return e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
  }

  function isInternalHtmlLink(a) {
    if (!a) return false;
    if (a.hasAttribute('download')) return false;
    var target = (a.getAttribute('target') || '').toLowerCase();
    if (target && target !== '_self') return false;

    var rawHref = a.getAttribute('href');
    if (!rawHref || rawHref.charAt(0) === '#') return false;
    if (/^(mailto:|tel:|javascript:)/i.test(rawHref)) return false;

    var url;
    try { url = new URL(a.href, window.location.href); } catch (e) { return false; }
    if (url.origin !== window.location.origin) return false;

    // Ignore pure hash navigations on the same document
    var sameDoc = url.pathname === window.location.pathname && url.search === window.location.search;
    if (sameDoc && url.hash) return false;
    if (sameDoc && !url.hash) return false; // same-page link to self

    // Only intercept explicit .html navigations.
    var path = url.pathname.toLowerCase();
    return /\.html?$/.test(path);
  }

  function buildOverlay() {
    var existing = document.getElementById(OVERLAY_ID);
    if (existing) return existing;

    var overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.className = 'ec-page-transition';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    overlay.setAttribute('aria-label', 'Loading page');
    overlay.innerHTML =
      '<div class="ec-pt-inner" aria-hidden="true">' +
        '<svg class="ec-pt-mark ec-logo-anim" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="84" height="84" focusable="false">' +
          '<circle cx="24" cy="24" r="22" fill="#10B981"/>' +
          '<circle cx="24" cy="24" r="14.5" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.92"/>' +
          '<path d="M24 9.5 A14.5 14.5 0 0 1 38.5 24" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.98"/>' +
          '<g fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M18 31 L18 17 L30 31 L30 17"/>' +
            '<path d="M15.5 22 L32.5 22"/>' +
            '<path d="M15.5 26 L32.5 26"/>' +
          '</g>' +
          '<g class="ec-orbit" style="transform-origin:24px 24px">' +
            '<circle cx="24" cy="9.5" r="2.4" fill="#F5B942"/>' +
          '</g>' +
        '</svg>' +
        '<p class="ec-pt-status">Loading</p>' +
      '</div>';
    if (document.body) {
      document.body.insertBefore(overlay, document.body.firstChild);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        if (!document.getElementById(OVERLAY_ID) && document.body) {
          document.body.insertBefore(overlay, document.body.firstChild);
        }
      });
    }
    return overlay;
  }

  function showOverlay(overlay, asExit) {
    if (!overlay) return;
    overlay.dataset.ecPtReady = '1';
    overlay.classList.remove('is-hidden');
    if (asExit) overlay.classList.add('is-leaving');
    else overlay.classList.remove('is-leaving');
  }

  function hideOverlay(overlay) {
    if (!overlay) return;
    overlay.dataset.ecPtReady = '1';
    overlay.classList.remove('is-leaving');
    overlay.classList.add('is-hidden');
  }

  function revealWhenReady(overlay) {
    if (!overlay) return;
    var done = function () {
      setTimeout(function () { hideOverlay(overlay); }, reduced ? 0 : HIDE_DELAY);
    };
    if (document.readyState === 'complete') {
      requestAnimationFrame(function () { requestAnimationFrame(done); });
    } else {
      window.addEventListener('load', function () {
        requestAnimationFrame(function () { requestAnimationFrame(done); });
      }, { once: true });
    }
  }

  function resetForDisplay(overlay) {
    if (!overlay) return;
    navigating = false;
    hideOverlay(overlay);
  }

  function onLinkClick(e) {
    if (isModifiedClick(e)) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (!isInternalHtmlLink(a)) return;
    var url;
    try { url = new URL(a.href, window.location.href); } catch (err) { return; }
    if (url.origin !== window.location.origin) return;

    e.preventDefault();
    if (navigating) return;
    navigating = true;

    var overlay = buildOverlay();
    showOverlay(overlay, true);

    var dest = url.href;
    var delay = reduced ? 0 : EXIT_DELAY;
    setTimeout(function () { window.location.href = dest; }, delay);
  }

  function onPageShow(e) {
    var overlay = document.getElementById(OVERLAY_ID) || buildOverlay();
    navigating = false;
    if (e && e.persisted) {
      resetForDisplay(overlay);
      return;
    }
    if (overlay && overlay.classList.contains('is-leaving')) {
      resetForDisplay(overlay);
    }
  }

  function init() {
    var overlay = buildOverlay();
    overlay.dataset.ecPtReady = '1';
    revealWhenReady(overlay);
    setTimeout(function () { resetForDisplay(overlay); }, FALLBACK);
    document.addEventListener('click', onLinkClick, true);
    window.addEventListener('pageshow', onPageShow);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
