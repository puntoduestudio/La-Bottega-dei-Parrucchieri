export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

// Allowlist, not denylist: a test key, or a live key only with explicit consent. Whitespace or odd prefixes are refused.
const TEST_KEY = /^[sr]k_test_[A-Za-z0-9]+$/;
const LIVE_KEY = /^[sr]k_live_[A-Za-z0-9]+$/;

// Shared guard for every endpoint that opens a Stripe session: null means "payments are off".
// The redirect target comes from our own configuration, never from the request's Host header.
export function paymentsConfig(env) {
  const key = env.STRIPE_API_KEY;
  const origin = env.SITE_URL || env.URL;
  if (!key || !origin) return null;
  if (!TEST_KEY.test(key) && !(LIVE_KEY.test(key) && env.ALLOW_LIVE_PAYMENTS === '1')) return null;
  return { key, origin };
}
