import { useQuery } from '../../lib/useQuery'
import { pitchesApi, type PanelPitch } from './api'

export const usePitches = () => useQuery('pitches', (signal) => pitchesApi.list(signal))

/** Asked per pitch: another facility may have other rules. A pitch that is switched off has none to show. */
export const useLimits = (pitch: PanelPitch | undefined) =>
  useQuery(pitch?.active ? `limits|${pitch.slug}` : null, (signal) => pitchesApi.limits(pitch?.slug ?? '', signal), { keep: true }).data
