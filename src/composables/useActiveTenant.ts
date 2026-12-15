import { computed } from 'vue'
import { roleCan, type Permission } from '@/api/permissions'
import { useMyTenantsQuery } from '@/queries/mine'
import { useTenantStore } from '@/stores/tenant'

/**
 * The tenant the person is working in, their role there, and what the role lets the screens offer. `can` only
 * decides what to show: the server checks every call. Tenant screens key their queries with `id`:
 * `scoped(id.value, 'area', ...)`, enabled while `hasTenant` is true.
 */
export function useActiveTenant() {
  const store = useTenantStore()
  const mine = useMyTenantsQuery()
  const tenants = computed(() => mine.data.value ?? [])
  const current = computed(() => tenants.value.find((t) => t.tenantId === store.activeId))
  const id = computed(() => current.value?.tenantId ?? null)
  const role = computed(() => current.value?.role)
  return {
    tenants,
    current,
    id,
    hasTenant: computed(() => id.value !== null),
    role,
    can: (permission: Permission) => roleCan(role.value, permission),
    isPending: mine.isPending,
    isError: mine.isError,
    refetch: mine.refetch,
  }
}
