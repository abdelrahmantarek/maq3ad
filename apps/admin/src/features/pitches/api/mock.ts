import { checkVersion, fail, found, mockCall, writeAudit } from '../../../mock/db'
import { toPanelPitch } from '../../../mock/pitchDesk'
import type { PitchesApi } from './types'

export const mock: PitchesApi = {
  list: (signal) => mockCall('staff', (db) => db.pitches.all().map(toPanelPitch), signal),

  update: (id, { version, ...changes }) =>
    mockCall('admin', (db, actor) => {
      const pitch = found(db.pitches.get(id))
      checkVersion(pitch.version, version)
      if ([changes.priceMinor, changes.peakPriceMinor].some((p) => p !== undefined && (p <= 0 || !Number.isInteger(p)))) {
        fail(400, 'validation_failed')
      }
      const updated = db.pitches.put({ ...pitch, ...changes, version: pitch.version + 1 })
      writeAudit(db, actor, 'pitch.update', { kind: 'pitch', id, code: null }, Object.keys(changes).join(', '))
      return toPanelPitch(updated)
    }),
}
