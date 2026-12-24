import { Button } from '../../../components/ui/Button'
import { SelectField } from '../../../components/ui/Field'
import { ActionError } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import type { Query } from '../../../lib/useQuery'

/** Chooses an area or a facility, with a way to add one that is missing and to change the chosen one. */
export function PlaceSelect<Place extends { id: string }>({
  words,
  places,
  nameOf,
  value,
  onChange,
  error,
  onCreate,
  onEdit,
}: {
  words: { label: string; create: string; edit: string }
  places: Query<Place[]>
  nameOf: (place: Place) => string
  value: string
  onChange: (id: string) => void
  error: string | null
  onCreate: () => void
  onEdit: () => void
}) {
  const { t } = useText()
  return (
    // A long name is cut short in the field instead of widening the form.
    <div className="min-w-0">
      <SelectField label={words.label} value={value} onChange={(e) => onChange(e.target.value)} error={error}>
        <option value="">{t.pitches.choose}</option>
        {places.data?.map((place) => (
          <option key={place.id} value={place.id}>
            {nameOf(place)}
          </option>
        ))}
      </SelectField>
      {!places.data && places.error !== null && (
        <div className="mt-2 grid justify-items-start gap-2">
          <ActionError error={places.error} />
          <Button small icon="refresh" onClick={places.reload}>
            {t.actions.retry}
          </Button>
        </div>
      )}
      {/* Their icons, not their boxes, stand under the edge of the field. */}
      <div className="-ms-3 mt-1 flex flex-wrap gap-x-1">
        <Button small variant="quiet" icon="plus" disabled={!places.data} onClick={onCreate}>
          {words.create}
        </Button>
        {value && (
          <Button small variant="quiet" icon="edit" onClick={onEdit}>
            {words.edit}
          </Button>
        )}
      </div>
    </div>
  )
}
