/** Shown in place of one block that failed; the rest of the homepage still works. */
export function BlockError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <p role="alert" className="rounded-md bg-raised px-4 py-3 text-sm">
      Couldn't load {title}.{' '}
      <button type="button" onClick={onRetry} className="font-medium text-accent hover:underline">
        Try again
      </button>
    </p>
  )
}
