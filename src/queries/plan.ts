import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type Plan, type SubscriptionStatus, type SupportMode } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { scoped } from './keys'

/** What the selected tenant can use now. */
export function usePlanQuery() {
  const tenant = useActiveTenant()
  return useQuery({
    queryKey: computed(() => scoped(tenant.id.value ?? '', 'plan', 'capabilities')),
    queryFn: () => api.getCapabilities(),
    enabled: computed(() => tenant.hasTenant.value),
  })
}

export function useSupportSettingsQuery() {
  const tenant = useActiveTenant()
  return useQuery({
    queryKey: computed(() => scoped(tenant.id.value ?? '', 'plan', 'support')),
    queryFn: () => api.getSupportSettings(),
    enabled: computed(() => tenant.hasTenant.value),
  })
}

export function useSetSupportMode() {
  const client = useQueryClient()
  const tenant = useActiveTenant()
  return useMutation({
    mutationFn: (mode: SupportMode) => api.setSupportMode(mode),
    onSettled: () => client.invalidateQueries({ queryKey: scoped(tenant.id.value ?? '', 'plan') }),
  })
}

/** Platform administrator: a tenant's subscription. Under `tenants`, so a tenant change refreshes it too. */
export const useSubscriptionQuery = (tenantId: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => ['tenants', 'subscription', toValue(tenantId)] as const),
    queryFn: () => api.getSubscription(toValue(tenantId)),
  })

export function useSetSubscription() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      tenantId,
      ...input
    }: {
      tenantId: string
      plan: Plan
      status: SubscriptionStatus
    }) => api.setSubscription(tenantId, input),
    onSettled: (_data, _error, { tenantId }) =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['tenants', 'subscription', tenantId] }),
        client.invalidateQueries({ queryKey: scoped(tenantId, 'plan') }),
      ]),
  })
}
