# Go-live: real card payments, then Google Merchant Center

Written 12 Dec 2026 on branch `feat/card-home-delivery`. Nothing here is pushed or switched on. Each step needs a yes from Manuel in chat.

Done means: the shop takes real card payments on https://labottegadeiparrucchieripescara.it and Google can list the 11 online products in the Shopping tab. Must not break: the WhatsApp ordering, and the rule that the shop never shows a card button it cannot honour.

## Where things stand (checked 12 Dec 2026)

| Thing | State | How I know |
|---|---|---|
| Live shop | Card button is hidden, orders go through WhatsApp only | `GET /api/payments` on the live site answers `{"card":false}`; `POST /api/create-checkout` answers 503 `payments_off` |
| "Demo", "prova", "test" wording on live pages | None. The only hits are "prova in salone" (bridal trial) and a legal phrase | curl of all 9 pages plus `js/shop.js`, grep |
| Code for card payment | Already on `main` (commit 8051d94, hide-until-key e1e94cf): Stripe hosted Checkout, server-priced, rate limited, pickup only | read `netlify/lib/checkout.mjs`, `http.mjs`, tests |
| Stripe key in production | None valid, so card stays off | live `/api/payments` says false. Memory note (1 Dec) says the sandbox key sits in the Branch deploys context only |
| Webhook | None, on purpose. Stripe is the order record, Fabio fulfils from the Stripe app | `checkout.mjs` comment |
| Home delivery by card | Not possible on `main`. Cart offers 4,90 EUR shipping, but «Paga con carta» is blocked for it, so a home order can only go through WhatsApp | `payBlock` in `js/shop.js` on main |

The only things between today and real pickup payments are server settings, not code.

## What this branch adds (`feat/card-home-delivery`, commit 14b243a)

Why: Google's checkout guidance says price and extra fees must stay the same from the feed to the end of checkout, and Google may try to complete the checkout. A 4,90 EUR shipping that cannot be paid on the site is a mismatch. Source: Google Merchant Center help, "Checkout requirements and best practices".

- `delivery: 'home'` is accepted by `/api/create-checkout`. Stripe collects an Italian address and charges one flat rate set on the server (`SHIPPING` in `netlify/lib/catalog.mjs`: 490 cents, up to 7 business days). The browser never sends the amount.
- The cart lets the customer pay by card for home delivery; the total already included the shipping.
- Wording: `condizioni.html`, `privacy.html` (address now collected by Stripe), `llms.txt`, `shop.html`, `success.html`.
- Tests: 34 pass (was 31). New ones: pickup adds no shipping, home adds exactly one 490 rate, a shipping amount sent by the browser is ignored, cart and server shipping stay equal.
- Checked locally in Chrome against a fake Stripe client (no network, no real key). With a key: card button shown, pickup total 37,80 EUR, home total 42,70 EUR, request body `{"cart":{"smooth-shampoo":2},"delivery":"home"}`, the server built a session with an IT address, a 490 EUR rate and a 7 business day estimate. Without a key: no card button, no card text, only «Invia l'ordine su WhatsApp».
- Not checked: a real Stripe sandbox session with shipping. See step 3 below.

If Manuel or Fabio would rather keep card payment pickup-only for now, do not merge this commit: pickup payments work from `main` as it is. The cost is the Merchant Center mismatch above.

## Checklist

### A. Stripe and the server

| # | Who | Step |
|---|---|---|
| 1 | Fabio, via Sara | Confirm in the Stripe app that the account is fully activated for live payments (identity, bank account, public business details with the ditta name). Pick instant-only payment methods: Klarna, Satispay and Amazon Pay were on as of 1 Dec. Turn on receipt emails for customers and payment notifications in the Stripe app. |
| 2 | Manuel | Merge or push `feat/card-home-delivery` to a Netlify branch deploy first (add the branch in Netlify branch deploys, which listed only `feat/stripe-checkout`). Ask me first: it is a push. |
| 3 | Manuel (I can guide) | On the branch deploy with the sandbox key, pay once with test card 4242 for pickup and once for home delivery. Check the Stripe sandbox shows the address, the 4,90 EUR rate and the metadata, and that you land on `success.html`. |
| 4 | Manuel | In the Stripe Dashboard of Fabio's account, create a restricted live key, permission Checkout Sessions write only, name it `bottega-checkout-live`. It will be used only by the Netlify function `create-checkout`. Copy it with the clipboard, never into chat. |
| 5 | Manuel | In Netlify, Production context, Functions scope: set `STRIPE_API_KEY` to that key and `ALLOW_LIVE_PAYMENTS` to `1`. Make sure no branch-deploy `SITE_URL` value leaks into Production; Netlify's own `URL` is used when `SITE_URL` is empty. |
| 6 | Manuel (ask me first) | Merge to `main` and let Netlify deploy. Env changes only apply after a deploy. |
| 7 | Manuel | Open `https://labottegadeiparrucchieripescara.it/api/payments`. It must say `{"card":true}`. If it says false, the key shape, the live flag or the URL is wrong; the shop stays on WhatsApp meanwhile, nothing breaks. |
| 8 | Manuel with Fabio | One real payment of the cheapest product (Smooth Active Shampoo, 18,90 EUR), then refund it in the Stripe Dashboard. This is real money and a real card: only with Manuel's yes in chat. Stripe does not return its fee on a refunded payment. |
| 9 | Fabio's accountant | How to record online sales and what receipt to issue. Open item from 1 Dec, not answered in the repo. |

