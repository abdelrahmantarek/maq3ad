import { Icon } from '../../../components/ui/Icon'
import { useText } from '../../../lib/prefs'
import { lookIcon, lookStyle, type Look } from '../../bookings/look'

const looks: [Look, 'paid' | 'unpaid' | 'held' | 'pendingPayment' | 'completed' | 'noShow'][] = [
  ['paid', 'paid'],
  ['unpaid', 'unpaid'],
  ['held', 'held'],
  ['pending', 'pendingPayment'],
  ['done', 'completed'],
  ['absent', 'noShow'],
]

export function Legend({ className = '' }: { className?: string }) {
  const { t } = useText()
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-2 ${className}`}>
      {looks.map(([look, state]) => (
        <li key={look} className="flex items-center gap-1.5">
          <span className="flex size-5 items-center justify-center rounded border" style={lookStyle(look)}>
            <Icon name={lookIcon[look]} className="size-3.5" />
          </span>
          {t.calendar.states[state]}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="stripes size-5 rounded border border-line-strong bg-raised" />
        {t.calendar.states.block}
      </li>
    </ul>
  )
}
