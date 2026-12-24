import { loadPhoneRules } from '@maq3ad/controls/phone'
import { beforeAll, describe, expect, it } from 'vitest'
import { storedPhone, typedPhone } from './phone'

describe('the phone of a customer', () => {
  beforeAll(loadPhoneRules)

  it('is Saudi unless another country is chosen or typed', () => {
    expect(storedPhone('+966 050 000 4321')).toBe('+966500004321')
    expect(storedPhone('٠٥٠ ٠٠٠ ٤٣٢١')).toBe('+966500004321')
    expect(storedPhone('+20 0100 000 4321')).toBe('+201000004321')
    expect(storedPhone('00201000004321')).toBe('+201000004321')
  })

  it('is refused when it is empty or cannot be a number', () => {
    for (const typed of ['', '+966 ', '+966 12345', '+20 0100 000 432', 'x']) expect(storedPhone(typed), typed).toBeNull()
  })

  it('comes back into the field the way its country writes it, and out again unchanged', () => {
    expect(typedPhone('+966500004321')).toBe('+966 050 000 4321')
    for (const stored of ['+966500004321', '+201000004321', '+447700900123']) expect(storedPhone(typedPhone(stored)), stored).toBe(stored)
  })
})
