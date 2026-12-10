import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '../lib/cn'

/** Labelled input with its validation message announced to screen readers. */
export function TextField({
  label,
  error,
  className,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'h-11 w-full rounded-md bg-black/20 px-3 text-sm shadow-[inset_0_1px_3px_var(--color-deep)] outline-none placeholder:text-muted focus:ring-2 focus:ring-accent',
          error && 'ring-2 ring-danger',
        )}
        {...input}
      />
      {error && (
        <p id={errorId} className="text-xs text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}
