(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  function initReveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal:not(.in-view)'));
    if (!items.length) return;
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in-view'); });
      return;
    }
    if (!window.__ecRevealIO) {
      window.__ecRevealIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in-view');
          window.__ecRevealIO.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    }
    items.forEach(function (el) { window.__ecRevealIO.observe(el); });
  }

  function initHeader() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function initHeroTilt() {
    if (reduce) return;
    var hero = document.querySelector('.hero');
    var card = document.querySelector('.mock');
    if (!hero || !card || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var rect = null, raf = 0, px = 0, py = 0, rx = 0, ry = 0;
    function update() {
      raf = 0;
      card.style.setProperty('--rx', rx.toFixed(2) + 'deg');
      card.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      hero.style.setProperty('--px', px.toFixed(2) + 'px');
      hero.style.setProperty('--py', py.toFixed(2) + 'px');
    }
    function onMove(e) {
      rect = rect || hero.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width - 0.5;
      var y = (e.clientY - rect.top) / rect.height - 0.5;
      ry = x * 5; rx = -y * 4; px = x * 10; py = y * 10;
      if (!raf) raf = requestAnimationFrame(update);
    }
    function onLeave() { rx = 0; ry = 0; px = 0; py = 0; if (!raf) raf = requestAnimationFrame(update); }
    hero.addEventListener('mousemove', onMove);
    hero.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', function () { rect = null; });
  }

  function initCount() {
    if (reduce) return;
    var nums = Array.prototype.slice.call(document.querySelectorAll('[data-count]:not([data-counted])'));
    if (!nums.length || !('IntersectionObserver' in window)) return;
    function animate(el) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (!isFinite(target)) return;
      var prefix = el.getAttribute('data-prefix') || '';
      var suffix = el.getAttribute('data-suffix') || '';
      var duration = 900;
      var start = performance.now();
      function frame(now) {
        var t = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - t, 3);
        var val = Math.round(target * eased);
        el.textContent = prefix + val.toLocaleString('en-NG') + suffix;
        if (t < 1) requestAnimationFrame(frame);
        else el.textContent = prefix + Math.round(target).toLocaleString('en-NG') + suffix;
      }
      requestAnimationFrame(frame);
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.setAttribute('data-counted', '1');
        animate(entry.target); io.unobserve(entry.target);
      });
    }, { threshold: 0.6 });
    nums.forEach(function (n) { io.observe(n); });
  }

  function markRevealTargets(root) {
    var ctx = (root && root.querySelectorAll) ? root : document;
    var selectors = '.card,.stat,.track-item,.welcome,.balance,.invite,.panel,.faq details,.cta,.benefit,.step,.trust-item,.task-preview li,.hero-visual,.visual-card';
    var items = Array.prototype.slice.call(ctx.querySelectorAll(selectors));
    items.forEach(function (el, i) {
      if (el.classList.contains('reveal') || el.closest('dialog') || el.closest('.mock')) return;
      el.classList.add('reveal');
      if (!el.style.getPropertyValue('--delay')) {
        // stagger within a parent group lightly
        var parent = el.parentElement;
        var idx = parent ? Array.prototype.indexOf.call(parent.children, el) : i;
        el.style.setProperty('--delay', Math.min(idx * 50, 260) + 'ms');
      }
    });
    initReveal();
  }

  function initDynamic() {
    markRevealTargets(document);
    if (!('MutationObserver' in window) || reduce) return;
    var pending = 0;
    var mo = new MutationObserver(function (mutations) {
      var needs = false;
      for (var i = 0; i < mutations.length; i++) {
        if (mutations[i].addedNodes && mutations[i].addedNodes.length) { needs = true; break; }
      }
      if (!needs) return;
      clearTimeout(pending);
      pending = setTimeout(function () {
        markRevealTargets(document.getElementById('view') || document);
        initCount();
      }, 50);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function init() { initHeader(); initHeroTilt(); initCount(); initDynamic(); initReveal(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
