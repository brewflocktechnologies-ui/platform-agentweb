import { QueryClient } from '@tanstack/vue-query'
import { ApiError } from '@/api'

/** A refusal (4xx) will be refused again, so only a failed connection or a server error is tried once more. */
const retry = (failures: number, error: Error) =>
  !(error instanceof ApiError && error.status < 500) && failures < 2

/** The one cache of server data. Signing out empties it, so the next person starts with nothing. */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry } },
})
