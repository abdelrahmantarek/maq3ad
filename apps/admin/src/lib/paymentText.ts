import type { PaymentInfo } from './contract'
import type { TextTools } from './prefs'

const names = { succeeded: 'paid', refunded: 'refunded', pending: 'pending', cancelled: 'none' } as const

/**
 * What happened to the money, and how it was (or would be) paid. Nothing is collected online yet, so a
 * booking that was completed there is confirmed and not paid.
 */
export function paymentText(payment: PaymentInfo | null, { t, join }: Pick<TextTools, 't' | 'join'>): string {
  if (!payment) return t.payment.none
  const state = t.payment[names[payment.status]]
  if (payment.provider === 'onSite') return join(state, t.payment.onSite)
  return payment.status === 'succeeded' ? t.payment.online : state
}
