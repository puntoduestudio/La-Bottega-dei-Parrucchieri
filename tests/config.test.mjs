import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { config } from '../netlify/functions/create-checkout.mjs';
import { MAX_QTY } from '../netlify/lib/cart.mjs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// The site publishes a copy of the public files only: repo files must never be in it, in any letter case.
test('server code, tests and package files are not published', () => {
  const toml = read('netlify.toml');
  assert.match(toml, /^\s*publish = "dist"$/m);
  const copied = toml.match(/command = "rm -rf dist && mkdir dist && cp -R (.+) dist\/"/)[1].split(' ');
  for (const item of copied) assert.doesNotMatch(item, /^(readme|tools|tests|netlify|node_modules|package|research|\.)/i, item);
  assert.ok(copied.includes('*.html') && copied.includes('js') && copied.includes('css'));
});

test('every page and asset the HTML links to is inside the published copy', () => {
  const pages = readdirSync(new URL('..', import.meta.url)).filter(f => f.endsWith('.html'));
  for (const page of pages) {
    for (const [, ref] of read(page).matchAll(/(?:src|href)="([^"#?]+)/g)) {
      if (ref.includes(":")) continue;
      const top = ref.replace(/^\//, '').split('/')[0];
      assert.ok(top.endsWith('.html') || ['css', 'js', 'img', 'fonts', ''].includes(top), `${page} links to ${ref}`);
    }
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
