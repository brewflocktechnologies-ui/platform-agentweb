import { useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { scoped } from './keys'

/** What the person may do in a workspace. A 403 means they are not an active member of it. */
export function useWorkspaceContextQuery(workspaceId: MaybeRefOrGetter<string | null>) {
  const tenant = useActiveTenant()
  return useQuery({
    queryKey: computed(() =>
      scoped(tenant.id.value ?? 'none', 'workspace-context', toValue(workspaceId)),
    ),
    queryFn: () => api.getWorkspaceContext(toValue(workspaceId)!),
    enabled: computed(() => tenant.hasTenant.value && !!toValue(workspaceId)),
    retry: false,
    staleTime: 60_000,
  })
}
