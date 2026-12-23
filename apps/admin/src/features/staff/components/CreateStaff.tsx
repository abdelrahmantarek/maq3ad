import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { SelectField, TextField } from '../../../components/ui/Field'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import type { Role } from '../../../lib/contract'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { staffApi } from '../api'

/** Creates the account, then shows its temporary password once: it is kept nowhere but here. */
export function CreateStaff({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { t, fill } = useText()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [checked, setChecked] = useState(false)
  const [made, setMade] = useState<{ name: string; password: string } | null>(null)
  const create = useAction(() => staffApi.create({ name: name.trim(), email: email.trim(), role }))
  const goodEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  async function submit() {
    setChecked(true)
    if (!name.trim() || !goodEmail) return
    const result = await create.start()
    if (!result) return
    setMade({ name: result.staff.name, password: result.temporaryPassword })
    onCreated()
  }

  if (made) {
    return (
      <Dialog
        key="password"
        title={t.staff.password.title}
        onClose={onClose}
        footer={
          <Button variant="primary" onClick={onClose}>
            {t.staff.password.done}
          </Button>
        }
      >
        <div className="grid gap-4">
          <p>{fill(t.staff.password.text, { name: made.name })}</p>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-raised px-4 py-3">
            <span className="code text-xl font-semibold select-all" data-password>
              {made.password}
            </span>
            <Button
              small
              icon="copy"
              onClick={() => void navigator.clipboard.writeText(made.password).then(() => toast(t.actions.copied))}
            >
              {t.actions.copy}
            </Button>
          </div>
          <Note tone="plain" icon="key">
            {t.staff.password.change}
          </Note>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog
      key="form"
      title={t.staff.create.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={create.busy}>
            {t.staff.create.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t.staff.create.name}
          autoComplete="off"
          dir="auto"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={checked && !name.trim() ? t.form.required : null}
        />
        <TextField
          label={t.staff.create.email}
          type="email"
          autoComplete="off"
          dir="ltr"
          maxLength={200}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={checked && !goodEmail ? t.form.invalidEmail : null}
        />
        <SelectField label={t.staff.role} value={role} onChange={(e) => setRole(e.target.value as Role)} hint={t.staff.roleHints[role]}>
          <option value="staff">{t.roles.staff}</option>
          <option value="admin">{t.roles.admin}</option>
        </SelectField>
        {create.error !== null && !create.busy && <ActionError error={create.error} />}
      </div>
    </Dialog>
  )
}
