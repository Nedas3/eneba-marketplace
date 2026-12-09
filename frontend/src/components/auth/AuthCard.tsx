import type { ReactNode } from 'react'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto max-w-md space-y-6 rounded-md bg-deep p-8 shadow-card">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </section>
  )
}

/** Error for the whole form (rate limit, server unreachable). */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-md bg-danger/20 px-3 py-2 text-sm">
      {message}
    </p>
  )
}
