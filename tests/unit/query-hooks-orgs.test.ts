import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { setActiveTenant } from '@/api/context'
import {
  PAGE_SIZE,
  useAddUnitMember,
  useCandidatesQuery,
  useChangeUnitMemberRole,
  useCreateOrganization,
  useCreateWorkspace,
  useMyWorkspacesQuery,
  useOrganizationQuery,
  useOrganizationsQuery,
  useRemoveUnitMember,
  useRenameUnit,
  useSetUnitStatus,
  useUnitMembersQuery,
  useWorkspaceQuery,
  useWorkspacesQuery,
} from '@/queries/orgs'
import { idle, newClient, run, signedInto } from './hooks-helper'

beforeEach(() => localStorage.clear())
afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

describe('the organization queries', () => {
  it('stay off while no tenant is chosen', async () => {
    signedInto(null)
    const list = run(() => useOrganizationsQuery(0)).result
    const mine = run(() => useMyWorkspacesQuery(0)).result
    await idle()
    expect(list.fetchStatus.value).toBe('idle')
    expect(mine.fetchStatus.value).toBe('idle')
  })

  it('page through the organizations and the workspaces of the tenant', async () => {
    signedInto('t-acme')
    const spy = vi.spyOn(api, 'listOrganizations')
    const orgs = run(() => useOrganizationsQuery(0)).result
    await vi.waitFor(() => expect(orgs.data.value?.items.length).toBeGreaterThan(0))
    expect(spy).toHaveBeenCalledWith({ page: 0, size: PAGE_SIZE })
    const mine = run(() => useMyWorkspacesQuery(0)).result
    await vi.waitFor(() => expect(mine.data.value).toBeDefined())
    const org = orgs.data.value!.items[0]!
    const workspaces = run(() => useWorkspacesQuery(org.id, 0)).result
    await vi.waitFor(() => expect(workspaces.data.value).toBeDefined())
  })

  it('load one organization and one workspace by id', async () => {
    signedInto('t-acme')
    const org = (await api.listOrganizations({ page: 0, size: 5 })).items[0]!
    const one = run(() => useOrganizationQuery(org.id)).result
    await vi.waitFor(() => expect(one.data.value?.id).toBe(org.id))
    const ws = (await api.listMyWorkspaces({ page: 0, size: 5 })).items[0]
    if (ws) {
      const w = run(() => useWorkspaceQuery(ws.id)).result
      await vi.waitFor(() => expect(w.data.value?.id).toBe(ws.id))
    }
  })

  it('do not ask for an organization before its id is known', async () => {
    signedInto('t-acme')
    const spy = vi.spyOn(api, 'getOrganization')
    const { result } = run(() => useOrganizationQuery(''))
    await idle(40)
    expect(result.fetchStatus.value).toBe('idle')
    expect(spy).not.toHaveBeenCalled()
  })

  it('list the members of a unit only when the person may see them', async () => {
    signedInto('t-acme')
    const org = (await api.listOrganizations({ page: 0, size: 5 })).items[0]!
    const allowed = run(() => useUnitMembersQuery('organizations', org.id, 0, true)).result
    const refused = run(() => useUnitMembersQuery('organizations', org.id, 0, false)).result
    await vi.waitFor(() => expect(allowed.data.value).toBeDefined())
    expect(refused.fetchStatus.value).toBe('idle')
  })
})

describe('who can be added', () => {
  it('offers the active people of the tenant to an organization', async () => {
    signedInto('t-acme')
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [
        { userId: 'u-1', status: 'ACTIVE' },
        { userId: 'u-2', status: 'SUSPENDED' },
      ],
    } as never)
    const { result } = run(() => useCandidatesQuery('organizations', undefined, true))
    await vi.waitFor(() => expect(result.data.value).toHaveLength(1))
    expect(result.data.value![0]!.userId).toBe('u-1')
  })

  it('offers the active members of the organization to a workspace', async () => {
    signedInto('t-acme')
    const members = vi.spyOn(api, 'listUnitMembers').mockResolvedValue({
      items: [
        { userId: 'u-3', status: 'ACTIVE' },
        { userId: 'u-4', status: 'REMOVED' },
      ],
    } as never)
    const { result } = run(() => useCandidatesQuery('workspaces', 'org-1', true))
    await vi.waitFor(() => expect(result.data.value).toHaveLength(1))
    expect(members).toHaveBeenCalledWith('organizations', 'org-1', { page: 0, size: 100 })
  })

  it('asks nothing while the dialog is closed, or a workspace has no organization yet', async () => {
    signedInto('t-acme')
    const closed = run(() => useCandidatesQuery('organizations', undefined, false)).result
    const noOrg = run(() => useCandidatesQuery('workspaces', undefined, true)).result
    await idle()
    expect(closed.fetchStatus.value).toBe('idle')
    expect(noOrg.fetchStatus.value).toBe('idle')
  })
})

