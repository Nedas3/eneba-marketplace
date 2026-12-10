import { Notice } from '../Notice'

/** Shown in place of one block that failed; the rest of the homepage still works. */
export function BlockError({ title, error, onRetry }: { title: string; error: unknown; onRetry: () => void }) {
  return (
    <Notice tone="error" error={error} onRetry={onRetry}>
      Couldn't load {title}.
    </Notice>
  )
}
