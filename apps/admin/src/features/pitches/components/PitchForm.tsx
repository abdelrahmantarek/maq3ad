import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { SelectField, Switch, TextField } from '../../../components/ui/Field'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { useQuery } from '../../../lib/useQuery'
import { pitchesApi, type Facility, type PanelPitch, type PitchChanges, type Sport, type Surface } from '../api'
import { changesOf, draftOf, fieldsOf, problemsOf, type PitchDraft, type PitchField, type Problem } from '../draft'
import {
  DESCRIPTION_LENGTH, MAX_PLAYERS, MAX_PRICE_MINOR, MIN_PLAYERS, NAME_LENGTH, SLOT_COUNTS, SLOT_LENGTHS, SPORTS, SURFACES,
} from '../limits'
import { refusal } from '../refusal'
import { BothLanguages } from './BothLanguages'
import { columns } from './columns'
import { FacilityForm } from './FacilityForm'
import { PeakTimes } from './PeakTimes'
import { PlaceSelect } from './PlaceSelect'
import { WeekHours } from './WeekHours'

/** Adds a pitch, or changes everything about one except the facility it stands in. */
export function PitchForm({
  pitch,
  feeRatePercent,
  onClose,
  onSaved,
  onConflict,
  onPlaceChanged,
}: {
  pitch?: PanelPitch
  /** The service fee customers pay on top, when it is known. */
  feeRatePercent?: number
  onClose: () => void
  onSaved: (pitch: PanelPitch) => void
  onConflict: () => void
  /** A facility or an area was changed from here; other pitches may show it too. */
  onPlaceChanged: () => void
}) {
  const { t, of, fill, join, number, count, money } = useText()
  const words = t.pitches.form
  const facilities = useQuery(pitch ? null : 'facilities', (signal) => pitchesApi.facilities(signal))
  const [facilityId, setFacilityId] = useState(pitch?.facility.id ?? '')
  const facility = pitch?.facility ?? facilities.data?.find((f) => f.id === facilityId)
  const [facilityForm, setFacilityForm] = useState<'new' | 'chosen' | null>(null)
  const [draft, setDraft] = useState<PitchDraft>(() => draftOf(pitch))
  const [active, setActive] = useState(pitch?.active ?? true)
  const [checked, setChecked] = useState(false)
  const set = (changes: Partial<PitchDraft>) => setDraft({ ...draft, ...changes })

  const problems = problemsOf(draft, !pitch)
  const save = useAction(
    (changes: PitchChanges | null, requestId) =>
      pitch && changes ? pitchesApi.update(pitch.id, changes) : pitchesApi.create({ ...fieldsOf(draft), facilityId, requestId }),
    (error) => {
      if (isApiError(error, 'version_conflict')) {
        toast(t.errors.version_conflict, 'bad')
        onConflict()
      }
    },
  )

  async function submit() {
    setChecked(true)
    if (!facilityId || Object.keys(problems).length > 0) return
    const changes = pitch ? changesOf(pitch, fieldsOf(draft), active) : null
    if (pitch && !changes) return onClose()
    const saved = await save.start(changes)
    if (!saved) return
    toast(fill(pitch ? t.pitches.edit.done : t.pitches.create.done, { name: of(saved.name) }))
    onSaved(saved)
  }

  const between = { from: number(MIN_PLAYERS), to: number(MAX_PLAYERS) }
  const said: Record<Problem, string | null> = {
    required: t.form.required,
    players: fill(t.pitches.problems.players, between),
    money: t.form.invalidMoney,
    tooMuch: fill(t.pitches.problems.tooMuch, { max: money(MAX_PRICE_MINOR) }),
    noDays: t.pitches.problems.noDays,
    overlap: t.pitches.problems.overlap,
    // Said beside the peak time itself.
    rule: null,
  }
  const refused = (field: string) => refusal(save.error, field, t)
  const errorOf = (field: PitchField) => {
    const problem = checked ? problems[field] : undefined
    return problem ? said[problem] : refused(field)
  }
  const booked = isApiError(save.error, 'pitch_has_bookings')

  const facilitySaved = (saved: Facility) => {
    if (facilityForm === 'chosen') {
      if (!pitch) facilities.setData((facilities.data ?? []).map((f) => (f.id === saved.id ? saved : f)))
      onPlaceChanged()
    } else {
      facilities.setData([...(facilities.data ?? []), saved])
      setFacilityId(saved.id)
    }
    setFacilityForm(null)
  }

  return (
    <>
      <Dialog
        wide
        title={pitch ? fill(t.pitches.edit.title, { name: of(pitch.name) }) : t.pitches.create.action}
        onClose={onClose}
        onSubmit={submit}
        footer={
          <>
            <Button onClick={onClose}>{t.actions.cancel}</Button>
            <Button type="submit" variant="primary" busy={save.busy}>
              {pitch ? t.actions.save : t.pitches.create.submit}
            </Button>
          </>
        }
      >
        <div className="grid gap-6">
          {pitch ? (
            <div>
              <Switch checked={active} onChange={setActive}>
                <span className="font-medium">{active ? t.pitches.active : t.pitches.inactive}</span>
              </Switch>
              <p className="text-sm text-muted">{t.pitches.edit.activeHint}</p>
            </div>
          ) : (
            <p className="text-ink-2">{t.pitches.create.onSale}</p>
          )}

          <fieldset className="min-w-0">
            <legend className="mb-3 font-semibold">{words.about}</legend>
            <div className="grid gap-4">
              {pitch ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="min-w-0">
                    <span className="block text-sm font-medium text-ink-2">{t.pitches.facility.label}</span>
                    {join(of(pitch.facility.name), of(pitch.facility.area.name))}
                  </p>
                  <Button small variant="quiet" icon="edit" className="-ms-3" onClick={() => setFacilityForm('chosen')}>
                    {t.pitches.facility.edit}
                  </Button>
                </div>
              ) : (
                <PlaceSelect
                  words={t.pitches.facility}
                  places={facilities}
                  nameOf={(f) => join(of(f.name), of(f.area.name))}
                  value={facilityId}
                  onChange={setFacilityId}
                  error={checked && !facilityId ? t.form.required : refused('facilityId')}
                  onCreate={() => setFacilityForm('new')}
                  onEdit={() => setFacilityForm('chosen')}
                />
              )}
              <BothLanguages
                label={words.name}
                value={draft.name}
                onChange={(name) => set({ name })}
                max={NAME_LENGTH}
                errorOf={(lang) => errorOf(`name.${lang}`)}
              />
              <BothLanguages
                label={words.description}
                lines={3}
                value={draft.description}
                onChange={(description) => set({ description })}
                max={DESCRIPTION_LENGTH}
                errorOf={(lang) => errorOf(`description.${lang}`)}
              />
              <div className={columns}>
                <SelectField
                  label={t.pitches.sport}
                  value={draft.sport}
                  onChange={(e) => set({ sport: e.target.value as Sport | '' })}
                  error={errorOf('sport')}
                >
                  {!pitch && <option value="">{t.pitches.choose}</option>}
                  {SPORTS.map((sport) => (
                    <option key={sport} value={sport}>
                      {t.sports[sport]}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label={words.surface}
                  value={draft.surface}
                  onChange={(e) => set({ surface: e.target.value as Surface | '' })}
                  error={errorOf('surface')}
                >
                  {!pitch && <option value="">{t.pitches.choose}</option>}
                  {SURFACES.map((surface) => (
                    <option key={surface} value={surface}>
                      {t.pitches.surfaces[surface]}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label={words.cover}
                  value={draft.indoor ? 'indoor' : 'outdoor'}
                  onChange={(e) => set({ indoor: e.target.value === 'indoor' })}
                >
                  <option value="outdoor">{t.pitches.outdoor}</option>
                  <option value="indoor">{t.pitches.indoor}</option>
                </SelectField>
                <TextField
                  label={words.players}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.players}
                  onChange={(e) => set({ players: e.target.value })}
                  error={errorOf('players')}
                  hint={fill(words.playersHint, between)}
                />
              </div>
              {pitch && draft.sport !== pitch.sport && (
                <Note tone="warn" icon="warning">
                  {words.sportNote}
                </Note>
              )}
            </div>
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="mb-3 font-semibold">{words.selling}</legend>
            <div className="grid gap-4">
              <div className={columns}>
                <TextField
                  label={t.pitches.edit.price}
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.price}
                  onChange={(e) => set({ price: e.target.value })}
                  error={errorOf('priceMinor')}
                  hint={
                    feeRatePercent === undefined
                      ? t.pitches.edit.priceHint
                      : fill(t.pitches.edit.priceHintWithFee, { fee: number(feeRatePercent) })
                  }
                />
                <TextField
                  label={t.pitches.edit.peakPrice}
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.peakPrice}
                  onChange={(e) => set({ peakPrice: e.target.value })}
                  error={errorOf('peakPriceMinor')}
                  hint={draft.rules.length === 0 ? t.pitches.edit.peakPriceHint : undefined}
                />
              </div>
              <div className={columns}>
                <SelectField
                  label={words.slotMinutes}
                  value={draft.slotMinutes}
                  onChange={(e) => set({ slotMinutes: Number(e.target.value) })}
                  error={booked ? t.errors.pitch_has_bookings : refused('slotMinutes')}
                >
                  {SLOT_LENGTHS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {count(minutes, t.pitches.minutes)}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label={words.maxSlots}
                  value={draft.maxSlots}
                  onChange={(e) => set({ maxSlots: Number(e.target.value) })}
                  error={refused('maxSlots')}
                >
                  {SLOT_COUNTS.map((slots) => (
                    <option key={slots} value={slots}>
                      {count(slots, t.pitches.slots)}
                    </option>
                  ))}
                </SelectField>
              </div>
              {draft.slotMinutes !== 60 && (
                <Note tone="warn" icon="warning">
                  {words.slotNote}
                </Note>
              )}
            </div>
          </fieldset>

          <WeekHours days={draft.days} onChange={(days) => set({ days })} error={errorOf('openingHours')} />
          <PeakTimes rules={draft.rules} onChange={(rules) => set({ rules })} checked={checked} error={errorOf('peakRules')} />
          {save.error !== null && !save.busy && !booked && !isApiError(save.error, 'version_conflict') && <ActionError error={save.error} />}
        </div>
      </Dialog>
      {/* Beside the form and not inside it, so that sending one does not send the other. */}
      {facilityForm && (
        <FacilityForm
          facility={facilityForm === 'chosen' ? facility : undefined}
          onClose={() => setFacilityForm(null)}
          onSaved={facilitySaved}
          onAreaRenamed={() => {
            facilities.reload()
            onPlaceChanged()
          }}
        />
      )}
    </>
  )
}
