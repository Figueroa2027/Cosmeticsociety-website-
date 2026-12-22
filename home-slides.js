/* Homepage rotating banner + lazy video playback (only while visible). */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Play a muted video only while it is on screen and allowed to play.
  function load(v) { if (!v.src && v.dataset.src) { v.src = v.dataset.src; } }
  function setPlay(v, on) {
    if (on && !reduce && !v.hidden) { load(v); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    else if (!v.paused) { v.pause(); }
  }
  var seen = new WeakMap();
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { seen.set(e.target, e.isIntersecting); refresh(e.target); });
  }, { threshold: 0.25 }) : null;
  var allowed = new WeakMap();
  function refresh(v) { setPlay(v, seen.get(v) !== false && allowed.get(v) !== false); }

  var miniVid = document.getElementById('mini-video');
  if (miniVid) { allowed.set(miniVid, true); if (io) io.observe(miniVid); else refresh(miniVid); }

  var root = document.getElementById('home-slides');
  if (!root) return;
  var slides = [].slice.call(root.querySelectorAll('.hs-slide'));
  var dots = [].slice.call(root.querySelectorAll('.hs-dots button'));
  var pauseBtn = root.querySelector('.hs-pause');
  var slideVid = root.querySelector('.hs-video');
  var i = 0, timer = null, userPaused = reduce, hover = false;

  if (slideVid) { allowed.set(slideVid, false); if (io) io.observe(slideVid); }

  function show(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach(function (s, k) {
      var on = k === i;
      s.classList.toggle('is-on', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
      s.querySelectorAll('a').forEach(function (a) {
        if (a.classList.contains('hs-media')) return;
        a.tabIndex = on ? 0 : -1;
      });
    });
    dots.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    if (slideVid) { allowed.set(slideVid, slides[i].contains(slideVid)); refresh(slideVid); }
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (!userPaused && !hover && !reduce) timer = setTimeout(function () { show(i + 1); }, 6000);
  }
  function setPaused(p) {
    userPaused = p;
    pauseBtn.setAttribute('aria-label', p ? 'Play slideshow' : 'Pause slideshow');
    pauseBtn.innerHTML = p ? '&#9654;' : '&#10073;&#10073;';
    pauseBtn.classList.toggle('is-paused', p);
    schedule();
  }

  root.querySelectorAll('.hs-arrow').forEach(function (b) {
    b.addEventListener('click', function () { show(i + Number(b.dataset.dir)); });
  });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); }); });
  pauseBtn.addEventListener('click', function () { setPaused(!userPaused); });

  root.addEventListener('mouseenter', function () { hover = true; schedule(); });
  root.addEventListener('mouseleave', function () { hover = false; schedule(); });
  root.addEventListener('focusin', function () { hover = true; schedule(); });
  root.addEventListener('focusout', function (e) { if (!root.contains(e.relatedTarget)) { hover = false; schedule(); } });

  root.tabIndex = -1;
  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { show(i - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { show(i + 1); e.preventDefault(); }
  });

  var x0 = null, y0 = null;
  root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  root.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(i + (dx < 0 ? 1 : -1));
    x0 = null;
  }, { passive: true });

  if (reduce) setPaused(true);
  show(0);
})();
