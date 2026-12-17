import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCheckoutHandler } from '../netlify/lib/checkout.mjs';

const ENV = { STRIPE_API_KEY: 'rk_test_fake', SITE_URL: 'https://shop.example' };

function setup(env = ENV, createImpl) {
  const calls = [];
  const client = {
    checkout: {
      sessions: {
        create: createImpl ?? (async params => { calls.push(params); return { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }; })
      }
    }
  };
  const handler = makeCheckoutHandler({ createClient: () => client, env, log: () => {} });
  return { handler, calls };
}
// The request comes from a different host than SITE_URL: redirects must follow our config, never the request.
const post = body => new Request('https://evil.example/api/create-checkout', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});

test('only POST is accepted', async () => {
  const { handler } = setup();
  const res = await handler(new Request('https://shop.example/api/create-checkout'));
  assert.equal(res.status, 405);
});

test('payments are off without an API key', async () => {
  const { handler } = setup({ SITE_URL: 'https://shop.example' });
  const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'payments_off');
});

test('without a configured site URL there is no safe redirect target, so payments are off', async () => {
  const { handler, calls } = setup({ STRIPE_API_KEY: 'rk_test_fake' });
  const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.equal(res.status, 503);
  assert.equal(calls.length, 0);
});

test('an oversized body is refused from its declared length, before it is read', async () => {
  const { handler } = setup();
  const req = new Request('https://shop.example/api/create-checkout', {
    method: 'POST',
    headers: { 'content-length': '100000' },
    body: '{}'
  });
  assert.equal((await handler(req)).status, 413);
});

test('a live key is refused unless live payments are explicitly allowed', async () => {
  for (const key of ['sk_live_x', 'rk_live_x']) {
    const { handler, calls } = setup({ ...ENV, STRIPE_API_KEY: key });
    const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
    assert.equal(res.status, 503, key);
    assert.equal(calls.length, 0, key);
  }
  for (const key of [' rk_live_x', 'rk_live_x\n', 'xk_live_x', 'rk_test_x\n']) {
    const { handler, calls } = setup({ ...ENV, STRIPE_API_KEY: key, ALLOW_LIVE_PAYMENTS: '1' });
    const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
    assert.equal(res.status, 503, JSON.stringify(key));
    assert.equal(calls.length, 0, JSON.stringify(key));
  }
  const { handler } = setup({ ...ENV, STRIPE_API_KEY: 'rk_live_x', ALLOW_LIVE_PAYMENTS: '1' });
  const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.equal(res.status, 200);
});

test('rejects malformed JSON, unknown products, held-back products and unknown delivery', async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(post('{nope'))).status, 400);
  assert.equal((await handler(post({ cart: { nope: 1 }, delivery: 'pickup' }))).status, 422);
  assert.equal((await handler(post({ cart: { 'fluido-anticrespo': 1 }, delivery: 'pickup' }))).status, 422);
  assert.equal((await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'courier' }))).status, 422);
  assert.equal((await handler(post({ cart: { 'smooth-shampoo': 1 } }))).status, 422);
  assert.equal(calls.length, 0);
});

test('creates a hosted Checkout Session priced by the server', async () => {
  const { handler, calls } = setup();
  const res = await handler(post({ cart: { 'smooth-shampoo': 2 }, delivery: 'pickup', price: 1, total: 1 }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
  const p = calls[0];
  assert.equal(p.mode, 'payment');
  assert.equal(p.line_items[0].quantity, 2);
  assert.equal(p.line_items[0].price_data.currency, 'eur');
  assert.equal(p.line_items[0].price_data.unit_amount, 1890);
  assert.equal(p.success_url, 'https://shop.example/success.html?paid=1');
  assert.equal(p.cancel_url, 'https://shop.example/shop.html');
  assert.equal(Object.hasOwn(p, 'payment_method_types'), false);
  assert.match(p.integration_identifier, /^bottega-shop-[a-z]{8}$/);
  assert.equal(JSON.parse(p.metadata.cart)['smooth-shampoo'], 2);
  assert.equal(p.phone_number_collection.enabled, true, 'the salon needs a number to call for pickup');
  assert.equal(p.metadata.delivery, 'pickup');
});

test('every card payment asks for 3D Secure, pickup and home alike', async () => {
  const { handler, calls } = setup();
  for (const delivery of ['pickup', 'home']) await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery }));
  assert.equal(calls.length, 2);
  for (const p of calls) assert.equal(p.payment_method_options?.card?.request_three_d_secure, 'any', p.metadata.delivery);
});

test('pickup collects no address and charges no shipping', async () => {
  const { handler, calls } = setup();
  await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.equal(Object.hasOwn(calls[0], 'shipping_options'), false);
  assert.equal(Object.hasOwn(calls[0], 'shipping_address_collection'), false);
});

test('home delivery asks Stripe for an Italian address and one flat shipping rate set by the server', async () => {
  const { handler, calls } = setup();
  const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'home', shipping: 0 }));
  assert.equal(res.status, 200);
  const p = calls[0];
  assert.deepEqual(p.shipping_address_collection.allowed_countries, ['IT']);
  assert.equal(p.shipping_options.length, 1);
  const rate = p.shipping_options[0].shipping_rate_data;
  assert.equal(rate.fixed_amount.amount, 490);
  assert.equal(rate.fixed_amount.currency, 'eur');
  assert.deepEqual(rate.delivery_estimate.maximum, { unit: 'business_day', value: 7 });
  assert.equal(p.metadata.delivery, 'home');
  assert.equal(p.line_items.length, 1, 'shipping is a Stripe shipping option, not a product line');
});

test('a Stripe failure returns a generic error and leaks nothing', async () => {
  const { handler } = setup(ENV, async () => { throw new Error('sk_test_SECRET boom'); });
  const res = await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.equal(res.status, 502);
  const text = await res.text();
  assert.equal(text.includes('SECRET'), false);
  assert.equal(text.includes('boom'), false);
});

test('an oversized body with no declared length is refused after reading', async () => {
  const { handler, calls } = setup();
  const res = await handler(new Request('https://evil.example/api/create-checkout', { method: 'POST', body: 'x'.repeat(5000) }));
  assert.equal(res.status, 413);
  assert.equal(calls.length, 0);
});

test('a Stripe failure logs only the error type, never the message', async () => {
  const logs = [];
  const client = { checkout: { sessions: { create: async () => { const e = new Error('sk_test_SECRET mario@x.it'); e.type = 'StripeAPIError'; throw e; } } } };
  const handler = makeCheckoutHandler({ createClient: () => client, env: ENV, log: (...a) => logs.push(a) });
  await handler(post({ cart: { 'smooth-shampoo': 1 }, delivery: 'pickup' }));
  assert.deepEqual(logs, [['checkout failed', 'StripeAPIError']]);
});

// The shop shows «Paga con carta» only when this says card: true, so it must follow the same guard as checkout.
test('the payments status follows the checkout guard and never returns the key', async () => {
  const { default: status } = await import('../netlify/functions/payments.mjs');
  const saved = { ...process.env };
  try {
    delete process.env.STRIPE_API_KEY;
    assert.deepEqual(await status().json(), { card: false });
    Object.assign(process.env, ENV);
    const res = status(), text = await res.clone().text();
    assert.deepEqual(await res.json(), { card: true });
    assert.equal(text.includes('rk_test'), false);
    process.env.STRIPE_API_KEY = 'sk_live_fake';
    assert.deepEqual(await status().json(), { card: false });
  } finally {
    for (const k of ['STRIPE_API_KEY', 'SITE_URL']) if (k in saved) process.env[k] = saved[k]; else delete process.env[k];
  }
});
