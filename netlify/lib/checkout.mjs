import { CATALOG } from './catalog.mjs';
import { priceCart } from './cart.mjs';
import { json, paymentsConfig } from './http.mjs';

const MAX_BODY_BYTES = 4096;
// Tags every session for the Stripe Dashboard (API 2026-03-25 or later): label plus 8 random letters.
const INTEGRATION_IDENTIFIER = 'bottega-shop-qvhtmzra';
const CLIENT_ERRORS = { unknown_product: 422, bad_quantity: 422, bad_cart: 400 };

// Browser sends { cart: { id: qty }, delivery: 'pickup' }. Nothing else is read.
// Personal data (name, email, phone, card) is collected by Stripe's hosted page, never by this function.
// Stripe is the record of the order: the salon prepares it from the paid payment in the Stripe app.
export function makeCheckoutHandler({ createClient, env, log = console.error }) {
  return async function handler(req) {
    if (req.method !== 'POST') return json({ code: 'method_not_allowed' }, 405);

    const cfg = paymentsConfig(env);
    if (!cfg) return json({ code: 'payments_off' }, 503);
    const { key, origin } = cfg;

    if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) return json({ code: 'too_large' }, 413);
    const raw = await req.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return json({ code: 'too_large' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ code: 'bad_json' }, 400); }

    if (body?.delivery !== 'pickup') return json({ code: 'pickup_only' }, 422);
    const priced = priceCart(body?.cart, CATALOG);
    if (!priced.ok) return json({ code: priced.code, ids: priced.ids }, CLIENT_ERRORS[priced.code] ?? 400);

    try {
      const session = await createClient(key).checkout.sessions.create({
        mode: 'payment',
        submit_type: 'pay',
        locale: 'it',
        integration_identifier: INTEGRATION_IDENTIFIER,
        line_items: priced.lines.map(l => ({
          quantity: l.qty,
          price_data: { currency: 'eur', unit_amount: l.cents, product_data: { name: l.name } }
        })),
        // The salon calls or messages the customer when the order is ready for pickup.
        phone_number_collection: { enabled: true },
        custom_text: { submit: { message: "Ritiro in salone, Piazza Garibaldi 13. Ti scriviamo quando l'ordine è pronto." } },
        metadata: { cart: JSON.stringify(Object.fromEntries(priced.lines.map(l => [l.id, l.qty]))), delivery: 'pickup' },
        success_url: `${origin}/success.html?paid=1`,
        cancel_url: `${origin}/shop.html`
      });
      return json({ url: session.url });
    } catch (err) {
      log('checkout failed', err?.type ?? 'unknown');
      return json({ code: 'stripe_error' }, 502);
    }
  };
}
