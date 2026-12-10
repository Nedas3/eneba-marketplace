import { describe, expect, it } from 'vitest'
import css from './index.css?raw'

// The colours come from index.css itself, so changing a colour there re-runs these checks.
const color = (name: string): string => {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match) throw new Error(`--color-${name} not found in index.css`)
  return match[1]
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** `top` at `alpha` over `bottom`, like Tailwind's bg-deep/40. */
const blend = (top: string, alpha: number, bottom: string) =>
  '#' + rgb(top).map((c, i) => Math.round(alpha * c + (1 - alpha) * rgb(bottom)[i]).toString(16).padStart(2, '0')).join('')
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const page = color('page')
const backgrounds: Record<string, string> = {
  page,
  'surface (header)': color('surface'),
  'deep (cards, panels)': color('deep'),
  'filter box (deep/40)': blend(color('deep'), 0.4, page),
  'info box (deep/60)': blend(color('deep'), 0.6, page),
  'error box (danger/15)': blend(color('danger'), 0.15, page),
}
const texts = ['text', 'muted', 'accent', 'danger-text']

describe('theme contrast (WCAG AA, 4.5:1 for normal text)', () => {
  for (const [bgName, bg] of Object.entries(backgrounds)) {
    for (const text of texts) {
      it(`${text} on ${bgName}`, () => {
        expect(contrast(color(text), bg)).toBeGreaterThanOrEqual(4.5)
      })
    }
  }

  it.each(['page', 'surface', 'deep'])('success (discounts, stock) on %s', (bg) => {
    expect(contrast(color('success'), color(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it('dark text on yellow buttons', () => {
    expect(contrast(color('on-accent'), color('accent'))).toBeGreaterThanOrEqual(4.5)
  })

  it('white text on the bright purple buttons and pills (raised)', () => {
    expect(contrast(color('text'), color('raised'))).toBeGreaterThanOrEqual(4.5)
  })
})
