import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { PitchesApi } from './types'

export const pitchesApi: PitchesApi = isMock ? mock : http
export * from './types'
