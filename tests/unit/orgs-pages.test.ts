import { config, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { MyTenant, Organization, Page, TenantRole, Workspace } from '@/api'
import OrganizationPage from '@/pages/OrganizationPage.vue'
import OrganizationsPage from '@/pages/OrganizationsPage.vue'
import { mountPanel } from './dialog-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p

afterEach(() => {
  config.global.plugins = setupPlugins
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const org = (id: string, over: Partial<Organization> = {}): Organization => ({
  id,
  name: `Org ${id}`,
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const space = (id: string, over: Partial<Workspace> = {}): Workspace => ({
  ...org(id),
  name: `Space ${id}`,
  organizationId: 'o-1',
  ...over,
})
const page = <T>(items: T[], total = items.length, pageNo = 0): Page<T> => ({
  items,
  page: pageNo,
  size: 20,
  total,
})
const settle = <T>(value: T | ApiError) =>
  value instanceof ApiError ? Promise.reject(value) : Promise.resolve(value)

/** Signs the person in with `role` in the active tenant (`null`: in no tenant), and mounts on `path`. */
async function mountAt(
  component: typeof OrganizationPage,
  route: string,
  path: string,
  role: TenantRole | null,
) {
  const mine: MyTenant[] = role
    ? [{ tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role }]
    : []
  vi.spyOn(api, 'listMyTenants').mockResolvedValue(mine)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: route, component: { template: '<div />' } },
      { path: '/:rest(.*)*', component: { template: '<div />' } },
    ],
  })
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
  await router.push(path)
  const wrapper = await mountPanel(component)
  await flushPromises()
  return { wrapper, router }
}
type Wrapper = Awaited<ReturnType<typeof mountAt>>['wrapper']
const named = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)
/** Reka's tabs switch on mouse down, not on click. */
async function openTab(wrapper: Wrapper, name: string) {
  const tab = wrapper.findAll('[role="tab"]').find((t) => t.text() === name)
  if (!tab) throw new Error(`No tab "${name}"`)
  await tab.trigger('mousedown', { button: 0, ctrlKey: false })
  await flushPromises()
}

