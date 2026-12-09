import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { useHealth } from '../lib/health'

export function HomePage() {
  const health = useHealth()

  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Hello from the frontend</h1>
      <ServerWakeNotice loading={health.isPending} />

      {health.isSuccess && (
        <p className="text-accent">
          API: {health.data.status} · database: {health.data.db} · trigram search:{' '}
          {health.data.pg_trgm ? 'enabled' : 'missing'}
        </p>
      )}
      {health.isError && <p className="text-red-400">Could not reach the API.</p>}
    </section>
  )
}
