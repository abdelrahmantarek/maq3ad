import { useQuery } from '../../lib/useQuery'
import { pitchesApi, type PanelPitch } from './api'

export const usePitches = () => useQuery('pitches', (signal) => pitchesApi.list(signal))

/**
 * How long and how far ahead a pitch can be booked. The server decides and names the limit when it
 * refuses; until it sends the two with the pitch, the form offers what the contract promises.
 */
export const limitsOf = (pitch: PanelPitch | undefined) => ({
  maxSlots: pitch?.maxSlots ?? 4,
  bookAheadDays: pitch?.bookAheadDays ?? 14,
})
