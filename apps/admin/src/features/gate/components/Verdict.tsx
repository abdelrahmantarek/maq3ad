import { Icon } from '../../../components/ui/Icon'
import { useText } from '../../../lib/prefs'
import type { CheckInResult } from '../api'
import { looks } from '../looks'

/** The answer has to be readable at arm's length, in the sun, by someone holding a queue. */
export function Verdict({ answer, code, zone }: { answer: CheckInResult; code: string; zone: string }) {
  const { t, of, fill, number, instant, digits } = useText()
  const { result, ticket, usedAt } = answer
  const look = looks[result]
  const text = t.gate.results[result]
  const time = result === 'alreadyUsed' ? usedAt : (ticket?.kickoffAt ?? null)
  return (
    <div data-result={result} className={`pop grid content-center justify-items-center gap-3 rounded-2xl px-5 py-7 text-center text-surface ${look.fill}`}>
      <Icon name={look.icon} className="size-16 md:size-20" />
      <p className="text-3xl leading-tight font-bold md:text-4xl">{text.title}</p>
      <p className="max-w-md text-lg">
        {fill(text.text, { time: time ? instant(time, zone, 'dateTime') : '', match: ticket ? of(ticket.match) : '' })}
      </p>
      {ticket && (
        <>
          <dl className="mt-1 grid w-full max-w-sm grid-cols-3 rounded-xl border-2 border-current">
            {[
              [t.gate.seat.block, digits(ticket.block)],
              [t.gate.seat.row, number(ticket.row)],
              [t.gate.seat.number, number(ticket.number)],
            ].map(([term, value]) => (
              <div key={term} className="border-current px-2 py-2 not-first:border-s-2">
                <dt className="text-sm">{term}</dt>
                <dd className="text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="font-medium">{of(ticket.category)}</p>
        </>
      )}
      <p className="code text-sm">{ticket?.code ?? code}</p>
    </div>
  )
}
