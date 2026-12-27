import { flushPromises } from '@vue/test-utils'
import { PSelect } from '@brewflocktechnologies-ui/ui-kit'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { Page, UnitMember } from '@/api'
import MembersPanel from '@/features/orgs/MembersPanel.vue'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const member = (id: string, over: Partial<UnitMember> = {}): UnitMember => ({
  id,
  userId: `u-${id}`,
  displayName: `Person ${id}`,
  email: `${id}@x.test`,
  role: 'MEMBER',
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const page = (items: UnitMember[], total = items.length, pageNo = 0): Page<UnitMember> => ({
  items,
  page: pageNo,
  size: 20,
  total,
})
const props = (over: Record<string, unknown> = {}) => ({
  unit: 'organizations',
  id: 'org-1',
  editable: true,
  canManage: true,
  ...over,
})
const labelled = (wrapper: Awaited<ReturnType<typeof mountPanel>>, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)

/** What the role menu does when an option is picked. */
const choose = (wrapper: Awaited<ReturnType<typeof mountPanel>>, value: string) =>
  wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', value)

async function mountMembers(
  members: Page<UnitMember> | ApiError,
  over: Record<string, unknown> = {},
) {
  const list = vi
    .spyOn(api, 'listUnitMembers')
    .mockImplementation(() =>
      members instanceof ApiError ? Promise.reject(members) : Promise.resolve(members),
    )
  const wrapper = await mountPanel(MembersPanel, props(over))
  await flushPromises()
  return { wrapper, list }
}

describe('MembersPanel', () => {
  it('lists the members with role, status and a remove button for active ones', async () => {
    const { wrapper, list } = await mountMembers(
      page([
        member('m-1', { role: 'ADMIN' }),
        member('m-2', { status: 'REVOKED' }),
        member('m-3', { displayName: null }),
        member('m-4', { displayName: null, email: null }),
      ]),
    )
    const text = wrapper.text()
    expect(text).toContain('Person m-1')
    expect(text).toContain('Removed')
    expect(text).toContain('Active')
    expect(text).toContain('m-3@x.test')
    expect(text).toContain('Unnamed user')
    expect(labelled(wrapper, 'Remove Person m-1')).toBeDefined()
    expect(labelled(wrapper, 'Remove Person m-2')).toBeUndefined()
    expect(list).toHaveBeenCalledWith('organizations', 'org-1', {
      page: 0,
      size: expect.any(Number),
    })
  })

  it('does not ask for the members of a person who may not manage them', async () => {
    const { wrapper, list } = await mountMembers(page([member('m-1')]), { canManage: false })
    expect(list).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Person m-1')
  })

  it('shows roles as text, and offers no add button, when it cannot be edited', async () => {
    const { wrapper } = await mountMembers(page([member('m-1', { role: 'ADMIN' })]), {
      editable: false,
    })
    expect(labelled(wrapper, 'Add member')).toBeUndefined()
    expect(wrapper.findComponent(PSelect).exists()).toBe(false)
    expect(wrapper.text()).toContain('Admin')
    expect(labelled(wrapper, 'Remove Person m-1')).toBeDefined()
  })

  it('says there are no members yet', async () => {
    const { wrapper } = await mountMembers(page([], 0))
    expect(wrapper.text()).toContain('No members yet')
  })

  it('offers to try again when the members cannot be loaded', async () => {
    const { wrapper, list } = await mountMembers(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('Members could not be loaded.')
    list.mockResolvedValue(page([member('m-1')]))
    await labelled(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-1'))
  })

  it('changes a role when another one is chosen', async () => {
    const change = vi.spyOn(api, 'changeUnitMemberRole').mockResolvedValue({} as never)
    const { wrapper } = await mountMembers(page([member('m-1')]))
    choose(wrapper, 'ADMIN')
    await flushPromises()
    expect(change).toHaveBeenCalledWith('organizations', 'org-1', 'm-1', 'ADMIN')
  })

  it('ignores the role it already has, and a value that is not a role', async () => {
    const change = vi.spyOn(api, 'changeUnitMemberRole').mockResolvedValue({} as never)
    const { wrapper } = await mountMembers(page([member('m-1')]))
    choose(wrapper, 'MEMBER')
    choose(wrapper, 'OWNER')
    await flushPromises()
    expect(change).not.toHaveBeenCalled()
  })

  it('survives a role change the server refuses', async () => {
    const change = vi
      .spyOn(api, 'changeUnitMemberRole')
      .mockRejectedValue(new ApiError(409, 'last admin'))
    const { wrapper } = await mountMembers(page([member('m-1', { role: 'ADMIN' })]))
    choose(wrapper, 'MEMBER')
    await flushPromises()
    expect(change).toHaveBeenCalled()
    expect(wrapper.text()).toContain('Person m-1')
  })

  it('opens the add dialog, and the remove dialog for the chosen member', async () => {
    const { wrapper } = await mountMembers(page([member('m-1')]))
    await labelled(wrapper, 'Add member')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    document.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      if (b.textContent?.trim() === 'Cancel') b.click()
    })
    await flushPromises()
    await labelled(wrapper, 'Remove Person m-1')!.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Person m-1')
  })

  it('pages through the members', async () => {
    const { wrapper, list } = await mountMembers(page([member('m-1')], 45))
    expect(wrapper.text()).toContain('of 45 members')
    list.mockResolvedValue(page([member('m-2')], 45, 1))
    await wrapper.find('nav[aria-label="members pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-2'))
  })
})
