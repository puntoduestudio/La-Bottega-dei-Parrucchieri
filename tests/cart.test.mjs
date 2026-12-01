import test from 'node:test';
import assert from 'node:assert/strict';
import { priceCart, MAX_QTY, MAX_LINES } from '../netlify/lib/cart.mjs';

const catalog = {
  a: { name: 'Prodotto A', cents: 1890 },
  b: { name: 'Prodotto B', cents: 4990 }
};

test('prices a valid cart from the server catalog in cents', () => {
  const r = priceCart({ a: 2, b: 1 }, catalog);
  assert.equal(r.ok, true);
  assert.equal(r.total, 2 * 1890 + 4990);
  assert.deepEqual(r.lines.map(l => [l.id, l.qty, l.cents]), [['a', 2, 1890], ['b', 1, 4990]]);
});

test('ignores any price the browser tries to send', () => {
  const r = priceCart({ a: 1, price: 1 }, catalog);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'unknown_product');
});

test('rejects products that are not in the catalog, including prototype names', () => {
  for (const id of ['zzz', '__proto__', 'constructor', 'toString']) {
    const r = priceCart(JSON.parse(`{"${id}":1}`), catalog);
    assert.equal(r.ok, false, id);
    assert.equal(r.code, 'unknown_product', id);
  }
});

test('rejects bad quantities', () => {
  for (const q of [0, -1, 1.5, '2', null, MAX_QTY + 1, NaN]) {
    const r = priceCart({ a: q }, catalog);
    assert.equal(r.ok, false, String(q));
    assert.equal(r.code, 'bad_quantity', String(q));
  }
});

test('rejects empty, non-object and oversized carts', () => {
  for (const c of [{}, null, [], 'a', 5]) {
    assert.equal(priceCart(c, catalog).code, 'bad_cart');
  }
  const big = Object.fromEntries(Array.from({ length: MAX_LINES + 1 }, (_, i) => ['p' + i, 1]));
  assert.equal(priceCart(big, catalog).code, 'bad_cart');
});

test('does not mutate the input cart or catalog', () => {
  const cart = Object.freeze({ a: 1 });
  const cat = Object.freeze({ a: Object.freeze({ name: 'x', cents: 100 }) });
  assert.equal(priceCart(cart, cat).ok, true);
});
