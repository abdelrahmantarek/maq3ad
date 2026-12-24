import { onPhoneRules, phoneRulesLoaded } from '@maq3ad/controls/phone'
import { useState, useSyncExternalStore } from 'react'
import { useSession } from '../features/auth/session'
import type { Contact } from '../lib/contract'
import { storedPhone } from '../lib/phone'
import { useText } from '../lib/prefs'

/** Set aside for fiction and never given to a person, like every number a demo stores. */
const DEMO_PHONE = '+44 07700 900123'

/** A name and a phone being typed. A demo keeps sample details whatever is typed, so it shows those. */
export function useContact(known = '') {
  const { t } = useText()
  const { demo } = useSession()
  const [name, setName] = useState(demo ? t.contact.demoName : known)
  const [phone, setPhone] = useState(demo ? DEMO_PHONE : '')
  // The numbering plans arrive after the form does; a number typed before that is checked again.
  useSyncExternalStore(onPhoneRules, phoneRulesLoaded)
  const e164 = storedPhone(phone)
  const value: Contact | null = name.trim() && e164 ? { name: name.trim(), phone: e164 } : null
  return { demo, name, setName, phone, setPhone, e164, value }
}
