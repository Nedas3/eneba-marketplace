const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })

/** Prices come from the API in cents: 1299 → "€12.99". */
export function formatPrice(cents: number): string {
  return euro.format(cents / 100)
}

const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "2022-02-25" → "25 Feb 2022". */
export function formatDate(isoDate: string): string {
  return longDate.format(new Date(`${isoDate}T00:00:00Z`))
}

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** ISO timestamp → "10 Dec 2026, 11:16" in the visitor's time zone. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}
