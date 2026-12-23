import type { staff as ar } from '../ar/staff'

export const staff: typeof ar = {
  title: 'Staff',
  add: 'Add a staff member',
  you: 'You',
  role: 'Role',
  roleHints: {
    admin: 'Every section, including customers, the audit log and staff.',
    staff: 'Calendar, bookings, ticket orders and the gate. Sees pitches and match sales without changing them.',
  },
  active: 'Active',
  inactive: 'Deactivated',
  twoFactorOn: 'Second factor on',
  twoFactorOff: 'Second factor not set up yet',
  lastLogin: 'Last signed in {time}',
  lastLoginHead: 'Last sign-in',
  never: 'Has not signed in yet',
  actions: { makeAdmin: 'Make admin', makeStaff: 'Change to staff', deactivate: 'Deactivate account', activate: 'Activate account', reset: 'Reset second factor' },
  menu: "Actions on {name}'s account",
  create: { title: 'Add a staff member', name: 'Name', email: 'Work e-mail', submit: 'Add', done: '{name} added' },
  password: {
    title: 'Temporary password',
    text: 'Hand it to {name} in a safe way. It is shown only now, and it works for 72 hours.',
    change: 'At the first sign-in they set up the second factor and choose a new password. The panel stays closed until then.',
    done: 'I passed it on',
  },
  confirm: {
    makeAdmin: { title: 'Make {name} an admin', text: 'They will see customer files and the audit log, and manage staff, pitches and matches.' },
    makeStaff: { title: 'Change {name} to staff', text: 'They will no longer see customers, the audit log or staff, nor change pitches or matches.' },
    deactivate: { title: "Deactivate {name}'s account", text: 'They are signed out at once and cannot sign in until you activate the account.' },
    activate: { title: "Activate {name}'s account", text: 'They can sign in again with their password and second factor.' },
    reset: { title: "Reset {name}'s second factor", text: 'For someone who lost their phone. The old codes stop working and they link a new app at the next sign-in.' },
  },
  saved: "{name}'s account updated",
}
