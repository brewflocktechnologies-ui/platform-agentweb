import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type UnitAction, type UnitKind, type UnitRole } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { scoped } from './keys'

export const PAGE_SIZE = 20

/** A person who can be added to a unit. */
export interface Candidate {
  userId: string
  displayName: string | null
  email: string | null
}

/** Every key starts with the tenant, and nothing is asked while no tenant is active. */
function useScope() {
  const tenant = useActiveTenant()
  const key = (...parts: unknown[]) => scoped(tenant.id.value ?? 'none', 'orgs', ...parts)
  return { tenant, key, enabled: tenant.hasTenant }
}

export function useOrganizationsQuery(page: MaybeRefOrGetter<number>) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('list', toValue(page))),
    queryFn: () => api.listOrganizations({ page: toValue(page), size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useMyWorkspacesQuery(page: MaybeRefOrGetter<number>) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('mine', toValue(page))),
    queryFn: () => api.listMyWorkspaces({ page: toValue(page), size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useOrganizationQuery(id: MaybeRefOrGetter<string>) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('organization', toValue(id))),
    queryFn: () => api.getOrganization(toValue(id)),
    // The workspace page asks with an empty id until its workspace has loaded
    enabled: computed(() => enabled.value && toValue(id) !== ''),
    retry: false,
  })
}

export function useWorkspaceQuery(id: MaybeRefOrGetter<string>) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('workspace', toValue(id))),
    queryFn: () => api.getWorkspace(toValue(id)),
    enabled,
    retry: false,
  })
}

export function useWorkspacesQuery(
  organizationId: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>,
) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('workspaces', toValue(organizationId), toValue(page))),
    queryFn: () =>
      api.listWorkspaces(toValue(organizationId), { page: toValue(page), size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useUnitMembersQuery(
  unit: UnitKind,
  id: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>,
  allowed: MaybeRefOrGetter<boolean>,
) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('members', unit, toValue(id), toValue(page))),
    queryFn: () => api.listUnitMembers(unit, toValue(id), { page: toValue(page), size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled: computed(() => enabled.value && toValue(allowed)),
  })
}

/**
 * Who can be added: the tenant's active people for an organization, the organization's active members for a
 * workspace (`organizationId`). Only the first 100 are offered.
 */
export function useCandidatesQuery(
  unit: UnitKind,
  organizationId: MaybeRefOrGetter<string | undefined>,
  open: MaybeRefOrGetter<boolean>,
) {
  const { key, enabled } = useScope()
  return useQuery({
    queryKey: computed(() => key('candidates', unit, toValue(organizationId) ?? '')),
    queryFn: async (): Promise<Candidate[]> => {
      const request = { page: 0, size: 100 }
      if (unit === 'organizations') {
        const people = await api.listPeopleToAdd(request)
        return people.items.filter((p) => p.status === 'ACTIVE')
      }
      const members = await api.listUnitMembers(
        'organizations',
        toValue(organizationId) ?? '',
        request,
      )
      return members.items.filter((m) => m.status === 'ACTIVE')
    },
    enabled: computed(
      () =>
        enabled.value && toValue(open) && (unit === 'organizations' || !!toValue(organizationId)),
    ),
  })
}

/** Every change leaves the lists, the unit and its members stale: all of it is under the tenant's `orgs` key. */
function useOrgsChange<V, R>(change: (variables: V) => Promise<R>) {
  const client = useQueryClient()
  const { key } = useScope()
  return useMutation({
    mutationFn: change,
    onSettled: () => client.invalidateQueries({ queryKey: key() }),
  })
}

export const useCreateOrganization = () =>
  useOrgsChange(({ name, key }: { name: string; key: string }) => api.createOrganization(name, key))
export const useCreateWorkspace = () =>
  useOrgsChange(
    ({ organizationId, name, key }: { organizationId: string; name: string; key: string }) =>
      api.createWorkspace(organizationId, name, key),
  )
export const useRenameUnit = () =>
  useOrgsChange(({ unit, id, name }: { unit: UnitKind; id: string; name: string }) =>
    unit === 'organizations' ? api.renameOrganization(id, name) : api.renameWorkspace(id, name),
  )
export const useSetUnitStatus = () =>
  useOrgsChange(({ unit, id, action }: { unit: UnitKind; id: string; action: UnitAction }) =>
    api.setUnitStatus(unit, id, action),
  )
export const useAddUnitMember = () =>
  useOrgsChange(
    ({ unit, id, userId, role }: { unit: UnitKind; id: string; userId: string; role: UnitRole }) =>
      api.addUnitMember(unit, id, { userId, role }),
  )
export const useChangeUnitMemberRole = () =>
  useOrgsChange(
    ({
      unit,
      id,
      membershipId,
      role,
    }: {
      unit: UnitKind
      id: string
      membershipId: string
      role: UnitRole
    }) => api.changeUnitMemberRole(unit, id, membershipId, role),
  )
export const useRemoveUnitMember = () =>
  useOrgsChange(
    ({ unit, id, membershipId }: { unit: UnitKind; id: string; membershipId: string }) =>
      api.removeUnitMember(unit, id, membershipId),
  )
