import { useState } from 'react'
import { useSession } from '../features/auth/session'
import type { Contact } from '../lib/contract'
import { normalizePhone } from '../lib/format'
import { useText } from '../lib/prefs'

/** A name and a phone being typed. A demo keeps sample details whatever is typed, so it shows those. */
export function useContact(known = '') {
  const { t } = useText()
  const { demo } = useSession()
  const [name, setName] = useState(demo ? t.contact.demoName : known)
  const [phone, setPhone] = useState(demo ? '01000001234' : '')
  const e164 = normalizePhone(phone)
  const value: Contact | null = name.trim() && e164 ? { name: name.trim(), phone: e164 } : null
  return { demo, name, setName, phone, setPhone, e164, value }
}
