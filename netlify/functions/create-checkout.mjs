import Stripe from 'stripe';
import { makeCheckoutHandler } from '../lib/checkout.mjs';

export default makeCheckoutHandler({ createClient: key => new Stripe(key), env: process.env });

// Opening a Checkout Session costs nothing, but a bot could flood the salon's Stripe with them.
export const config = {
  path: '/api/create-checkout',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};
