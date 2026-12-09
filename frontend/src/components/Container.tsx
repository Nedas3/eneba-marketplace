import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

/** Centered 1200px page column, like eneba.com. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-page px-4', className)}>{children}</div>
}
