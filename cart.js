/* The Cosmetic Society bag: keeps shoppers on the site, then sends the whole bag
   to one Square checkout. Turned on only when window.TCS_CHECKOUT_URL is set;
   otherwise the normal Buy now links stay as they are. */
(function () {
  var API = window.TCS_CHECKOUT_URL;
  if (!API) return;
  var FREE_OVER = 3500, SHIP = window.TCS_SHIPPING_CENTS || 695, KEY = 'tcs-bag-v1';

  // Square item id (from each Buy now link) -> sellable variation, name, price in cents
  var ITEMS = {
    G3N5TFMLMZBPEXUSOZ3PILTY: ['YTP56DNEPMEKWZVYH37HGDV5', 'It Girl Lip Gloss', 1800],
    '2MOX3HVV2VXSZTV6RX3RUMO4': ['CIRVNHZNK3LKBISV4AXDUPT2', 'Rich Standard Lip Gloss', 1800],
    '6TFRW7GETQUNQYR4NJ6PRVJK': ['KG5AVQHGG6HX4K75CVESC5BA', 'Elevated Glow Lip Gloss', 1800],
    TUJFCCBDKMY2UWVC5AFLYRSV: ['R4QA33NC7F2AZTWSZGDH7E4U', 'Bare Minimum Lip Liner', 1200],
    '7SC4KVIA5ZEHJLHUDMTZNOR3': ['6FS4QC3TGDUM2QGLDHN42LJG', 'Defined Cocoa Lip Liner', 1200],
    BW4AGNIDCXJ2YQAGFOS7U7J4: ['2A2E7FDOAJ2CSYOO22WYH2KO', 'After Hours Lip Liner', 1200],
    '6DO6ID3N5UFUOG2IGASIPQK5': ['XDDWPARADNG76I7NY4NJCIXK', 'Dual Pencil Sharpener', 600],
    NFEQNHEU4SRWJDA567FDS32L: ['XKTIDOVNUV42E3EAANVRUJXF', 'Midnight Noir Liquid Eyeliner', 1400],
    Neongreeneyeliner: ['DX67KJVJQGQEUJKEPSLSMXYY', 'Green Envy Liquid Eyeliner', 1400],
    'heat-check-liquid-eyeliner': ['H2FQEP3D4NZWN242QK4T3G2V', 'Heat Check Liquid Eyeliner', 1400],
    Eyeliner: ['7BHHQYTQ43HBMGDY3JJVHJIC', 'Golden Hour Liquid Eyeliner', 1400],
    FUKCHYHK6J2FGDAEOAKAO6W4: ['BOT7XU5OKLVVOFTDIH7UEBO3', 'White Lie Liquid Eyeliner', 1400]
  };
  var MINIS = {
    'Peach Me': '7T3POQU4YD7AZRIMBDE7LSTG', 'Strike': '5H4U7OJ7NSKTMZHH2SNZ6N43',
    'Adel 19': 'HNV5QGVEH7QJ5Q3VAPOW7YGP', 'Out Loud': '25IPMNI2H5S43OZRX3CWTFG3',
    'Blush Me': 'RWEL2OI7HLUNSUC2TKJTQFGM', 'Barbie Pink': 'KIJSWBV7QU4SJ655DYFKF7KZ',
    'Deep': 'L5YQBQUMXMZL4QOIZGZLWWWI', 'Overnight': 'L5VXO7MJBJJKL7S2FIMMJLR3',
    'Solar': 'DWHG4NH3EYZ6EJMJIRDQSZFD', 'Pinky': 'VN6HEIOXRUK7DGR25FLL4GAS'
  };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  var bag = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch (e) {} render(); }
  function money(c) { return '$' + (c / 100).toFixed(2).replace(/\.00$/, ''); }
  function count() { return bag.reduce(function (n, l) { return n + l.q; }, 0); }
  function subtotal() { return bag.reduce(function (n, l) { return n + l.q * l.p; }, 0); }
  function add(v, name, price, img) {
    var l = bag.filter(function (x) { return x.v === v; })[0];
    if (l) { if (l.q < 10) l.q++; } else bag.push({ v: v, n: name, p: price, q: 1, i: img || '' });
    save(); open();
  }

  // Header bag button
  var hdr = document.querySelector('.site-header .wrap');
  var bagBtn = document.createElement('button');
  bagBtn.type = 'button'; bagBtn.className = 'bag-btn';
  bagBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span class="bag-count">0</span>';
  hdr.appendChild(bagBtn);
  var flt = document.createElement('button');
  flt.type = 'button'; flt.className = 'bag-float'; flt.hidden = true;
  document.body.appendChild(flt);
  flt.addEventListener('click', function () { open(); });

  // Drawer
  var d = document.createElement('div');
  d.className = 'bag'; d.hidden = true;
  d.innerHTML = '<div class="bag-shade" data-close></div><aside class="bag-panel" role="dialog" aria-modal="true" aria-labelledby="bag-h">' +
    '<div class="bag-top"><h2 id="bag-h">Your Bag</h2><button type="button" class="bag-x" data-close aria-label="Close bag">&times;</button></div>' +
    '<div class="bag-ship"></div><ul class="bag-list"></ul>' +
    '<div class="bag-foot"><div class="bag-row"><span>Subtotal</span><b class="bag-sub"></b></div>' +
    '<div class="bag-row bag-muted"><span>Shipping</span><span class="bag-shipamt"></span></div>' +
    '<fieldset class="bag-where"><legend>Where is this order going?</legend>' +
    '<label><input type="radio" name="bag-fl" value="1"> Florida</label>' +
    '<label><input type="radio" name="bag-fl" value="0"> Another US state</label></fieldset>' +
    '<p class="bag-note">Florida orders include 7.5% sales tax at checkout.</p>' +
    '<button type="button" class="btn btn-dark bag-go">Checkout</button>' +
    '<p class="bag-err" role="alert"></p>' +
    '<button type="button" class="bag-keep" data-close>Keep shopping</button></div></aside>';
  document.body.appendChild(d);
  var list = d.querySelector('.bag-list'), go = d.querySelector('.bag-go'), err = d.querySelector('.bag-err');
  var lastFocus = null;
  function open() { lastFocus = document.activeElement; d.hidden = false; document.body.classList.add('bag-on'); d.querySelector('.bag-x').focus(); }
  function close() { d.hidden = true; document.body.classList.remove('bag-on'); if (lastFocus) lastFocus.focus(); }
  bagBtn.addEventListener('click', open);
  d.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', function (e) {
    if (d.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(d.querySelectorAll('button, a[href], input'), function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  function render() {
    var n = count(), s = subtotal();
    bagBtn.querySelector('.bag-count').textContent = n;
    bagBtn.setAttribute('aria-label', 'Bag, ' + n + (n === 1 ? ' item' : ' items'));
    bagBtn.classList.toggle('has', n > 0);
    flt.hidden = !n; flt.textContent = 'View bag (' + n + ')';
    list.innerHTML = '';
    if (!n) list.innerHTML = '<li class="bag-empty">Your bag is empty.</li>';
    bag.forEach(function (l, k) {
      var li = document.createElement('li');
      li.innerHTML = (l.i ? '<img src="' + l.i + '" alt="">' : '<span class="bag-ph"></span>') +
        '<div class="bag-info"><span class="bag-name"></span><span class="bag-price">' + money(l.p) + '</span>' +
        '<div class="bag-qty"><button type="button" data-k="' + k + '" data-d="-1" aria-label="One less">&minus;</button><span>' + l.q + '</span>' +
        '<button type="button" data-k="' + k + '" data-d="1" aria-label="One more">+</button>' +
        '<button type="button" class="bag-rm" data-k="' + k + '" data-d="x">Remove</button></div></div>';
      li.querySelector('.bag-name').textContent = l.n;
      list.appendChild(li);
    });
    d.querySelector('.bag-sub').textContent = money(s);
    var free = s >= FREE_OVER;
    d.querySelector('.bag-shipamt').textContent = n ? (free ? 'Free' : money(SHIP)) : '';
    d.querySelector('.bag-ship').textContent = !n ? '' : free ? 'You get free shipping!' : 'Add ' + money(FREE_OVER - s) + ' more for free shipping.';
    go.disabled = !n; err.textContent = '';
  }
  list.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-k]'); if (!b) return;
    var l = bag[+b.dataset.k]; if (!l) return;
    if (b.dataset.d === 'x') bag.splice(+b.dataset.k, 1);
    else { l.q += +b.dataset.d; if (l.q < 1) bag.splice(+b.dataset.k, 1); if (l.q > 10) l.q = 10; }
    save();
  });

  go.addEventListener('click', function () {
    var w = d.querySelector('input[name=bag-fl]:checked');
    if (!w) { err.textContent = 'Please choose where your order is going.'; return; }
    go.disabled = true; go.textContent = 'One moment...'; err.textContent = '';
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fl: w.value === '1', items: bag.map(function (l) { return { v: l.v, q: l.q }; }) }) })
      .then(function (r) { return r.json().then(function (j) { return [r.ok, j]; }); })
      .then(function (a) {
        if (a[0] && a[1].url) { window.location.href = a[1].url; return; }
        throw new Error(a[1].error || 'Checkout is not available right now.');
      })
      .catch(function (e) { err.textContent = e.message || 'Something went wrong. Please try again.'; go.disabled = false; go.textContent = 'Checkout'; });
  });

  // Turn each Buy now link into Add to bag
  document.querySelectorAll('a.btn[href*="square.site/product/"]').forEach(function (a) {
    var parts = a.getAttribute('href').split('/'), id = parts[parts.length - 1], slug = parts[parts.length - 2];
    var b = document.createElement('button');
    b.type = 'button'; b.className = a.className; b.textContent = 'Add to bag';
    if (a.classList.contains('mini-buy')) {
      b.addEventListener('click', function () {
        var on = document.querySelector('.mini-shade.is-on'), nm = on ? on.dataset.name : 'Out Loud';
        add(MINIS[nm], 'Mini ' + nm, 1000, on ? on.dataset.img : '');
      });
      var note = document.querySelector('.mini-note'); if (note) note.hidden = true;
    } else {
      var it = ITEMS[id] || ITEMS[slug]; if (!it) return;
      var card = a.closest('.product, .addon, article'), im = card && card.querySelector('img');
      b.addEventListener('click', function () { add(it[0], it[1], it[2], im ? im.getAttribute('src') : ''); });
    }
    a.replaceWith(b);
  });
  var tip = document.querySelector('.shop-tip'); if (tip) tip.hidden = true;
  render();
})();
