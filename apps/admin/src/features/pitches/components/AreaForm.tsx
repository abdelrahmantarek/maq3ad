import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { pitchesApi, type Area } from '../api'
import { AREA_NAME_LENGTH } from '../limits'
import { refusal } from '../refusal'
import { BothLanguages } from './BothLanguages'

/** Adds an area, or renames one. */
export function AreaForm({ area, onClose, onSaved }: { area?: Area; onClose: () => void; onSaved: (area: Area) => void }) {
  const { t, of, fill } = useText()
  const words = t.pitches.area
  const [name, setName] = useState(area?.name ?? { ar: '', en: '' })
  const [checked, setChecked] = useState(false)
  const typed = { ar: name.ar.trim(), en: name.en.trim() }
  const save = useAction((_: void, requestId) =>
    area ? pitchesApi.updateArea(area.id, { name: typed }) : pitchesApi.createArea({ name: typed, requestId }),
  )

  async function submit() {
    setChecked(true)
    if (!typed.ar || !typed.en) return
    if (area && typed.ar === area.name.ar && typed.en === area.name.en) return onClose()
    const saved = await save.start()
    if (!saved) return
    toast(fill(area ? words.saved : words.created, { name: of(saved.name) }))
    onSaved(saved)
  }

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
          errorOf={(lang) => (checked && !typed[lang] ? t.form.required : refusal(save.error, `name.${lang}`, t))}
        />
        {area && <p className="text-sm text-muted">{words.shared}</p>}
        {save.error !== null && !save.busy && <ActionError error={save.error} />}
      </div>
    </Dialog>
  )
}
