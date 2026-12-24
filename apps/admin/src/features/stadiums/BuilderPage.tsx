import { useParams } from 'react-router'
import { LoadError, SkeletonRows } from '../../components/ui/States'
import { useQuery } from '../../lib/useQuery'
import { stadiumsApi } from './api'
import { Builder } from './components/Builder'

/** The builder, for a new stadium or for the layout of one that exists. */
export default function BuilderPage() {
  const { id } = useParams()
  const query = useQuery(id ?? null, (signal) => stadiumsApi.get(id ?? '', signal))
  if (!id) return <Builder key="new" />
  if (query.data) return <Builder key={id} stadium={query.data} onConflict={query.reload} />
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7">
      {query.error !== null ? <LoadError error={query.error} onRetry={query.reload} /> : <SkeletonRows rows={6} />}
    </div>
  )
}
