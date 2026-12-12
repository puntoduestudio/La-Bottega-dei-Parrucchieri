import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SITE = 'https://labottegadeiparrucchieripescara.it/';
const pages = readdirSync(new URL('..', import.meta.url)).filter(f => f.endsWith('.html'));
const indexable = pages.filter(p => !/<meta name="robots" content="noindex">/.test(read(p)));
const urlOf = p => SITE + (p === 'index.html' ? '' : p);

test('every indexable page has one title, a description and a canonical, and is in the sitemap', () => {
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual([...locs].sort(), indexable.map(urlOf).sort());
  for (const p of indexable) {
    const html = read(p);
    assert.equal(html.match(/<title>/g)?.length, 1, `${p} title`);
    assert.match(html, /<meta name="description" content="[^"]{50,}">/, `${p} description`);
    assert.ok(html.includes(`<link rel="canonical" href="${urlOf(p)}">`), `${p} canonical`);
    assert.ok(html.includes(`<meta property="og:url" content="${urlOf(p)}">`), `${p} og:url`);
  }
});

test('the salon data is valid JSON, the same on every page, and matches the footer', () => {
  const blocks = pages.flatMap(p => [...read(p).matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map(m => [p, m[1]]));
  const salons = blocks.map(([p, t]) => [p, JSON.parse(t)]).filter(([, j]) => j['@type'] === 'HairSalon');
  assert.deepEqual(salons.map(([p]) => p).sort(), ['contatti.html', 'index.html']);
  assert.deepEqual(salons[0][1], salons[1][1]);
  const ld = salons[0][1], foot = read('index.html').match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.ok(foot.includes(ld.address.streetAddress) && foot.includes(ld.address.postalCode));
  assert.ok(foot.includes(`tel:${ld.telephone.replace(/ /g, '')}`));
  assert.ok(foot.includes(ld.email));
});

test('llms.txt is published and its prices match the shop', () => {
  assert.match(read('netlify.toml'), /cp -R [^"]*\bllms\.txt\b[^"]* dist\//);
  const src = read('js/shop.js');
  const P = new Function('F', `return [${src.match(/const P=\[([\s\S]*?)\n {2}\];\n {2}const byId/)[1]}]`)('F');
  const listed = Object.fromEntries([...read('llms.txt').matchAll(/^- (.+?)(?: \([^)]*\))?: € (\d+,\d\d)$/gm)].map(m => [m[1], m[2]]));
  const priced = P.filter(p => p.p != null);
  assert.deepEqual(Object.keys(listed).sort(), priced.map(p => p.n).sort());
  for (const p of priced) assert.equal(listed[p.n], p.p.toFixed(2).replace('.', ','), p.n);
});

test('every page has the logo favicon and Apple icon, and favicon.ico is published', () => {
  assert.match(read('netlify.toml'), /cp -R [^"]*\bfavicon\.ico\b[^"]* dist\//);
  for (const p of pages) {
    const html = read(p);
    assert.ok(html.includes('<link rel="icon" href="img/favicon.png" type="image/png" sizes="96x96">'), `${p} favicon`);
    assert.ok(html.includes('<link rel="apple-touch-icon" href="img/apple-touch-icon.png">'), `${p} apple icon`);
  }
});

test('the shipping cost and time are the same in the cart, the sale conditions and llms.txt', () => {
  const src = read('js/shop.js');
  const ship = Number(src.match(/const SHIP=([\d.]+)/)[1]);
  const price = ship.toFixed(2).replace('.', ',') + ' €';
  for (const [f, text] of [['js/shop.js', src], ['condizioni.html', read('condizioni.html')], ['llms.txt', read('llms.txt')]]) {
    assert.ok(text.includes(price), `${f} shows ${price}`);
    if (f !== 'js/shop.js' || text.includes('giorni lavorativi')) assert.match(text, /entro 7 giorni lavorativi/, `${f} delivery time`);
  }
});

// labottegadeiparrucchieri.it (without "pescara") expired and was registered by a third party on 3 Dec 2026:
// mail to it never reaches the salon, so no published file may point to it again.
test('no page uses the lost domain labottegadeiparrucchieri.it', () => {
  for (const f of [...pages, 'llms.txt', 'js/shop.js', 'js/site.js']) {
    assert.doesNotMatch(read(f), /[@./]labottegadeiparrucchieri\.it/, f);
  }
});

test('Google shop data promises the same delivery time and return window as the sale conditions', () => {
  const src = read('js/shop.js'), cond = read('condizioni.html');
  const max = name => Number(src.match(new RegExp(name + ':days\\(\\d+,(\\d+)\\)'))[1]);
  const delivery = Number(cond.match(/entro (\d+) giorni lavorativi/)[1]);
  assert.equal(max('handlingTime') + max('transitTime'), delivery, 'handling + transit = days in condizioni');
  assert.equal(Number(src.match(/merchantReturnDays:(\d+)/)[1]), Number(cond.match(/Hai (\d+) giorni dal giorno in cui ricevi/)[1]));
  assert.match(src, /shippingRate:\{'@type':'MonetaryAmount',value:SHIP\.toFixed\(2\)/, 'shipping rate comes from SHIP');
  assert.match(src, /shippingDetails:shipping,hasMerchantReturnPolicy:returns/, 'every offer carries both');
});
