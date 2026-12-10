import { Link, useNavigate } from 'react-router'
import { Button } from '../components/Button'
import { useAuth } from '../lib/authContext'

/** Protected (see router): account details, link to order history, logout. */
export function AccountPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user) return null

  return (
    <section className="max-w-xl space-y-6">
      <title>Your account | playkeys</title>
      <h1 className="text-2xl font-bold">Your account</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-sm border border-line bg-deep p-6 text-sm">
        <dt className="text-muted">Name</dt>
        <dd>{user.name}</dd>
        <dt className="text-muted">Email</dt>
        <dd>{user.email}</dd>
      </dl>
      <p>
        <Link to="/orders" className="inline-flex h-11 items-center font-medium text-accent hover:underline">
          Order history
        </Link>
      </p>
      <Button
        variant="secondary"
        onClick={async () => {
          // Leave first: on a protected page, logging out first would send the
          // guard to the login page instead.
          navigate('/')
          await logout()
        }}
      >
        Log out
      </Button>
    </section>
  )
}
