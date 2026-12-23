import { addDays } from '../../lib/time'
import { calendarApi, type CalendarQuery, type PanelCalendar } from './api'
import { crossesMidnight } from './model'

type Part = { data: PanelCalendar; etag: string | null }

/** A calendar as last loaded. The same object is returned while nothing changes. */
export type Snapshot = { data: PanelCalendar; parts: Part[] }

async function part(query: CalendarQuery, previous: Part | undefined, signal?: AbortSignal): Promise<Part> {
  const answer = await calendarApi.calendar(query, previous?.etag ?? null, signal)
  return answer ?? (previous as Part)
}

function merge(first: PanelCalendar, next: PanelCalendar): PanelCalendar {
  const ids = new Set(first.events.map((e) => e.id))
  const blocks = new Set(first.blocks.map((b) => b.id))
  return {
    ...first,
    events: [...first.events, ...next.events.filter((e) => !ids.has(e.id))],
    blocks: [...first.blocks, ...next.blocks.filter((b) => !blocks.has(b.id))],
  }
}

/** Loads the days asked for, and the morning after them when a pitch stays open past midnight. */
export async function loadCalendar(query: CalendarQuery, previous?: Snapshot, signal?: AbortSignal): Promise<Snapshot> {
  const parts = [await part(query, previous?.parts[0], signal)]
  if (parts[0].data.resources.some(crossesMidnight)) {
    parts.push(await part({ ...query, from: addDays(query.from, query.days), days: 1 }, previous?.parts[1], signal))
  }
  if (previous && parts.length === previous.parts.length && parts.every((p, i) => p === previous.parts[i])) return previous
  return { data: parts.length > 1 ? merge(parts[0].data, parts[1].data) : parts[0].data, parts }
}
