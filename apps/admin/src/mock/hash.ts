/** Small deterministic generator, so the mock data is the same on every load of a day. */
export function hashOf(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return h >>> 0
}

/** A number in [0, 1) that only depends on the key. */
export const chance = (key: string): number => hashOf(key) / 4294967296

export const pick = <T>(items: readonly T[], key: string): T => items[hashOf(key) % items.length]

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function reference(prefix: 'MQ' | 'ML' | 'TK', key: string): string {
  let text = ''
  for (let i = 0; i < 8; i++) text += ALPHABET[hashOf(`${prefix}:${key}:${i}`) % ALPHABET.length]
  return `${prefix}-${text.slice(0, 4)}-${text.slice(4)}`
}

/* @__NO_SIDE_EFFECTS__ */
export function uuid(key: string): string {
  const part = (i: number) => hashOf(`${key}#${i}`).toString(16).padStart(8, '0')
  const hex = part(0) + part(1) + part(2) + part(3)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}
