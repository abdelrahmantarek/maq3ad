import { useQuery } from '../../lib/useQuery'
import { pitchesApi } from './api'

export const usePitches = () => useQuery('pitches', (signal) => pitchesApi.list(signal))
