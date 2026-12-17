import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG, NOT_SOLD_ONLINE, SHIPPING } from '../netlify/lib/catalog.mjs';

// js/shop.js holds the prices customers see; the server catalog holds the prices that are charged.
// This test fails when they disagree, so a price edit can never be shown in one place and charged in the other.
function shopProducts() {
  const src = readFileSync(new URL('../js/shop.js', import.meta.url), 'utf8');
  const m = src.match(/const P=\[([\s\S]*?)\n {2}\];\n {2}const byId/);
  assert.ok(m, 'could not find the P array in js/shop.js');
  return new Function('F', `return [${m[1]}]`)('Farmaca International');
}

test('every priced product in the shop is either sold online at the same price or explicitly held back', () => {
  for (const p of shopProducts().filter(p => p.p != null)) {
    if (NOT_SOLD_ONLINE.includes(p.id)) {
      assert.equal(Object.hasOwn(CATALOG, p.id), false, `${p.id} is held back but still in the catalog`);
      continue;
    }
    assert.ok(Object.hasOwn(CATALOG, p.id), `${p.id} has a price in the shop but is not in the server catalog`);
    assert.equal(CATALOG[p.id].cents, Math.round(p.p * 100), `${p.id} price differs`);
    assert.equal(CATALOG[p.id].name, p.n, `${p.id} name differs`);
  }
});

test('the catalog has no product the shop does not list, and no product without a price', () => {
  const byId = Object.fromEntries(shopProducts().map(p => [p.id, p]));
  for (const id of Object.keys(CATALOG)) {
    assert.ok(byId[id], `${id} is in the server catalog but not in the shop`);
    assert.notEqual(byId[id].p, null, `${id} has no shop price`);
    assert.ok(Number.isInteger(CATALOG[id].cents) && CATALOG[id].cents >= 50, `${id} cents invalid`);
  }
});

test('the Fluido Anticrespo stays offline until Fabio clears its label', () => {
  assert.ok(NOT_SOLD_ONLINE.includes('fluido-anticrespo'));
  assert.ok(NOT_SOLD_ONLINE.includes('kit-anticrespo'), 'the kit contains the fluid');
});

test('the shop marks exactly the held-back products as WhatsApp only, so the card button never offers them', () => {
  const waOnly = shopProducts().filter(p => p.w).map(p => p.id).sort();
  assert.deepEqual(waOnly, [...NOT_SOLD_ONLINE].sort());
});

test('the shipping charged by the server is the shipping the cart shows, in euro and days', () => {
  const src = readFileSync(new URL('../js/shop.js', import.meta.url), 'utf8');
  assert.equal(Math.round(Number(src.match(/const SHIP=([\d.]+)/)[1]) * 100), SHIPPING.cents);
  const conditions = readFileSync(new URL('../condizioni.html', import.meta.url), 'utf8');
  assert.ok(conditions.includes(`entro ${SHIPPING.maxBusinessDays} giorni lavorativi`));
});
