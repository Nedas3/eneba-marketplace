/**
 * Where to go after logging in (?next=…). Only paths on this site are allowed,
 * so a link like /login?next=https://evil.example can't send users elsewhere.
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  return next
}
