import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { useAction } from '../../../lib/useAction'
import { stadiumsApi, type PanelStadiumDetail } from '../api'
import { namesComplete, type Names } from '../names'
import { useStadiumText } from '../useStadiumText'
import { NameFields } from './NameFields'

export function EditDetails({
  stadium,
  onClose,
  onSaved,
  onConflict,
}: {
  stadium: PanelStadiumDetail
  onClose: () => void
  onSaved: (stadium: PanelStadiumDetail) => void
  onConflict: () => void
}) {
  const { t, s } = useStadiumText()
  const [names, setNames] = useState<Names>({ name: stadium.name, city: stadium.city })
  const [checked, setChecked] = useState(false)
  const save = useAction(
    () => stadiumsApi.update(stadium.id, { ...names, version: stadium.version }),
    (error) => {
      if (isApiError(error, 'version_conflict')) onConflict()
    },
  )

  async function submit() {
    setChecked(true)
    if (!namesComplete(names)) return
    const saved = await save.start()
    if (!saved) return
    toast(s.details.saved)
    onSaved(saved)
  }

  return (
    <Dialog
      wide
      title={s.details.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={save.busy}>
            {t.actions.save}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-ink-2">{s.details.hint}</p>
        <NameFields value={names} onChange={setNames} checked={checked} />
        {save.error !== null && !save.busy && <ActionError error={save.error} />}
      </div>
    </Dialog>
  )
}
