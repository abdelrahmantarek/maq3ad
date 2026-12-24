import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Checkbox } from '../../../components/ui/Field'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import type { Localized } from '../../../lib/contract'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { useQuery } from '../../../lib/useQuery'
import { pitchesApi, type Area, type Facility, type FacilityFields } from '../api'
import { ADDRESS_LENGTH, AMENITIES, NAME_LENGTH } from '../limits'
import { refusal } from '../refusal'
import { AreaForm } from './AreaForm'
import { BothLanguages } from './BothLanguages'
import { PlaceSelect } from './PlaceSelect'

const empty: Localized = { ar: '', en: '' }
const trimmed = (text: Localized): Localized => ({ ar: text.ar.trim(), en: text.en.trim() })

/** Adds a facility, or changes one. Areas are added and renamed from here as well. */
export function FacilityForm({
  facility,
  onClose,
  onSaved,
  onAreaRenamed,
}: {
  facility?: Facility
  onClose: () => void
  onSaved: (facility: Facility) => void
  /** The new name shows wherever the area does. */
  onAreaRenamed: () => void
}) {
  const { t, of, fill } = useText()
  const words = t.pitches.facility
  const areas = useQuery('areas', (signal) => pitchesApi.areas(signal))
  const [name, setName] = useState(facility?.name ?? empty)
  const [address, setAddress] = useState(facility?.address ?? empty)
  const [areaId, setAreaId] = useState(facility?.area.id ?? '')
  const [amenities, setAmenities] = useState(facility?.amenities ?? [])
  const [areaForm, setAreaForm] = useState<'new' | 'chosen' | null>(null)
  const [checked, setChecked] = useState(false)

  const chosen = areas.data?.find((area) => area.id === areaId)
  const fields: FacilityFields = {
    name: trimmed(name),
    address: trimmed(address),
    areaId,
    amenities: AMENITIES.filter((amenity) => amenities.includes(amenity)),
  }
  const before = facility && { ...facility, areaId: facility.area.id, amenities: AMENITIES.filter((a) => facility.amenities.includes(a)) }
  const changes = Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before?.[key as keyof FacilityFields])),
  ) as Partial<FacilityFields>
  const save = useAction((_: void, requestId) =>
    facility ? pitchesApi.updateFacility(facility.id, changes) : pitchesApi.createFacility({ ...fields, requestId }),
  )

  async function submit() {
    setChecked(true)
    if (![fields.name.ar, fields.name.en, fields.address.ar, fields.address.en, areaId].every(Boolean)) return
    if (facility && Object.keys(changes).length === 0) return onClose()
    const saved = await save.start()
    if (!saved) return
    toast(fill(facility ? words.saved : words.created, { name: of(saved.name) }))
    onSaved(saved)
  }

  const need = (value: string, field: string) => (checked && !value ? t.form.required : refusal(save.error, field, t))
  const areaSaved = (area: Area) => {
    const known = areas.data ?? []
    if (areaForm === 'chosen') {
      areas.setData(known.map((a) => (a.id === area.id ? area : a)))
      onAreaRenamed()
    } else {
      areas.setData([...known, area])
      setAreaId(area.id)
    }
    setAreaForm(null)
  }

  return (
    <>
      <Dialog
        wide
        title={facility ? fill(words.editTitle, { name: of(facility.name) }) : words.create}
        onClose={onClose}
        onSubmit={submit}
        footer={
          <>
            <Button onClick={onClose}>{t.actions.cancel}</Button>
            <Button type="submit" variant="primary" busy={save.busy}>
              {facility ? t.actions.save : words.submit}
            </Button>
          </>
        }
      >
        <div className="grid gap-5">
          <p className="text-ink-2">{facility ? words.shared : words.noPitch}</p>
          <BothLanguages
            label={words.name}
            value={name}
            onChange={setName}
            max={NAME_LENGTH}
            errorOf={(lang) => need(fields.name[lang], `name.${lang}`)}
          />
          <PlaceSelect
            words={t.pitches.area}
            places={areas}
            nameOf={(area) => of(area.name)}
            value={areaId}
            onChange={setAreaId}
            error={need(areaId, 'areaId')}
            onCreate={() => setAreaForm('new')}
            onEdit={() => setAreaForm('chosen')}
          />
          <BothLanguages
            label={words.address}
            value={address}
            onChange={setAddress}
            max={ADDRESS_LENGTH}
            errorOf={(lang) => need(fields.address[lang], `address.${lang}`)}
          />
          <fieldset>
            <legend className="font-semibold">{words.amenities}</legend>
            <div className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
              {AMENITIES.map((amenity) => (
                <Checkbox
                  key={amenity}
                  checked={amenities.includes(amenity)}
                  onChange={(e) => setAmenities(e.target.checked ? [...amenities, amenity] : amenities.filter((a) => a !== amenity))}
                >
                  {t.pitches.amenities[amenity]}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          {save.error !== null && !save.busy && <ActionError error={save.error} />}
        </div>
      </Dialog>
      {/* Beside the form and not inside it, so that sending one does not send the other. */}
      {areaForm && (
        <AreaForm area={areaForm === 'chosen' ? chosen : undefined} onClose={() => setAreaForm(null)} onSaved={areaSaved} />
      )}
    </>
  )
}
