import type { IconName } from '../../components/ui/Icon'
import type { CheckInOutcome } from './api'

/** Green lets in, red stops, amber means a good ticket at the wrong time or place. */
export const looks: Record<CheckInOutcome, { icon: IconName; fill: string; ink: string }> = {
  admitted: { icon: 'check', fill: 'bg-good', ink: 'text-good' },
  alreadyUsed: { icon: 'refresh', fill: 'bg-bad', ink: 'text-bad' },
  cancelled: { icon: 'close', fill: 'bg-bad', ink: 'text-bad' },
  invalid: { icon: 'warning', fill: 'bg-bad', ink: 'text-bad' },
  wrongMatch: { icon: 'ball', fill: 'bg-warn', ink: 'text-warn' },
  notYetOpen: { icon: 'clock', fill: 'bg-warn', ink: 'text-warn' },
}
