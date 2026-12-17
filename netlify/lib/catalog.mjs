// Prices that are actually charged, in euro cents. The browser never sends a price.
// tests/catalog-drift.test.mjs fails if this disagrees with js/shop.js.
export const CATALOG = Object.freeze({
  'kit-lamellare': Object.freeze({ name: 'Kit Trattamento Lamellare', cents: 4990 }),
  'kit-ricci': Object.freeze({ name: 'Kit Ricci Perfetti', cents: 6990 }),
  'smooth-shampoo': Object.freeze({ name: 'Smooth Active Shampoo', cents: 1890 }),
  'smooth-conditioner': Object.freeze({ name: 'Smooth Active Conditioner', cents: 1890 }),
  'lamellare-shampoo': Object.freeze({ name: 'Shampoo Riparatore', cents: 1890 }),
  'lamellare-conditioner': Object.freeze({ name: 'Conditioner Riparatore', cents: 1890 }),
  'lamellare-lozione': Object.freeze({ name: 'Lozione Nutriente', cents: 1990 }),
  'curl-shampoo': Object.freeze({ name: 'Curl Control Shampoo', cents: 1890 }),
  'curl-disciplinante': Object.freeze({ name: 'Disciplinante Capelli Ricci', cents: 1990 }),
  'curl-rock': Object.freeze({ name: 'Curl Rock Ricci Perfetti', cents: 2090 }),
  'argan-essence': Object.freeze({ name: 'Argan Essence Maschera Nutriente', cents: 2290 })
});

// Home delivery, charged on the Stripe page. js/shop.js (SHIP) shows the same amount; tests/catalog-drift.test.mjs compares them.
export const SHIPPING = Object.freeze({ cents: 490, maxBusinessDays: 7 });

// Priced in the shop but held back from card payment until Fabio confirms its label with the distributor.
// The Kit Anti-crespo contains the Fluido Anticrespo.
export const NOT_SOLD_ONLINE = Object.freeze(['fluido-anticrespo', 'kit-anticrespo']);
