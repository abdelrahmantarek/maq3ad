import type { ReactNode } from 'react'
import type { Paged } from '../../lib/contract'
import { useText } from '../../lib/prefs'
import type { Query } from '../../lib/useQuery'
import { Empty, LoadError, Pager, SkeletonRows } from './States'

/** The states every list goes through: first load, failure, nothing found, and pages of rows. */
export function Results<T>({
  query,
  onPage,
  children,
  empty,
}: {
  query: Query<Paged<T>>
  onPage: (page: number) => void
  children: (rows: T[], busy: boolean) => ReactNode
  empty?: ReactNode
}) {
  const { t } = useText()
  const { data } = query
  if (query.error !== null && !query.loading) return <LoadError error={query.error} onRetry={query.reload} />
  if (!data) return <SkeletonRows />
  if (data.total === 0) return empty ?? <Empty title={t.states.empty} text={t.states.emptyHint} />
  return (
    <>
      {children(data.items, query.loading)}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={onPage} />
    </>
  )
}
