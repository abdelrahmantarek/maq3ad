import { useState } from 'react'
import type { Contact, PanelCustomerRef } from '../lib/contract'
import { typedPhone } from '../lib/phone'
import { useText } from '../lib/prefs'
import { useAction } from '../lib/useAction'
import { ContactFields } from './ContactFields'
import { RevealPhone } from './RevealPhone'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { ActionError, Fact, Facts, Note } from './ui/States'
import { toast } from './ui/toast'
import { useContact } from './useContact'

/**
 * Corrects the name and phone of one booking or order for a customer who cannot do it. The server
 * cannot know who is asking, so the form says how to find out before it asks for anything.
 */
export function CorrectContact<Result>({
  customer,
  code,
  reveal,
  save,
  onClose,
  onDone,
  onFailed,
}: {
  customer: PanelCustomerRef | null
  code: string
  reveal: () => Promise<{ phone: string }>
  save: (contact: Contact) => Promise<Result>
  onClose: () => void
  onDone: (result: Result) => void
  /** The server refused: what is on screen may be out of date. */
  onFailed: () => void
}) {
  const { t } = useText()
  const contact = useContact(customer?.name)
  const [checked, setChecked] = useState(false)
  const correct = useAction((value: Contact) => save(value), onFailed)

  async function submit() {
    setChecked(true)
    if (!contact.value) return
    const result = await correct.start(contact.value)
    if (result === undefined) return
    toast(t.contact.corrected)
    onDone(result)
  }

  return (
    <Dialog
      title={t.contact.correct}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={correct.busy}>
            {t.contact.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Note tone="warn" icon="warning">
          {t.contact.verify}
        </Note>
        <Facts>
          <Fact term={t.contact.reference}>
            <span className="code">{code}</span>
          </Fact>
          {customer && (
            <Fact term={t.contact.stored}>
              <RevealPhone
                masked={customer.phoneMasked}
                reveal={reveal}
                onShown={(phone) => {
                  if (!contact.demo && !contact.phone) contact.setPhone(typedPhone(phone))
                }}
              />
            </Fact>
          )}
        </Facts>
        <ContactFields contact={contact} checked={checked} error={correct.error} phoneHint={t.contact.phoneHint} />
        <p className="text-sm text-ink-2">{contact.demo ? t.contact.demoNote : t.contact.scope}</p>
        {correct.error !== null && !correct.busy && <ActionError error={correct.error} />}
      </div>
    </Dialog>
  )
}
