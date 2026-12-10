/** Store shortcuts for the header and footer; each is an ordinary store filter or sort. */
export const CATEGORIES = [
  { label: 'All products', to: '/store' },
  { label: 'Games', to: '/store?type=game' },
  { label: 'DLCs', to: '/store?type=dlc' },
  { label: 'Gift cards', to: '/store?type=gift_card' },
  { label: 'Subscriptions', to: '/store?type=subscription' },
  { label: 'New releases', to: '/store?sort=newest' },
] as const