describe('a change to the organizations', () => {
  async function change<T>(hook: () => T) {
    signedInto('t-acme')
    const client = newClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = run(hook, client)
    await vi.waitFor(() => expect(client.getQueryData(['me', 'tenants'])).toBeDefined())
    return { result, invalidate }
  }
  const staleKey = (invalidate: { mock: { calls: unknown[][] } }) =>
    (invalidate.mock.calls[0]![0] as { queryKey: unknown[] }).queryKey

  it('creates an organization and marks the organizations of the tenant stale', async () => {
    const spy = vi.spyOn(api, 'createOrganization').mockResolvedValue({} as never)
    const { result, invalidate } = await change(() => useCreateOrganization())
    await result.mutateAsync({ name: 'Acme', key: 'k-1' })
    expect(spy).toHaveBeenCalledWith('Acme', 'k-1')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(staleKey(invalidate)).toEqual(['tenant', 't-acme', 'orgs'])
  })

  it('creates a workspace', async () => {
    const spy = vi.spyOn(api, 'createWorkspace').mockResolvedValue({} as never)
    const { result, invalidate } = await change(() => useCreateWorkspace())
    await result.mutateAsync({ organizationId: 'o-1', name: 'Support', key: 'k-2' })
    expect(spy).toHaveBeenCalledWith('o-1', 'Support', 'k-2')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
  })

  it('renames an organization or a workspace by its kind', async () => {
    const org = vi.spyOn(api, 'renameOrganization').mockResolvedValue({} as never)
    const ws = vi.spyOn(api, 'renameWorkspace').mockResolvedValue({} as never)
    const { result } = await change(() => useRenameUnit())
    await result.mutateAsync({ unit: 'organizations', id: 'o-1', name: 'New' })
    await result.mutateAsync({ unit: 'workspaces', id: 'w-1', name: 'Newer' })
    expect(org).toHaveBeenCalledWith('o-1', 'New')
    expect(ws).toHaveBeenCalledWith('w-1', 'Newer')
  })

  it('suspends, adds, re-roles and removes a member', async () => {
    const status = vi.spyOn(api, 'setUnitStatus').mockResolvedValue({} as never)
    const add = vi.spyOn(api, 'addUnitMember').mockResolvedValue({} as never)
    const role = vi.spyOn(api, 'changeUnitMemberRole').mockResolvedValue({} as never)
    const remove = vi.spyOn(api, 'removeUnitMember').mockResolvedValue({} as never)
    const s = await change(() => useSetUnitStatus())
    await s.result.mutateAsync({ unit: 'organizations', id: 'o-1', action: 'suspend' as never })
    expect(status).toHaveBeenCalledWith('organizations', 'o-1', 'suspend')
    const a = await change(() => useAddUnitMember())
    await a.result.mutateAsync({
      unit: 'workspaces',
      id: 'w-1',
      userId: 'u-1',
      role: 'MEMBER' as never,
    })
    expect(add).toHaveBeenCalledWith('workspaces', 'w-1', { userId: 'u-1', role: 'MEMBER' })
    const r = await change(() => useChangeUnitMemberRole())
    await r.result.mutateAsync({
      unit: 'workspaces',
      id: 'w-1',
      membershipId: 'm-1',
      role: 'ADMIN' as never,
    })
    expect(role).toHaveBeenCalledWith('workspaces', 'w-1', 'm-1', 'ADMIN')
    const x = await change(() => useRemoveUnitMember())
    await x.result.mutateAsync({ unit: 'workspaces', id: 'w-1', membershipId: 'm-1' })
    expect(remove).toHaveBeenCalledWith('workspaces', 'w-1', 'm-1')
  })
})
