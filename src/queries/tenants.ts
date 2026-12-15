import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type NewTenant, type TenantQuery } from '@/api'
import { queryKeys } from './keys'

export const useTenantsQuery = (query: MaybeRefOrGetter<TenantQuery>) =>
  useQuery({
    queryKey: computed(() => queryKeys.tenantList(toValue(query))),
    queryFn: () => api.listTenants(toValue(query)),
    placeholderData: keepPreviousData,
  })

export const useTenantQuery = (id: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => queryKeys.tenant(toValue(id))),
    queryFn: () => api.getTenant(toValue(id)),
  })

export const useTenantMembersQuery = (
  id: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>,
) =>
  useQuery({
    queryKey: computed(() => queryKeys.tenantMembers(toValue(id), toValue(page))),
    queryFn: () => api.listTenantMembers(toValue(id), { page: toValue(page), size: 20 }),
    placeholderData: keepPreviousData,
  })

export const useTenantAuditQuery = (id: MaybeRefOrGetter<string>, page: MaybeRefOrGetter<number>) =>
  useQuery({
    queryKey: computed(() => queryKeys.tenantAudit(toValue(id), toValue(page))),
    queryFn: () => api.listTenantAudit(toValue(id), { page: toValue(page), size: 20 }),
    placeholderData: keepPreviousData,
  })

/** Users whose e-mail starts with the text; nothing is asked before two characters. */
export const useUserSearchQuery = (text: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => queryKeys.userSearch(toValue(text).trim())),
    queryFn: () => api.searchUsers(toValue(text)),
    enabled: computed(() => toValue(text).trim().length >= 2),
  })

/** Every change leaves the registry, the tenant and its audit trail stale. */
function useTenantChange<V, R>(change: (variables: V) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.tenants }),
  })
}

export const useCreateTenant = () =>
  useTenantChange(({ input, key }: { input: NewTenant; key: string }) =>
    api.createTenant(input, key),
  )
export const useRenameTenant = () =>
  useTenantChange(({ id, name }: { id: string; name: string }) => api.renameTenant(id, name))
export const useSuspendTenant = () => useTenantChange((id: string) => api.suspendTenant(id))
export const useActivateTenant = () => useTenantChange((id: string) => api.activateTenant(id))