### B. Merchant Center

| # | Who | Step |
|---|---|---|
| 10 | Manuel with Fabio | Create the Merchant Center account for the ditta (legal name, address, P.IVA 02187890682 as on the site). Account creation: only with Manuel's yes. |
| 11 | Manuel | Claim the website. The property is already verified in Search Console (Manuel's Google account), so use that route. |
| 12 | Manuel | Settings: country Italy, language Italian, currency EUR. Shipping: one flat rate 4,90 EUR for Italy plus free pickup, as in `condizioni.html`. Returns: 14 days, return shipping paid by the customer, as in `condizioni.html`. Both must match what the pages say. |
| 13 | Me, after Manuel's yes | Product data. Choose a route: automatic from the page's structured data, or a feed file. 11 products qualify: the ones in `netlify/lib/catalog.mjs`. The rest are «Prezzo in salone» or held back, and stay out. |
| 14 | Manuel | Business contact for Merchant Center and the footer: the site email `pescara@labottegadeiparrucchieri.it` is on a domain a stranger registered on 3 Dec and is undeliverable. Decide which address to publish. Withdrawal notices addressed there currently go nowhere. The SEO session reports Sara was asked on WhatsApp for the right address; this is a go-live blocker, and the legal pages and structured data still carry the old one. |

## Search Console emails (read 12 Dec, sender sc-noreply, 4 to 7 Dec)

| Email | What Google said | State now |
|---|---|---|
| 4 Dec, Product snippets | Critical: must give "offers", "review" or "aggregateRating". Non-critical: missing "aggregateRating", "review" | Critical fixed by commit 14f8aa1 (5 Dec): only priced products get a Product with an Offer. The live `js/shop.js` has it. |
| 6 Dec, validation failed | Some pages still hit the critical issue | Sent the morning after the fix went live, so it probably saw old pages. Unverified. Cheapest check: Search Console, Product snippets, "Validate fix" again, and inspect the live URL of `shop.html`. The data is added by JavaScript, which Google renders but slower. |
| 4 Dec, Merchant listings | Non-critical: missing `hasMerchantReturnPolicy` and `shippingDetails` inside `offers` | Still missing. They are in the SEO session's file (`js/shop.js` JSON-LD, session local_b3d34de9), so I left them. Values can come from `condizioni.html` once Fabio confirms questions 1 to 4. |
| 7 Dec, indexing | Not indexed: page with redirect, alternate page with canonical | Not a product-markup issue. Likely the old domain redirect and `www`/`.html` variants. Left to the SEO session. |

Never add `aggregateRating` or `review`: the site has no real product reviews. The two non-critical warnings stay until there are some.

Fields still to give for a Merchant Center listing, per product: price (have), availability (have), image (have, 800 px), brand (have), description (have), `gtin` or `mpn` (not in the repo, see question 5), return policy and shipping details (see above), one URL per product (see risk below).

Risk, unverified: products open in a pop-up on `shop.html`, so no product has its own page or URL. Google wants the feed link to land on a page showing that product with its price. Anchors like `shop.html#kit` may be accepted, but I could not confirm it. The safe fix is one small page per product; it is a separate piece of work for the SEO session.

## Questions for Fabio (draft, not sent)

Nothing below is invented; where the repo already holds a number, it came from the session of 9 Dec and I found no sign Fabio confirmed it.

1. La spedizione a casa costa 4,90 € per tutta l'Italia, isole e Calabria comprese, qualunque sia il numero di prodotti?
2. «Entro 7 giorni lavorativi» comprende la preparazione del pacco e il viaggio del corriere? Con quale corriere spedisci?
3. Spedisci solo in Italia? (Il sito ora accetta indirizzi solo italiani.)
4. Il reso lo paga il cliente, come scritto nelle condizioni, o lo paghi tu?
5. I flaconi hanno il codice a barre (EAN) stampato? Ci serve per Google. La linea Bottega è un tuo marchio o di un distributore?
6. Il Fluido Anticrespo e il Kit Anti-crespo restano fuori dalla vendita online finché non confermi l'etichetta con il distributore: è ancora così?

## Open items I could not settle

- Whether the key and Netlify scopes are still as the 1 Dec memory note says. I did not read Netlify settings, so no key value was touched or seen.
- Whether the 6 Dec Search Console failure clears on re-validation.
- Whether Google accepts `shop.html#id` links as product pages.
