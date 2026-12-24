import { Link, useNavigate } from 'react-router'
import { buttonClass } from '../../components/ui/buttonClass'
import { DataTable } from '../../components/ui/DataTable'
import { Icon } from '../../components/ui/Icon'
import { Badge, Empty, LoadError, Page, SkeletonRows } from '../../components/ui/States'
import { useTitle } from '../../lib/prefs'
import { useQuery } from '../../lib/useQuery'
import { stadiumsApi, type PanelStadium } from './api'
import { ActiveBadge } from './components/ActiveBadge'
import { useStadiumText } from './useStadiumText'

export default function StadiumsPage() {
  const { s, of, fill, count } = useStadiumText()
  useTitle(s.title)
  const navigate = useNavigate()
  const query = useQuery('stadiums', (signal) => stadiumsApi.list(signal))

  const capacity = (x: PanelStadium) => (
    <span className="block">
      <span className="block font-medium whitespace-nowrap">{count(x.sellableSeats, s.seats)}</span>
      {x.seatCount > x.sellableSeats && (
        <span className="text-sm text-ink-2">{count(x.seatCount - x.sellableSeats, s.closedSeats)}</span>
      )}
    </span>
  )
  const categories = (x: PanelStadium) => (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span aria-hidden="true" className="flex">
        {x.categories.map((c) => (
          <span key={c.id} className="-me-1 size-4 rounded-full border-2 border-surface" style={{ background: c.color }} />
        ))}
      </span>
      <span className="ms-1 text-sm">{count(x.categories.length, s.categoryCount)}</span>
    </span>
  )

  const create = (
    <Link to="/stadiums/new" className={buttonClass('primary')}>
      <Icon name="plus" />
      {s.create}
    </Link>
  )

  return (
    <Page title={s.title} intro={s.intro} actions={create}>
      {!query.data && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
      {!query.data && query.error === null && <SkeletonRows rows={4} />}
      {query.data?.length === 0 && <Empty icon="stadium" title={s.empty} text={s.emptyHint} />}
      {query.data && query.data.length > 0 && (
        <DataTable
          label={s.title}
          rows={query.data}
          open={(x) => void navigate(`/stadiums/${x.id}`)}
          openLabel={(x) => fill(s.open, { name: of(x.name) })}
          columns={[
            {
              key: 'name',
              head: s.columns.name,
              cell: (x) => (
                <>
                  <span className="block font-semibold">{of(x.name)}</span>
                  <span className="text-sm text-ink-2">{of(x.city)}</span>
                </>
              ),
            },
            { key: 'capacity', head: s.columns.capacity, cell: capacity },
            { key: 'categories', head: s.columns.categories, cell: categories },
            { key: 'matches', head: s.columns.matches, className: 'max-lg:hidden', cell: (x) => count(x.upcomingMatches, s.matchCount) },
            { key: 'state', head: s.columns.state, cell: (x) => <ActiveBadge active={x.active} /> },
          ]}
          phone={(x) => (
            <div className="grid grid-cols-1 gap-2">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                <div className="min-w-0">
                  <p className="font-semibold">{of(x.name)}</p>
                  <p className="text-sm text-ink-2">{of(x.city)}</p>
                </div>
                <ActiveBadge active={x.active} />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
                {capacity(x)}
                {categories(x)}
              </div>
              {x.upcomingMatches > 0 && (
                <p>
                  <Badge>{count(x.upcomingMatches, s.matchCount)}</Badge>
                </p>
              )}
            </div>
          )}
        />
      )}
    </Page>
  )
}
