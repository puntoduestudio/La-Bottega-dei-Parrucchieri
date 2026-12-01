/* Ritorno da Stripe: il pagamento è avvenuto sulla loro pagina, svuota il carrello salvato. Lo stato vero dell'ordine è su Stripe. */
if (new URLSearchParams(location.search).get('paid') === '1') {
  try { localStorage.removeItem('bottega-cart'); } catch (e) { /* storage non disponibile: niente da svuotare */ }
}
