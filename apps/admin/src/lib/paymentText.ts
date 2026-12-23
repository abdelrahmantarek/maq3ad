import type { PaymentInfo } from './contract'
import type { TextTools } from './prefs'

const names = { succeeded: 'paid', refunded: 'refunded', pending: 'pending', cancelled: 'none' } as const

/** What happened to the money, and how it was (or would be) paid. */
export function paymentText(payment: PaymentInfo | null, { t, join }: Pick<TextTools, 't' | 'join'>): string {
  return payment ? join(t.payment[names[payment.status]], t.payment[payment.provider]) : t.payment.none
}
