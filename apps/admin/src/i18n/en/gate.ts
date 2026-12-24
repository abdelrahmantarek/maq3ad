import type { gate as ar } from '../ar/gate'

export const gate: typeof ar = {
  title: 'Gate',
  match: 'Match',
  noMatches: 'No match coming up',
  noMatchesHint: "Today's and tomorrow's matches appear here. Choose one before checking tickets.",
  code: 'Ticket code',
  codeHint: 'Such as TK-7KQ2-M9XW',
  submit: 'Check',
  scan: 'Scan with the camera',
  stopScan: 'Stop the camera',
  cameraDenied: 'The camera is not allowed. Type the code instead.',
  admitted: 'inside',
  ofTotal: 'of {total} tickets',
  ready: 'Ready for the next ticket',
  recent: 'Latest checks',
  seat: { block: 'Block', row: 'Row', number: 'Seat' },
  results: {
    admitted: { title: 'Let them in', text: 'The ticket is valid and entry is recorded.' },
    alreadyUsed: { title: 'Already used', text: 'This ticket was used {time}.' },
    cancelled: { title: 'Cancelled ticket', text: 'The order of this ticket was cancelled, so it does not admit anyone.' },
    wrongMatch: { title: 'Another match', text: 'This ticket is for {match}, {time}.' },
    notYetOpen: { title: 'Gates are not open', text: 'The ticket is valid but the gates are still closed. Kick-off is {time}.' },
    invalid: { title: 'Not a valid code', text: 'No ticket has this code. Check the letters and try again.' },
  },
}
