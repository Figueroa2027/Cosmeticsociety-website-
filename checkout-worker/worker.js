// The Cosmetic Society checkout service (Cloudflare Worker, free plan).
// Gets the bag from the website and asks Square for ONE checkout page.
// Prices, tax and shipping are decided here and by Square, never by the shopper's browser.
// Needs one secret in Cloudflare: SQUARE_TOKEN (Enid's Square production access token).

const LOCATION = 'LCZ2EWMW28NZB';            // Bridge Pine, the location Square Online uses
const FL_TAX = 'I6ZEMRMA5OORAW7GVIJPFM5M';    // Florida (33569) 7.5%
const SHIPPING_CENTS = 695;
const FREE_OVER_CENTS = 3500;
const SITE = 'https://www.thecosmeticsociety.com';
const SQ = 'https://connect.squareup.com/v2';
const VERSION = '2025-10-16';

// variation id -> [price in cents, stock is tracked]
const PRICES = {
  YTP56DNEPMEKWZVYH37HGDV5: [1800, false], CIRVNHZNK3LKBISV4AXDUPT2: [1800, false], KG5AVQHGG6HX4K75CVESC5BA: [1800, false],
  R4QA33NC7F2AZTWSZGDH7E4U: [1200, false], '6FS4QC3TGDUM2QGLDHN42LJG': [1200, false], '2A2E7FDOAJ2CSYOO22WYH2KO': [1200, false],
  XDDWPARADNG76I7NY4NJCIXK: [600, false],
  XKTIDOVNUV42E3EAANVRUJXF: [1400, true], DX67KJVJQGQEUJKEPSLSMXYY: [1400, true], H2FQEP3D4NZWN242QK4T3G2V: [1400, true],
  '7BHHQYTQ43HBMGDY3JJVHJIC': [1400, true], BOT7XU5OKLVVOFTDIH7UEBO3: [1400, true],
  '7T3POQU4YD7AZRIMBDE7LSTG': [1000, true], '5H4U7OJ7NSKTMZHH2SNZ6N43': [1000, true], HNV5QGVEH7QJ5Q3VAPOW7YGP: [1000, true],
  '25IPMNI2H5S43OZRX3CWTFG3': [1000, true], RWEL2OI7HLUNSUC2TKJTQFGM: [1000, true], KIJSWBV7QU4SJ655DYFKF7KZ: [1000, true],
  L5YQBQUMXMZL4QOIZGZLWWWI: [1000, true], L5VXO7MJBJJKL7S2FIMMJLR3: [1000, true], DWHG4NH3EYZ6EJMJIRDQSZFD: [1000, true],
  VN6HEIOXRUK7DGR25FLL4GAS: [1000, true]
};

const ALLOWED_ORIGINS = [SITE, 'https://thecosmeticsociety.com', 'https://figueroa2027.github.io'];

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : SITE,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}
const reply = (body, status, origin) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });

async function square(path, env, body) {
  const r = await fetch(SQ + path, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.SQUARE_TOKEN, 'Content-Type': 'application/json', 'Square-Version': VERSION },
    body: JSON.stringify(body)
  });
  return [r.ok, await r.json()];
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (req.method !== 'POST') return reply({ ok: true, service: 'The Cosmetic Society checkout' }, 200, origin);
    if (!ALLOWED_ORIGINS.includes(origin)) return reply({ error: 'Not allowed.' }, 403, origin);

    let items, florida;
    try { const b = await req.json(); items = b.items; florida = b.fl === true; } catch (e) { return reply({ error: 'Your bag could not be read.' }, 400, origin); }
    if (!Array.isArray(items) || !items.length || items.length > 25) return reply({ error: 'Your bag is empty.' }, 400, origin);

    // Combine duplicates and check every item against our own price list
    const qty = {};
    for (const it of items) {
      const q = Math.floor(Number(it && it.q));
      if (!PRICES[it && it.v] || !(q >= 1 && q <= 10)) return reply({ error: 'Something in your bag is not available. Please remove it and try again.' }, 400, origin);
      qty[it.v] = Math.min(10, (qty[it.v] || 0) + q);
    }
    const ids = Object.keys(qty);

    // Stock check for limited items (minis and eyeliners)
    const tracked = ids.filter(v => PRICES[v][1]);
    if (tracked.length) {
      const [ok, inv] = await square('/inventory/counts/batch-retrieve', env, { catalog_object_ids: tracked, location_ids: [LOCATION], states: ['IN_STOCK'] });
      if (!ok) return reply({ error: 'Checkout is busy right now. Please try again in a minute.' }, 502, origin);
      const have = {};
      for (const c of inv.counts || []) have[c.catalog_object_id] = Math.floor(Number(c.quantity) || 0);
      const short = tracked.filter(v => (have[v] || 0) < qty[v]);
      if (short.length) return reply({ error: 'Sorry, one of your shades is sold out or low in stock. Please lower the amount or pick another shade.', sold_out: short }, 409, origin);
    }

    const subtotal = ids.reduce((s, v) => s + PRICES[v][0] * qty[v], 0);
    const shipping = subtotal >= FREE_OVER_CENTS ? 0 : SHIPPING_CENTS;

    const [ok, res] = await square('/online-checkout/payment-links', env, {
      idempotency_key: crypto.randomUUID(),
      order: {
        location_id: LOCATION,
        source: { name: 'thecosmeticsociety.com' },
        pricing_options: { auto_apply_taxes: false },
        line_items: ids.map(v => ({ catalog_object_id: v, quantity: String(qty[v]) })),
        // Florida tax only for Florida orders. Square can't switch tax by address on these pages,
        // so the shopper picks the state in the bag and the order check compares it with the real address.
        ...(florida ? { taxes: [{ uid: 'fl-tax', catalog_object_id: FL_TAX, scope: 'ORDER' }] } : {}),
        metadata: { ship_state_chosen: florida ? 'FL' : 'OTHER' }
      },
      ...(florida ? { pre_populated_data: { buyer_address: { country: 'US', administrative_district_level_1: 'FL' } } } : {}),
      checkout_options: {
        ask_for_shipping_address: true,
        shipping_fee: { name: shipping ? 'Shipping' : 'Free shipping (orders $35+)', charge: { amount: shipping, currency: 'USD' } },
        redirect_url: SITE + '/thank-you.html',
        merchant_support_email: 'info@thecosmeticsociety.com',
        enable_coupon: false
      }
    });
    if (!ok || !res.payment_link) {
      console.log('square error', JSON.stringify(res.errors || res));
      return reply({ error: 'Checkout is not available right now. Please try again in a minute.' }, 502, origin);
    }
    return reply({ url: res.payment_link.url }, 200, origin);
  }
};
