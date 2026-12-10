import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { TextField } from '../components/TextField'
import { AuthCard, FormError } from '../components/auth/AuthCard'
import { useAuth, type RegisterInput } from '../lib/authContext'
import { describeError } from '../lib/errors'
import { safeNext } from '../lib/redirect'

export function RegisterPage() {
  const { register, status } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))

  const [form, setForm] = useState<RegisterInput>({ name: '', email: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'authenticated') return <Navigate to={next} replace />

  const field = (key: keyof RegisterInput) => ({
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }),
    error: errors[key],
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrors({})
    setFormError(null)
    try {
      await register(form)
    } catch (error) {
      const described = describeError(error)
      setErrors(described.fields)
      setFormError(described.form)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Create an account">
      <title>Create an account | playkeys</title>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <TextField label="Name" autoComplete="name" required maxLength={100} {...field('name')} />
        <TextField label="Email" type="email" autoComplete="email" required {...field('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="At least 8 characters"
          {...field('password')}
        />
        <TextField
          label="Repeat password"
          type="password"
          autoComplete="new-password"
          required
          {...field('password_confirmation')}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
        <ServerWakeNotice loading={submitting} />
      </form>

      <p className="text-sm text-muted">
        Already have an account?{' '}
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="-my-3 inline-block py-3 font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  )
}
