import { QueryClient } from '@tanstack/vue-query'

/** The one cache of server data. Signing out empties it, so the next person starts with nothing. */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000 } },
})
