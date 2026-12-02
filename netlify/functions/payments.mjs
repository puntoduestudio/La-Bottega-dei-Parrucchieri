import { json, paymentsConfig } from '../lib/http.mjs';

// Tells the shop whether to show «Paga con carta». Same guard as create-checkout, no Stripe call, no key in the answer.
export default () => json({ card: paymentsConfig(process.env) !== null });

export const config = { path: '/api/payments' };
