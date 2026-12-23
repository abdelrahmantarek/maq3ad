import { latinDigits } from '../../lib/format'

/** Typed codes are not case sensitive; the signed token inside a QR code is. */
export function normalizeCode(text: string): string {
  const code = latinDigits(text).trim()
  return /^MQT\d\./.test(code) ? code : code.toUpperCase().replace(/\s+/g, '')
}
