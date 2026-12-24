import { useState } from 'react'
import { Money } from '../../components/Money'
import { CourtPlan } from '../../components/ui/CourtPlan'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Badge, Empty, LoadError, Page, SkeletonRows } from '../../components/ui/States'
import { useText, useTitle } from '../../lib/prefs'
import { useSession } from '../auth/session'
import type { PanelPitch } from './api'
import { FacilityForm } from './components/FacilityForm'
import { PitchForm } from './components/PitchForm'
import { hoursLines } from './hoursText'
import { usePitches } from './usePitches'

export default function PitchesPage() {
  const text = useText()
  const { t, of, join, fill, count } = text
  useTitle(t.pitches.title)
  const query = usePitches()
  // Pitches, prices and hours are the admins' to change; the server refuses anyone else.
  const canEdit = useSession().user.role === 'admin'
  const [creating, setCreating] = useState<'pitch' | 'facility' | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const pitch = query.data?.find((p) => p.id === editing)

  const state = (p: PanelPitch) => (
    <Badge tone={p.active ? 'good' : 'warn'} icon={p.active ? 'check' : 'pause'}>
      {p.active ? t.pitches.active : t.pitches.inactive}
    </Badge>
  )
  const kind = (p: PanelPitch) => join(t.sports[p.sport], t.pitches.surfaces[p.surface], p.indoor ? t.pitches.indoor : t.pitches.outdoor)
  const prices = (p: PanelPitch) => (
    <span className="block text-sm">
      <span className="text-ink-2">{t.pitches.offPeak}</span> <Money minor={p.offPeak.totalMinor} className="font-semibold" />
      <br />
      <span className="text-ink-2">{t.pitches.peak}</span> <Money minor={p.peak.totalMinor} className="font-semibold" />
    </span>
  )
  const hours = (p: PanelPitch) => (
    <span className="grid gap-0.5 text-sm">
      {hoursLines(p.openingHours, text).map((line) => (
        <span key={line.days} className="whitespace-nowrap">
          <span className="text-ink-2">{line.days}</span> {line.time}
        </span>
      ))}
      {/* An hour is what everyone expects; anything else is worth saying. */}
      {p.slotMinutes !== 60 && <span className="text-ink-2">{fill(t.pitches.slotLength, { length: count(p.slotMinutes, t.pitches.minutes) })}</span>}
    </span>
  )

  return (
    <Page
      title={t.pitches.title}
      intro={canEdit ? t.pitches.intro : t.pitches.introReadOnly}
      actions={
        canEdit && (
          <>
            <Button icon="plus" onClick={() => setCreating('facility')}>
              {t.pitches.facility.create}
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setCreating('pitch')}>
              {t.pitches.create.action}
            </Button>
          </>
        )
      }
    >
      {!query.data && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
      {!query.data && query.error === null && <SkeletonRows />}
      {query.data?.length === 0 && <Empty icon="pitch" title={t.pitches.empty} text={t.pitches.emptyHint} />}
      {query.data && query.data.length > 0 && (
        <DataTable
          label={t.pitches.title}
          rows={query.data}
          open={canEdit ? (p) => setEditing(p.id) : undefined}
          openLabel={(p) => fill(t.pitches.edit.title, { name: of(p.name) })}
          columns={[
            {
              key: 'name',
              head: t.calendar.pitch,
              cell: (p) => (
                <span className="flex items-center gap-3">
                  <CourtPlan sport={p.sport} className="h-9 w-14" />
                  <span>
                    <span className="block font-semibold">{of(p.name)}</span>
                    <span className="text-sm text-ink-2">
                      {of(p.facility.name) === of(p.name) ? of(p.facility.area.name) : join(of(p.facility.name), of(p.facility.area.name))}
                    </span>
                  </span>
                </span>
              ),
            },
            { key: 'kind', head: t.pitches.sport, className: 'max-lg:hidden text-sm text-ink-2', cell: kind },
            { key: 'hours', head: t.pitches.hours, cell: hours },
            {
              // A tablet has no room for two columns of prices beside the full names.
              key: 'prices',
              head: t.pitches.prices,
              className: 'lg:hidden tabular whitespace-nowrap',
              cell: prices,
            },
            {
              key: 'offPeak',
              head: t.pitches.offPeak,
              className: 'max-lg:hidden tabular whitespace-nowrap',
              cell: (p) => <Money minor={p.offPeak.totalMinor} className="font-medium" />,
            },
            {
              key: 'peak',
              head: t.pitches.peak,
              className: 'max-lg:hidden tabular whitespace-nowrap',
              cell: (p) => <Money minor={p.peak.totalMinor} className="font-medium" />,
            },
            { key: 'state', head: t.bookings.status, cell: state },
          ]}
          phone={(p) => (
            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-start gap-3">
                <CourtPlan sport={p.sport} className="h-9 w-14" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{of(p.name)}</p>
                  <p className="text-sm text-ink-2">{kind(p)}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                {prices(p)}
                {state(p)}
              </div>
              {hours(p)}
            </div>
          )}
        />
      )}
      {canEdit && pitch && (
        <PitchForm
          key={`${pitch.id}:${pitch.version}`}
          pitch={pitch}
          feeRatePercent={pitch.feeRatePercent}
          onClose={() => setEditing(null)}
          onConflict={query.reload}
          onSaved={(saved) => {
            query.setData((query.data ?? []).map((p) => (p.id === saved.id ? saved : p)))
            setEditing(null)
          }}
          onPlaceChanged={query.reload}
        />
      )}
      {creating === 'pitch' && (
        <PitchForm
          feeRatePercent={query.data?.[0]?.feeRatePercent}
          onClose={() => setCreating(null)}
          onConflict={query.reload}
          onSaved={(saved) => {
            if (query.data) query.setData([...query.data, saved])
            else query.reload()
            setCreating(null)
          }}
          onPlaceChanged={query.reload}
        />
      )}
      {creating === 'facility' && (
        <FacilityForm onClose={() => setCreating(null)} onSaved={() => setCreating(null)} onAreaRenamed={query.reload} />
      )}
    </Page>
  )
}
