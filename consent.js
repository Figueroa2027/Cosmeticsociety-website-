/* Cookie notice. Essential storage (your bag) always works. The live chat (tawk.to),
   which sets its own cookies, loads only after the shopper taps Accept. */
(function () {
  var KEY = 'tcs-cookies';
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  var chatLoaded = false;
  function loadChat() {
    if (chatLoaded) return; chatLoaded = true;
    window.Tawk_API = window.Tawk_API || {}; window.Tawk_LoadStart = new Date();
    var s1 = document.createElement('script'); s1.async = true;
    s1.src = 'https://embed.tawk.to/6b2481c41c947343c8217af2/1ka39lq2d';
    s1.charset = 'UTF-8'; s1.setAttribute('crossorigin', '*');
    document.body.appendChild(s1);
  }
  var bar;
  function show() {
    if (bar) { bar.hidden = false; bar.querySelector('button').focus(); return; }
    bar = document.createElement('section');
    bar.className = 'cookie-bar'; bar.setAttribute('aria-label', 'Cookie notice');
    bar.innerHTML = '<p>We use cookies to run our live chat and checkout, and your browser saves your bag. ' +
      'See our <a href="privacy.html#cookies">Privacy Policy</a>.</p>' +
      '<div class="cookie-actions"><button type="button" class="btn btn-dark" data-c="all">Accept</button>' +
      '<button type="button" class="btn btn-outline" data-c="essential">Essential only</button></div>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]'); if (!b) return;
      set(b.dataset.c); bar.hidden = true;
      if (b.dataset.c === 'all') loadChat();
    });
    document.body.appendChild(bar);
  }
  var choice = get();
  if (choice === 'all') loadChat(); else if (!choice) show();
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cookie-settings]')) { e.preventDefault(); show(); }
  });
})();
