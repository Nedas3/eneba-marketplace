const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })

/** Prices come from the API in cents: 1299 → "€12.99". */
export function formatPrice(cents: number): string {
  return euro.format(cents / 100)
}
