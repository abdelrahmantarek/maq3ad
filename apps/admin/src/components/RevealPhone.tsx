import { displayPhone } from '@maq3ad/controls/phone'
import { useState } from 'react'
import { useText } from '../lib/prefs'
import { useAction } from '../lib/useAction'
import { Button } from './ui/Button'
import { ActionError } from './ui/States'

/** Shows the masked number until someone needs it. Each reveal is written to the audit log by the server. */
export function RevealPhone({
  masked,
  reveal,
  onShown,
}: {
  masked: string
  reveal: () => Promise<{ phone: string }>
  onShown?: (phone: string) => void
}) {
  const { t } = useText()
  const [phone, setPhone] = useState<string | null>(null)
  const action = useAction(reveal)
  if (phone) {
    return (
      <a href={`tel:${phone}`} className="code touch-area inline-block font-semibold text-accent-text underline underline-offset-4">
        {displayPhone(phone)}
      </a>
    )
  }
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="code">{masked}</span>
        <Button
          small
          icon="eye"
          busy={action.busy}
          onClick={async () => {
            const result = await action.start()
            if (!result) return
            setPhone(result.phone)
            onShown?.(result.phone)
          }}
        >
          {t.actions.reveal}
        </Button>
      </span>
      {action.error !== null && <ActionError error={action.error} />}
    </>
  )
}
