import type { StadiumRef } from '../features/matches/api/types'
import type { PanelStadium } from '../features/stadiums/api/types'
import { DEFAULT_ZONE, MINUTE } from '../lib/time'
import type { MockDb } from './db'
import { MATCH_MINUTES } from './rules'
import { layoutId } from './seed'
import type { StoredLayout, StoredStadium } from './state'

/** The layout a match is sold by, or the current one of a stadium. */
export function layoutOf(db: MockDb, of: { stadiumId: string; layoutVersion: string }): StoredLayout {
  return db.layouts.get(layoutId(of.stadiumId, of.layoutVersion)) as StoredLayout
}

export const currentLayout = (db: MockDb, stadium: StoredStadium) =>
  layoutOf(db, { stadiumId: stadium.id, layoutVersion: stadium.layoutVersion })

export const sellableSeats = (layout: StoredLayout) => layout.categories.reduce((sum, c) => sum + c.seats, 0)

export function stadiumRef(db: MockDb, id: string): StadiumRef {
  const { slug, name, city } = db.stadiums.get(id) as StoredStadium
  return { id, slug, name, city, timeZone: DEFAULT_ZONE }
}

/** Neither cancelled nor over. */
export function upcomingMatches(db: MockDb, stadiumId: string, layoutVersion?: string): number {
  const now = Date.now()
  return db.matches
    .all()
    .filter(
      (m) =>
        m.stadiumId === stadiumId &&
        (!layoutVersion || m.layoutVersion === layoutVersion) &&
        !m.cancelled &&
        m.kickoff + MATCH_MINUTES * MINUTE > now,
    ).length
}

export function toPanelStadium(db: MockDb, stadium: StoredStadium): PanelStadium {
  const layout = currentLayout(db, stadium)
  return {
    ...stadiumRef(db, stadium.id),
    categories: layout.categories,
    layoutVersion: stadium.layoutVersion,
    seatCount: layout.seatCount,
    sellableSeats: sellableSeats(layout),
    active: stadium.active,
    upcomingMatches: upcomingMatches(db, stadium.id),
    version: stadium.version,
  }
}
