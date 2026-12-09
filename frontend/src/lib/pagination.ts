export type PageItem = number | 'gap'

/**
 * Page numbers to show: the first, the last and current ±1, with a gap where
 * pages are skipped ("1 … 4 5 6 … 10"). A gap that would hide a single page
 * shows that page instead.
 */
export function pageItems(current: number, last: number): PageItem[] {
  const pages = [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((a, b) => a - b)

  const items: PageItem[] = []
  pages.forEach((page, index) => {
    const previous = pages[index - 1]
    if (previous !== undefined && page - previous === 2) items.push(previous + 1)
    else if (previous !== undefined && page - previous > 2) items.push('gap')
    items.push(page)
  })
  return items
}
