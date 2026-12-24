import { describe, expect, it } from 'vitest'
import contract from '../../../../docs/api-contract.md?raw'
import { dictionaries as shared } from '.'
import { stadiumTexts } from './stadiums'

const dictionaries = {
  ar: { ...shared.ar, stadiums: stadiumTexts.ar },
  en: { ...shared.en, stadiums: stadiumTexts.en },
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()

function walk(a: unknown, b: unknown, path: string, visit: (a: string, b: string, path: string) => void) {
  if (typeof a === 'string' && typeof b === 'string') return visit(a, b, path)
  if (typeof a !== 'object' || !a || typeof b !== 'object' || !b) return
  for (const key of Object.keys(a)) walk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`, visit)
}

describe('the two languages', () => {
  it('ask for the same values in the same texts', () => {
    const wrong: string[] = []
    walk(dictionaries.ar, dictionaries.en, '', (ar, en, path) => {
      // Arabic says "one" and "two" in words, so counted nouns may drop their number.
      if (placeholders(ar) !== placeholders(en) && !/\.(zero|one|two|few|many|other)$/.test(path)) wrong.push(path)
    })
    expect(wrong).toEqual([])
  })

  it('have words for every audit action in both languages', () => {
    expect(Object.keys(dictionaries.en.audit.actions).sort()).toEqual(Object.keys(dictionaries.ar.audit.actions).sort())
    // The filter offers these, so an action the server never records would always find nothing.
    const table = contract.split('The actions there are:')[1].split('`POST /customers/search` finds')[0]
    const recorded = [...table.matchAll(/`(\w+\.\w+)`/g)].map((m) => m[1])
    expect(Object.keys(dictionaries.ar.audit.actions).sort()).toEqual(recorded.sort())
    expect(Object.keys(dictionaries.en.errors).sort()).toEqual(Object.keys(dictionaries.ar.errors).sort())
  })

  it('never call the panel a demo', () => {
    const wrong: string[] = []
    walk(dictionaries.ar, dictionaries.en, '', (ar, en, path) => {
      if (/تجريب|خيالي|وضع العرض|demo|sample|fictional/i.test(`${ar} ${en}`)) wrong.push(path)
    })
    expect(wrong).toEqual([])
  })

  it('leave no Arabic in the English texts', () => {
    const wrong: string[] = []
    walk(dictionaries.en, dictionaries.en, '', (en, _, path) => {
      if (/[\u0600-\u06ff]/.test(en) && !path.startsWith('.prefs.')) wrong.push(path)
    })
    expect(wrong).toEqual([])
  })
})
