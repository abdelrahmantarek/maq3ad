import { describe, expect, it } from 'vitest'
import { dictionaries } from '../i18n'
import type { PaymentInfo } from './contract'
import { paymentText } from './paymentText'

const join = (...parts: unknown[]) => parts.filter(Boolean).join(' · ')
const payment = (provider: PaymentInfo['provider'], status: PaymentInfo['status']): PaymentInfo => ({
  id: 'p', provider, status, amountMinor: 100, currency: 'SAR', attempts: 1,
})

describe('the payment of a booking', () => {
  it('is confirmed and not paid when it was completed online', () => {
    expect(paymentText(payment('demo', 'succeeded'), { t: dictionaries.ar, join })).toBe('مؤكد إلكترونيًا')
    expect(paymentText(payment('demo', 'succeeded'), { t: dictionaries.en, join })).toBe('Confirmed online')
  })

  it('names the desk that took the money', () => {
    expect(paymentText(payment('onSite', 'succeeded'), { t: dictionaries.en, join })).toBe('Paid · Paid on site')
    expect(paymentText(null, { t: dictionaries.en, join })).toBe('No payment recorded')
  })
})
