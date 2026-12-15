import { useQuery } from '@tanstack/vue-query'
import { api } from '@/api'
import { queryKeys } from './keys'

/** The tenants the signed-in person belongs to, with their role in each. */
export const useMyTenantsQuery = () =>
  useQuery({ queryKey: queryKeys.mine, queryFn: () => api.listMyTenants(), staleTime: 60_000 })
