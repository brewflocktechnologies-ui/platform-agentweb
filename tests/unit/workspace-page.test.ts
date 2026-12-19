import { config, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { Organization, TenantRole, Workspace } from '@/api'
import WorkspacePage from '@/pages/WorkspacePage.vue'
import { mountPanel } from './dialog-helper'
import { fakeShell, workspace } from './shell-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p

afterEach(() => {
  config.global.plugins = setupPlugins
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const org = (over: Partial<Organization> = {}): Organization => ({
  id: 'o-1',
  name: 'Acme Group',
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const settle = <T>(value: T | ApiError) =>
  value instanceof ApiError ? Promise.reject(value) : Promise.resolve(value)

interface Fakes {
  workspace?: Workspace | ApiError
  organization?: Organization | ApiError
}
async function mountWorkspace(role: TenantRole, fakes: Fakes = {}) {
  fakeShell({ role })
  const spies = {
    workspace: vi
      .spyOn(api, 'getWorkspace')
      .mockImplementation(() => settle(fakes.workspace ?? workspace('w-1', 'Support'))),
    organization: vi
      .spyOn(api, 'getOrganization')
      .mockImplementation(() => settle(fakes.organization ?? org())),
    members: vi
      .spyOn(api, 'listUnitMembers')
      .mockResolvedValue({ items: [], page: 0, size: 20, total: 0 }),
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/workspaces/:id', component: { template: '<div />' } },
      { path: '/:rest(.*)*', component: { template: '<div />' } },
    ],
  })
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
  await router.push('/workspaces/w-1')
  const wrapper = await mountPanel(WorkspacePage)
  await flushPromises()
  return { wrapper, ...spies }
}
type Wrapper = Awaited<ReturnType<typeof mountWorkspace>>['wrapper']
const named = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)
/** Reka's tabs switch on mouse down, not on click. */
async function openTab(wrapper: Wrapper, name: string) {
  const tab = wrapper.findAll('[role="tab"]').find((t) => t.text() === name)
  if (!tab) throw new Error(`No tab "${name}"`)
  await tab.trigger('mousedown', { button: 0, ctrlKey: false })
  await flushPromises()
}

describe('WorkspacePage', () => {
  it('shows the workspace, the organization it belongs to and the path to it', async () => {
    const { wrapper, workspace: spy } = await mountWorkspace('OWNER')
    const text = wrapper.text()
    expect(text).toContain('Support')
    expect(text).toContain('Acme Group')
    expect(text).toContain('Organizations')
    expect(spy).toHaveBeenCalledWith('w-1')
    expect(wrapper.find('nav[aria-label="Path to this workspace"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/organizations/o-1"]').exists()).toBe(true)
  })

  it('names the organization generically while it has not loaded or cannot be read', async () => {
    const { wrapper } = await mountWorkspace('OWNER', { organization: new ApiError(403, 'no') })
    expect(wrapper.text()).toContain('its organization')
  })

  it('has a members tab only for those who manage workspaces', async () => {
    const owner = await mountWorkspace('OWNER')
    expect(owner.wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(
      expect.arrayContaining(['Overview', 'Members']),
    )
    await openTab(owner.wrapper, 'Members')
    await vi.waitFor(() => expect(owner.members).toHaveBeenCalled())
    const member = await mountWorkspace('MEMBER')
    expect(member.wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Overview'])
  })

  it('lets members be added to an active workspace, but not to one of an archived organization', async () => {
    const open = await mountWorkspace('OWNER')
    await openTab(open.wrapper, 'Members')
    expect(named(open.wrapper, 'Add member')).toBeDefined()
    const closed = await mountWorkspace('OWNER', { organization: org({ status: 'ARCHIVED' }) })
    await openTab(closed.wrapper, 'Members')
    expect(named(closed.wrapper, 'Add member')).toBeUndefined()
  })

  it('says an archived workspace is final', async () => {
    const { wrapper } = await mountWorkspace('OWNER', {
      workspace: { ...workspace('w-1', 'Support'), status: 'ARCHIVED' },
    })
    expect(wrapper.text()).toContain('Archiving is final')
  })

  it('offers the unit actions to those who manage workspaces only', async () => {
    const owner = await mountWorkspace('OWNER')
    expect(named(owner.wrapper, 'Suspend')).toBeDefined()
    const member = await mountWorkspace('MEMBER')
    expect(named(member.wrapper, 'Suspend')).toBeUndefined()
  })

  it('says there is no such workspace, or that it is not for this person', async () => {
    const gone = await mountWorkspace('OWNER', { workspace: new ApiError(404, 'none') })
    expect(gone.wrapper.text()).toContain('No such workspace')
    expect(gone.wrapper.text()).toContain('Back to organizations')
    const refused = await mountWorkspace('OWNER', { workspace: new ApiError(403, 'no') })
    expect(refused.wrapper.text()).toContain('You do not have access to this')
  })

  it('offers to try again when the workspace cannot be loaded', async () => {
    const { wrapper, workspace: spy } = await mountWorkspace('OWNER', {
      workspace: new ApiError(500, 'down'),
    })
    expect(wrapper.text()).toContain('The workspace could not be loaded.')
    spy.mockResolvedValue(workspace('w-1', 'Support'))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Support'))
  })
})
