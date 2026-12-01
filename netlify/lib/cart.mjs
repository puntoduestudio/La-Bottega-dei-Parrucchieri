export const MAX_QTY = 10;
export const MAX_LINES = 20;

const fail = (code, ids) => ({ ok: false, code, ...(ids ? { ids } : {}) });

// cart: { productId: quantity } straight from the browser (untrusted).
// Returns the priced lines computed from the server catalog, or a coded failure.
export function priceCart(cart, catalog) {
  if (cart === null || typeof cart !== 'object' || Array.isArray(cart)) return fail('bad_cart');
  const ids = Object.keys(cart);
  if (ids.length === 0 || ids.length > MAX_LINES) return fail('bad_cart');

  const unknown = ids.filter(id => !Object.hasOwn(catalog, id));
  if (unknown.length) return fail('unknown_product', unknown);

  const badQty = ids.filter(id => !Number.isInteger(cart[id]) || cart[id] < 1 || cart[id] > MAX_QTY);
  if (badQty.length) return fail('bad_quantity', badQty);

  const lines = ids.map(id => ({ id, qty: cart[id], name: catalog[id].name, cents: catalog[id].cents }));
  const total = lines.reduce((sum, l) => sum + l.cents * l.qty, 0);
  return { ok: true, lines, total };
}
