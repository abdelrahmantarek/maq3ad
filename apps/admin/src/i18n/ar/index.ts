import { audit } from './audit'
import { auth } from './auth'
import { bookings } from './bookings'
import { calendar } from './calendar'
import { common } from './common'
import { customers } from './customers'
import { errors } from './errors'
import { gate } from './gate'
import { matches } from './matches'
import { orders } from './orders'
import { overview } from './overview'
import { pitches } from './pitches'
import { staff } from './staff'

export const ar = {
  ...common,
  errors,
  auth,
  calendar,
  bookings,
  pitches,
  matches,
  orders,
  gate,
  overview,
  customers,
  audit,
  staff,
}
