import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { TextField } from '../components/TextField'
import { AuthCard, FormError } from '../components/auth/AuthCard'
import { useAuth } from '../lib/authContext'
import { describeError } from '../lib/errors'
import { safeNext } from '../lib/redirect'

/** Shown on the login page so reviewers can try the site without registering. */
const DEMO = { email: 'demo@example.com', password: 'demo-password' }

export function LoginPage() {
  const { login, status } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Logged in (now or already): go where the user was heading.
  if (status === 'authenticated') return <Navigate to={next} replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrors({})
    setFormError(null)
    try {
      await login(email, password)
    } catch (error) {
      const described = describeError(error)
      setErrors(described.fields)
      setFormError(described.form)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Log in">
      <title>Log in | playkeys</title>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </Button>
        <ServerWakeNotice loading={submitting} />
      </form>

      <p className="rounded-sm border border-line bg-page/40 px-3 py-2 text-xs text-muted">
        Demo account: {DEMO.email} / {DEMO.password}{' '}
        <button
          type="button"
          onClick={() => {
            setEmail(DEMO.email)
            setPassword(DEMO.password)
          }}
          className="h-11 px-1 font-medium text-accent hover:underline"
        >
          Fill in
        </button>
      </p>

      <p className="text-sm text-muted">
        New here?{' '}
        <Link to={`/register?next=${encodeURIComponent(next)}`} className="-my-3 inline-block py-3 font-medium text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </AuthCard>
  )
}
