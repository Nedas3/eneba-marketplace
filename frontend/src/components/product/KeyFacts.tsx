import type { ReactNode } from 'react'
import type { NamedRef, Offer } from '../../lib/types'

/** Three short facts under the gallery: what you get, where it activates, where it works. */
export function KeyFacts({ offers }: { offers: Offer[] }) {
  const platforms = names(offers.map((offer) => offer.platform))
  const regions = names(offers.map((offer) => offer.region))

  return (
    <ul aria-label="Key facts" className="grid gap-4 sm:grid-cols-3">
      <Fact icon={<KeyIcon />} title="Digital key">
        Shown on your order page right after payment
      </Fact>
      <Fact icon={<PadIcon />} title={platforms.length === 1 ? 'Platform' : 'Platforms'}>
        Activate on {platforms.join(', ')}
      </Fact>
      <Fact icon={<GlobeIcon />} title={regions.length === 1 ? 'Region' : 'Regions'}>
        {regions.join(', ')}: check the offer's region before buying
      </Fact>
    </ul>
  )
}

function Fact({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-0.5 shrink-0 text-accent">
        {icon}
      </span>
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted">{children}</p>
      </div>
    </li>
  )
}

function names(refs: NamedRef[]): string[] {
  return [...new Set(refs.map((ref) => ref.name))].sort((a, b) => a.localeCompare(b))
}

const iconProps = {
  viewBox: '0 0 24 24',
  className: 'size-7 fill-none stroke-current stroke-[1.6]',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function KeyIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M16 7l3 3M14 9l2 2" />
    </svg>
  )
}

function PadIcon() {
  return (
    <svg {...iconProps}>
      <path d="M7 7h10a5 5 0 0 1 4.6 7l-.9 2.2a2.5 2.5 0 0 1-4.2.6L14.5 15h-5l-2 1.8a2.5 2.5 0 0 1-4.2-.6L2.4 14A5 5 0 0 1 7 7Z" />
      <path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 12.5h.01" />
    </svg>
  )
}

function GlobeIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  )
}
