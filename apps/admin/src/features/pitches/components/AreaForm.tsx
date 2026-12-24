import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import type { Localized } from '../../../lib/contract'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { pitchesApi, type Area, type AreaFields } from '../api'
import { AREA_NAME_LENGTH, CITY_LENGTH } from '../limits'
import { refusal } from '../refusal'
import { BothLanguages } from './BothLanguages'

const trimmed = (text: Localized): Localized => ({ ar: text.ar.trim(), en: text.en.trim() })

/** Adds an area, or changes the name or the city of one. */
export function AreaForm({ area, onClose, onSaved }: { area?: Area; onClose: () => void; onSaved: (area: Area) => void }) {
  const { t, of, fill } = useText()
  const words = t.pitches.area
  const [name, setName] = useState(area?.name ?? { ar: '', en: '' })
  const [city, setCity] = useState(area?.city ?? { ar: '', en: '' })
  const [checked, setChecked] = useState(false)
  const typed: AreaFields = { name: trimmed(name), city: trimmed(city) }
  const differs = (field: keyof AreaFields) => !area || typed[field].ar !== area[field].ar || typed[field].en !== area[field].en
  const changes: Partial<AreaFields> = { ...(differs('name') && { name: typed.name }), ...(differs('city') && { city: typed.city }) }
  const save = useAction((_: void, requestId) =>
    area ? pitchesApi.updateArea(area.id, changes) : pitchesApi.createArea({ ...typed, requestId }),
  )

  async function submit() {
    setChecked(true)
    if (![typed.name.ar, typed.name.en, typed.city.ar, typed.city.en].every(Boolean)) return
    if (Object.keys(changes).length === 0) return onClose()
    const saved = await save.start()
    if (!saved) return
    toast(fill(area ? words.saved : words.created, { name: of(saved.name) }))
    onSaved(saved)
  }

  const errorOf = (field: keyof AreaFields, lang: keyof Localized) =>
    checked && !typed[field][lang] ? t.form.required : refusal(save.error, `${field}.${lang}`, t)

  return (
    <Dialog
      title={area ? fill(words.editTitle, { name: of(area.name) }) : words.create}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={save.busy}>
            {area ? t.actions.save : words.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <BothLanguages
          label={words.name}
          value={name}
          onChange={setName}
          max={AREA_NAME_LENGTH}
          errorOf={(lang) => errorOf('name', lang)}
        />
        <div className="grid gap-1">
          <BothLanguages
            label={words.city}
            value={city}
            onChange={setCity}
            max={CITY_LENGTH}
            errorOf={(lang) => errorOf('city', lang)}
          />
          <p className="text-sm text-muted">{words.cityHint}</p>
        </div>
        {area && <p className="text-sm text-muted">{words.shared}</p>}
        {save.error !== null && !save.busy && <ActionError error={save.error} />}
      </div>
    </Dialog>
  )
}
