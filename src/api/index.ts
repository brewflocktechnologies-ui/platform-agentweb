import { ApiError } from './errors'
import { bff, bffBase, bffConfigured } from './bff'
import { createHttpApi } from './http'
import { createMockApi } from './mock'
import type { Api } from './types'

export type * from './types'
export { ApiError } from './errors'

const mock = createMockApi({ delay: import.meta.env.MODE === 'test' ? 0 : 150 })

const expiredListeners: Array<() => void> = []
/** Run `listener` when the BFF says the session ended (401). The router uses it to show the sign-in page. */
export const onSessionExpired = (listener: () => void) => void expiredListeners.push(listener)

/**
 * The one place that chooses where data comes from. With `VITE_BFF_BASE` set (`.env.example`) the signed-in user
 * and the tenant registry come from platform-core through the BFF and the rest is still the mock; without it, all
 * mock.
 */
export const api: Api = bffConfigured
  ? {
      ...mock,
      ...createHttpApi({
        bffBase,
        onUnauthorized: () => expiredListeners.forEach((listener) => listener()),
      }),
      async getCurrentUser() {
        const s = await bff.session()
        if (!s.authenticated || !s.user) throw new ApiError(401, 'Signed out')
        return { ...s.user, role: s.platformAdmin ? 'Platform administrator' : 'Agent' }
      },
    }
  : mock
