import { createMockApi } from './mock'
import type { Api } from './types'

export type * from './types'

/** The one place that chooses where data comes from. */
export const api: Api = createMockApi({ delay: import.meta.env.MODE === 'test' ? 0 : 150 })
