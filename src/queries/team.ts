import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type TenantRole } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { queryKeys, scoped } from './keys'

export const TEAM_PAGE_SIZE = 20

export function useMyTenantQuery() {
  const active = useActiveTenant()
  return useQuery({
    queryKey: computed(() => scoped(active.id.value ?? '', 'team', 'tenant')),
    queryFn: () => api.getMyTenant(),
    enabled: active.hasTenant,
  })
}

export function useTeamQuery(page: MaybeRefOrGetter<number>) {
  const active = useActiveTenant()
  return useQuery({
    queryKey: computed(() => scoped(active.id.value ?? '', 'team', 'members', toValue(page))),
    queryFn: () => api.listTeam({ page: toValue(page), size: TEAM_PAGE_SIZE }),
    enabled: active.hasTenant,
    placeholderData: keepPreviousData,
  })
}

/** A whole e-mail address, looked up on request (not on every key stroke); null when no one has it. */
export const useLookupUser = () =>
  useMutation({ mutationFn: (email: string) => api.lookupUser(email) })

/** Every change leaves the team (and the tenant card) stale; a rename also the switcher's list. */
function useTeamChange<V, R>(change: (variables: V) => Promise<R>, renames = false) {
  const client = useQueryClient()
  const active = useActiveTenant()
  return useMutation({
    mutationFn: change,
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: scoped(active.id.value ?? '', 'team') })
      if (renames) await client.invalidateQueries({ queryKey: queryKeys.mine })
    },
  })
}

export const useRenameMyTenant = () =>
  useTeamChange((name: string) => api.renameMyTenant(name), true)
export const useAddMember = () =>
  useTeamChange((input: { userId: string; role: TenantRole }) => api.addMember(input))
export const useChangeMemberRole = () =>
  useTeamChange(({ id, role }: { id: string; role: TenantRole }) => api.changeMemberRole(id, role))
export const useRemoveMember = () => useTeamChange((id: string) => api.removeMember(id))
