import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { MyTenant, Page, TenantMember, TenantRole } from '@/api'
import TeamTable from '@/features/team/TeamTable.vue'
import { useSessionStore } from '@/stores/session'
import { mountPanel, pageText, press } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const member = (id: string, over: Partial<TenantMember> = {}): TenantMember => ({
  id,
  userId: `u-${id}`,
  displayName: `Person ${id}`,
  email: `${id}@x.test`,
  role: 'MEMBER',
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const page = (items: TenantMember[], total = items.length, pageNo = 0): Page<TenantMember> => ({
  items,
  page: pageNo,
  size: 20,
  total,
})

/** The table as a person with `role` in the active tenant sees it, signed in as `you`. */
async function mountTeam(
  team: Page<TenantMember> | ApiError,
  role: TenantRole = 'OWNER',
  you: { id: string; email: string } | null = { id: 'u-me', email: 'me@x.test' },
) {
  const mine: MyTenant[] = [
    { tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role },
  ]
  vi.spyOn(api, 'listMyTenants').mockResolvedValue(mine)
  const list = vi
    .spyOn(api, 'listTeam')
    .mockImplementation(() =>
      team instanceof ApiError ? Promise.reject(team) : Promise.resolve(team),
    )
  const wrapper = await mountPanel(TeamTable)
  if (you) useSessionStore().user = { ...you, name: 'Me', role: 'Agent' }
  await flushPromises()
  return { wrapper, list }
}
const named = (wrapper: Awaited<ReturnType<typeof mountTeam>>['wrapper'], label: string) =>
  wrapper.find(`[aria-label="${label}"]`)

describe('TeamTable', () => {
  it('lists the team with role and status, marking the signed-in person', async () => {
    const { wrapper, list } = await mountTeam(
      page([
        member('m-1', { userId: 'u-me', role: 'ADMIN' }),
        member('m-2', { status: 'INVITED' }),
        member('m-3', { status: 'REVOKED' }),
        member('m-4', { displayName: null }),
        member('m-5', { displayName: null, email: null }),
      ]),
    )
    const text = wrapper.text()
    expect(text).toContain('Person m-1')
    expect(text).toContain('You')
    expect(text).toContain('Admin')
    expect(text).toContain('Invited')
    expect(text).toContain('Removed')
    expect(text).toContain('m-4@x.test')
    expect(text).toContain('Unnamed user')
    expect(list).toHaveBeenCalledWith({ page: 0, size: 20 })
  })

  it('recognises the signed-in person by e-mail when the ids differ', async () => {
    const { wrapper } = await mountTeam(
      page([member('m-1', { userId: 'u-other', email: 'ME@x.test' })]),
    )
    expect(wrapper.text()).toContain('You')
  })

  it('offers change and remove only for active members, and not for an owner to an admin', async () => {
    const { wrapper } = await mountTeam(
      page([member('m-1'), member('m-2', { status: 'REVOKED' }), member('m-3', { role: 'OWNER' })]),
      'ADMIN',
    )
    expect(named(wrapper, 'Change role of Person m-1').exists()).toBe(true)
    expect(named(wrapper, 'Change role of Person m-2').exists()).toBe(false)
    expect(named(wrapper, 'Change role of Person m-3').exists()).toBe(false)
  })

  it('lets an owner act on another owner', async () => {
    const { wrapper } = await mountTeam(page([member('m-3', { role: 'OWNER' })]), 'OWNER')
    expect(named(wrapper, 'Remove Person m-3').exists()).toBe(true)
  })

  it('opens the role dialog for the chosen person', async () => {
    const { wrapper } = await mountTeam(page([member('m-1')]))
    await named(wrapper, 'Change role of Person m-1').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('What Person m-1 may do in this tenant.')
    await press('Cancel')
    expect(pageText()).not.toContain('What Person m-1 may do')
  })

  it('opens the remove dialog for the chosen person, and removes them', async () => {
    const remove = vi.spyOn(api, 'removeMember').mockResolvedValue(member('m-1'))
    const { wrapper } = await mountTeam(page([member('m-1')]))
    await named(wrapper, 'Remove Person m-1').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Person m-1 loses access to this tenant at once.')
    document.querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('m-1')
  })

  it('does not open the remove dialog for yourself', async () => {
    const { wrapper } = await mountTeam(page([member('m-1', { userId: 'u-me' })]))
    await named(wrapper, 'Remove Person m-1').trigger('click')
    await flushPromises()
    expect(pageText()).not.toContain('loses access to this tenant')
  })

  it('says there is nobody yet', async () => {
    const { wrapper } = await mountTeam(page([], 0))
    expect(wrapper.text()).toContain('No members yet')
  })

  it('offers to try again when the team cannot be loaded', async () => {
    const { wrapper, list } = await mountTeam(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('The team could not be loaded.')
    list.mockResolvedValue(page([member('m-1')]))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-1'))
  })

  it('pages through the team', async () => {
    const { wrapper, list } = await mountTeam(page([member('m-1')], 45))
    expect(wrapper.text()).toContain('of 45 members')
    list.mockResolvedValue(page([member('m-2')], 45, 1))
    await wrapper.find('nav[aria-label="members pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() => expect(list).toHaveBeenCalledWith({ page: 1, size: 20 }))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-2'))
  })
})
