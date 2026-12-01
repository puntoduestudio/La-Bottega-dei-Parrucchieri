import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { config } from '../netlify/functions/create-checkout.mjs';
import { MAX_QTY } from '../netlify/lib/cart.mjs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// publish = "." serves the whole repo: every source path must be turned into a 404.
test('server code, tests and package files are not served by the site', () => {
  const toml = read('netlify.toml');
  for (const from of ['/netlify/*', '/tests/*', '/node_modules/*', '/package.json', '/package-lock.json', '/README.md', '/tools/*']) {
    assert.match(toml, new RegExp(`from = "${from.replace(/[.*]/g, '\\$&')}"\\n  to = "/404.html"\\n  status = 404\\n  force = true`), from);
  }
});

test('the CSP still allows scripts only from the site itself', () => {
  const csp = read('netlify.toml').match(/Content-Security-Policy = "([^"]+)"/)[1];
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /connect-src 'self';/);
});

test('the checkout endpoint is rate limited per visitor', () => {
  assert.equal(config.path, '/api/create-checkout');
  assert.ok(config.rateLimit.windowLimit > 0 && config.rateLimit.windowLimit <= 30);
  assert.deepEqual(config.rateLimit.aggregateBy, ['ip', 'domain']);
});

test('the cart refuses card payment above the same quantity the server accepts', () => {
  const m = read('js/shop.js').match(/cart\[id\]>(\d+)\)\)return 'Con la carta/);
  assert.ok(m, 'quantity check not found in js/shop.js');
  assert.equal(Number(m[1]), MAX_QTY);
});