describe('OrganizationsPage', () => {
  interface Fakes {
    orgs?: Page<Organization> | ApiError
    mine?: Page<Workspace> | ApiError
  }
  const mountList = (role: TenantRole | null, fakes: Fakes = {}) => {
    const spies = {
      orgs: vi
        .spyOn(api, 'listOrganizations')
        .mockImplementation(() =>
          settle(fakes.orgs ?? page([org('o-1'), org('o-2', { status: 'SUSPENDED' })])),
        ),
      mine: vi
        .spyOn(api, 'listMyWorkspaces')
        .mockImplementation(() => settle(fakes.mine ?? page([space('w-1')]))),
    }
    return mountAt(OrganizationsPage, '/organizations', '/organizations', role).then((m) => ({
      ...m,
      ...spies,
    }))
  }

  it('lists the organizations with their status, and opens one by its link', async () => {
    const { wrapper, router, orgs } = await mountList('OWNER')
    expect(wrapper.text()).toContain('Org o-1')
    expect(wrapper.text()).toContain('Suspended')
    expect(orgs).toHaveBeenCalledWith({ page: 0, size: expect.any(Number) })
    await wrapper
      .findAll('a')
      .find((a) => a.text() === 'Org o-1')!
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/organizations/o-1')
  })

  it('offers a new organization only to those who manage them', async () => {
    const owner = await mountList('OWNER')
    expect(named(owner.wrapper, '+ New organization')).toBeDefined()
    await named(owner.wrapper, '+ New organization')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    const member = await mountList('MEMBER')
    expect(named(member.wrapper, '+ New organization')).toBeUndefined()
  })

  it('says so when there is no organization, by what the person can do about it', async () => {
    const owner = await mountList('OWNER', { orgs: page([], 0) })
    expect(owner.wrapper.text()).toContain('No organizations yet')
    const member = await mountList('MEMBER', { orgs: page([], 0) })
    expect(member.wrapper.text()).toContain('You are not in any organization')
  })

  it('offers to try again when the organizations cannot be loaded', async () => {
    const { wrapper, orgs } = await mountList('OWNER', { orgs: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('Organizations could not be loaded.')
    orgs.mockResolvedValue(page([org('o-1')]))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org o-1'))
  })

  it('pages through the organizations', async () => {
    const { wrapper, orgs } = await mountList('OWNER', { orgs: page([org('o-1')], 45) })
    orgs.mockResolvedValue(page([org('o-9')], 45, 1))
    await wrapper.find('nav[aria-label="organizations pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org o-9'))
  })

  it('shows the workspaces of the person on the second tab, and opens one', async () => {
    const { wrapper, router } = await mountList('MEMBER')
    await openTab(wrapper, 'My workspaces')
    expect(wrapper.text()).toContain('Space w-1')
    await wrapper
      .findAll('a')
      .find((a) => a.text() === 'Space w-1')!
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/workspaces/w-1')
  })

  it('says the person is in no workspace, or that the workspaces cannot be loaded', async () => {
    const empty = await mountList('MEMBER', { mine: page([], 0) })
    await openTab(empty.wrapper, 'My workspaces')
    expect(empty.wrapper.text()).toContain('You are not in any workspace')
    const broken = await mountList('MEMBER', { mine: new ApiError(500, 'down') })
    await openTab(broken.wrapper, 'My workspaces')
    await vi.waitFor(() =>
      expect(broken.wrapper.text()).toContain('Your workspaces could not be loaded.'),
    )
    broken.mine.mockResolvedValue(page([space('w-2')]))
    await named(broken.wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(broken.wrapper.text()).toContain('Space w-2'))
  })

  it('says the person is in no tenant', async () => {
    const { wrapper } = await mountList(null)
    expect(wrapper.text()).toContain('You are not a member of any tenant')
  })
})

describe('OrganizationPage', () => {
  interface Fakes {
    org?: Organization | ApiError
    spaces?: Page<Workspace> | ApiError
  }
  const mountOne = (role: TenantRole, fakes: Fakes = {}) => {
    const spies = {
      org: vi
        .spyOn(api, 'getOrganization')
        .mockImplementation(() => settle(fakes.org ?? org('o-1'))),
      spaces: vi
        .spyOn(api, 'listWorkspaces')
        .mockImplementation(() => settle(fakes.spaces ?? page([space('w-1')]))),
      members: vi
        .spyOn(api, 'listUnitMembers')
        .mockResolvedValue({ items: [], page: 0, size: 20, total: 0 }),
    }
    return mountAt(OrganizationPage, '/organizations/:id', '/organizations/o-1', role).then(
      (m) => ({
        ...m,
        ...spies,
      }),
    )
  }

  it('shows the organization with its workspaces, and opens one', async () => {
    const { wrapper, router, spaces } = await mountOne('OWNER')
    expect(wrapper.text()).toContain('Org o-1')
    expect(wrapper.text()).toContain('Space w-1')
    expect(spaces).toHaveBeenCalledWith('o-1', { page: 0, size: expect.any(Number) })
    await wrapper
      .findAll('a')
      .find((a) => a.text() === 'Space w-1')!
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/workspaces/w-1')
  })

  it('offers a new workspace to those who manage workspaces, in an active organization', async () => {
    const { wrapper } = await mountOne('ADMIN')
    expect(named(wrapper, 'New workspace')).toBeDefined()
    await named(wrapper, 'New workspace')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('offers no new workspace in a suspended organization or to a member', async () => {
    const suspended = await mountOne('OWNER', { org: org('o-1', { status: 'SUSPENDED' }) })
    expect(named(suspended.wrapper, 'New workspace')).toBeUndefined()
    const member = await mountOne('MEMBER')
    expect(named(member.wrapper, 'New workspace')).toBeUndefined()
  })

  it('has a members tab only for those who manage organizations', async () => {
    const admin = await mountOne('ADMIN')
    expect(admin.wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(
      expect.arrayContaining(['Workspaces', 'Members']),
    )
    await openTab(admin.wrapper, 'Members')
    await vi.waitFor(() => expect(admin.members).toHaveBeenCalled())
    const member = await mountOne('MEMBER')
    expect(member.wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Workspaces'])
  })

  it('says an archived organization is final', async () => {
    const { wrapper } = await mountOne('OWNER', { org: org('o-1', { status: 'ARCHIVED' }) })
    expect(wrapper.text()).toContain('Archiving is final')
  })

  it('says there are no workspaces, by what the person can do', async () => {
    const owner = await mountOne('ADMIN', { spaces: page([], 0) })
    expect(owner.wrapper.text()).toContain('Create the first workspace of this organization.')
    const member = await mountOne('MEMBER', { spaces: page([], 0) })
    expect(member.wrapper.text()).toContain('There is no workspace you can see here.')
  })

  it('offers to try again when the workspaces cannot be loaded, and pages', async () => {
    const { wrapper, spaces } = await mountOne('OWNER', { spaces: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('Workspaces could not be loaded.')
    spaces.mockResolvedValue(page([space('w-1')], 45))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Space w-1'))
    spaces.mockResolvedValue(page([space('w-8')], 45, 1))
    await wrapper.find('nav[aria-label="workspaces pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Space w-8'))
  })

  it('says there is no such organization, or that it is not for this person', async () => {
    const gone = await mountOne('OWNER', { org: new ApiError(404, 'none') })
    expect(gone.wrapper.text()).toContain('No such organization')
    expect(gone.wrapper.text()).toContain('Back to organizations')
    const refused = await mountOne('OWNER', { org: new ApiError(403, 'no') })
    expect(refused.wrapper.text()).toContain('You do not have access to this')
  })

  it('offers to try again when the organization cannot be loaded', async () => {
    const { wrapper, org: spy } = await mountOne('OWNER', { org: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('The organization could not be loaded.')
    spy.mockResolvedValue(org('o-1'))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org o-1'))
  })

  it('offers the unit actions that fit the status to those who manage it', async () => {
    const active = await mountOne('OWNER')
    for (const label of ['Rename', 'Suspend', 'Archive'])
      expect(named(active.wrapper, label)).toBeDefined()
    await named(active.wrapper, 'Rename')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    const suspended = await mountOne('OWNER', { org: org('o-1', { status: 'SUSPENDED' }) })
    expect(named(suspended.wrapper, 'Activate')).toBeDefined()
    expect(named(suspended.wrapper, 'Rename')!.attributes('disabled')).toBeDefined()
    await named(suspended.wrapper, 'Activate')!.trigger('click')
    await flushPromises()
    const archived = await mountOne('OWNER', { org: org('o-1', { status: 'ARCHIVED' }) })
    expect(named(archived.wrapper, 'Archive')).toBeUndefined()
    const member = await mountOne('MEMBER')
    expect(named(member.wrapper, 'Suspend')).toBeUndefined()
  })
})
