import { flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import AddMemberDialog from '@/features/orgs/AddMemberDialog.vue'
import RemoveMemberDialog from '@/features/orgs/RemoveMemberDialog.vue'
import StatusDialog from '@/features/orgs/StatusDialog.vue'
import ChangeStatusDialog from '@/features/tenants/ChangeStatusDialog.vue'
import { openDialog, pageText, press, submit } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

/** The two selects of the dialog, once the people are in: who to add, and in which role. */
async function selects(wrapper: VueWrapper) {
  await vi.waitFor(() => expect(wrapper.findAllComponents({ name: 'PSelect' })).toHaveLength(2))
  const [people, roles] = wrapper.findAllComponents({ name: 'PSelect' })
  return { people: people!, roles: roles! }
}
const itemsOf = (select: VueWrapper | DOMWrapper<Element>) =>
  (select as VueWrapper).vm.$attrs.items as { label: string; value: string }[]

const lastOpen = (wrapper: { emitted: (name: string) => unknown[][] | undefined }) =>
  wrapper.emitted('update:open')?.at(-1)

describe('AddMemberDialog (organizations and workspaces)', () => {
  const base = { unit: 'organizations', id: 'o-1', present: new Set<string>() }
  const person = (userId: string, displayName: string | null, email: string | null) =>
    ({ userId, displayName, email, status: 'ACTIVE' }) as never

  it('adds the chosen person with the default role, closes, and resets when opened again', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex', 'alex@x.test'), person('u-2', null, 'sam@x.test')],
    } as never)
    const add = vi.spyOn(api, 'addUnitMember').mockResolvedValue({} as never)
    const wrapper = await openDialog(AddMemberDialog, base, 't-acme')
    const { people } = await selects(wrapper)
    expect(pageText()).toContain('Choose someone from this tenant')
    people.vm.$emit('update:modelValue', 'u-1')
    await flushPromises()
    await submit()
    await vi.waitFor(() =>
      expect(add).toHaveBeenCalledWith('organizations', 'o-1', {
        userId: 'u-1',
        role: 'MEMBER',
      }),
    )
    await vi.waitFor(() => expect(lastOpen(wrapper)).toEqual([false]))

    // Reopened: nothing stays chosen.
    await wrapper.setProps({ open: true })
    await flushPromises()
    await submit()
    expect(pageText()).toContain('Choose a person.')
  })

  it('sends the role that was picked, and ignores a value that is not a role', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [
        person('u-2', null, 'sam@x.test'),
        person('u-3', null, null),
        person('u-4', 'Dana', null),
      ],
    } as never)
    const add = vi.spyOn(api, 'addUnitMember').mockResolvedValue({} as never)
    const wrapper = await openDialog(AddMemberDialog, base, 't-acme')
    const { people, roles } = await selects(wrapper)
    // A person without a display name is listed by email, one without either by id.
    const labels = itemsOf(people).map((i) => i.label)
    expect(labels).toEqual(['sam@x.test', 'u-3', 'Dana · '])
    const options = itemsOf(roles).map((i) => i.value)
    const other = options.find((v) => v !== 'MEMBER')!
    const before = roles.vm.$attrs['aria-label']
    roles.vm.$emit('update:modelValue', 'not-a-role')
    await flushPromises()
    expect(roles.vm.$attrs['aria-label']).toBe(before)
    roles.vm.$emit('update:modelValue', other)
    await flushPromises()
    people.vm.$emit('update:modelValue', 'u-2')
    await flushPromises()
    await submit()
    await vi.waitFor(() =>
      expect(add).toHaveBeenCalledWith('organizations', 'o-1', { userId: 'u-2', role: other }),
    )
  })

  it('refuses a choice that is no longer on offer and clears the message once one is made', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex', 'alex@x.test')],
    } as never)
    const add = vi.spyOn(api, 'addUnitMember')
    const wrapper = await openDialog(AddMemberDialog, base, 't-acme')
    const { people } = await selects(wrapper)
    people.vm.$emit('update:modelValue', 'u-gone')
    await flushPromises()
    await submit()
    expect(pageText()).toContain('Choose a person.')
    expect(add).not.toHaveBeenCalled()
    people.vm.$emit('update:modelValue', 'u-1')
    await flushPromises()
    expect(pageText()).not.toContain('Choose a person.')
  })

  it('stays open when the server refuses, and ignores a second submit while it waits', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex', 'alex@x.test')],
    } as never)
    let fail: (e: unknown) => void = () => undefined
    const add = vi.spyOn(api, 'addUnitMember').mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject
        }),
    )
    const wrapper = await openDialog(AddMemberDialog, base, 't-acme')
    const { people } = await selects(wrapper)
    people.vm.$emit('update:modelValue', 'u-1')
    await flushPromises()
    await submit()
    await submit()
    expect(add).toHaveBeenCalledTimes(1)
    fail(new ApiError(409, 'Already a member.'))
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('shows the people loading, and says so when they could not be loaded', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockReturnValue(new Promise(() => undefined))
    await openDialog(AddMemberDialog, base, 't-acme')
    expect(pageText()).toContain('Loading people')
    vi.restoreAllMocks()
    vi.spyOn(api, 'listPeopleToAdd').mockRejectedValue(new ApiError(500, 'down'))
    await openDialog(AddMemberDialog, { ...base, id: 'o-2' }, 't-acme')
    await vi.waitFor(() => expect(pageText()).toContain('The people could not be loaded.'))
  })

  it('leaves out the people who are already members', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex', 'alex@x.test'), person('u-2', 'Sam', 'sam@x.test')],
    } as never)
    const wrapper = await openDialog(
      AddMemberDialog,
      { ...base, present: new Set(['u-1']) },
      't-acme',
    )
    const { people } = await selects(wrapper)
    expect(itemsOf(people).map((i) => i.value)).toEqual(['u-2'])
  })

  it('describes the workspace case and what a workspace can add from', async () => {
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: [] } as never)
    await openDialog(
      AddMemberDialog,
      { unit: 'workspaces', id: 'w-1', organizationId: 'o-1', present: new Set<string>() },
      't-acme',
    )
    await vi.waitFor(() => expect(pageText()).toContain('No one to add'))
    expect(pageText()).toContain('already a member of the organization')
    expect(pageText()).toContain('is already in it')
  })
})

describe('RemoveMemberDialog', () => {
  const member = (over: Record<string, unknown> = {}) =>
    ({ id: 'm-1', userId: 'u-1', displayName: 'Alex', email: 'alex@x.test', ...over }) as never

  it('names the person and what they lose in an organization, then removes them', async () => {
    const remove = vi.spyOn(api, 'removeUnitMember').mockResolvedValue(undefined as never)
    const wrapper = await openDialog(
      RemoveMemberDialog,
      { unit: 'organizations', id: 'o-1', member: member() },
      't-acme',
    )
    expect(pageText()).toContain('Alex loses access to this organization')
    expect(pageText()).toContain('They stay in the tenant.')
    await submit()
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('organizations', 'o-1', 'm-1'))
    await vi.waitFor(() => expect(lastOpen(wrapper)).toEqual([false]))
  })

  it('names the person by email in a workspace', async () => {
    vi.spyOn(api, 'removeUnitMember').mockResolvedValue(undefined as never)
    await openDialog(
      RemoveMemberDialog,
      { unit: 'workspaces', id: 'w-1', member: member({ displayName: undefined }) },
      't-acme',
    )
    expect(pageText()).toContain('alex@x.test loses access to this workspace.')
    expect(pageText()).toContain('They stay in the organization.')
  })

  it('names someone with neither name nor email generically', async () => {
    await openDialog(
      RemoveMemberDialog,
      {
        unit: 'workspaces',
        id: 'w-1',
        member: member({ displayName: undefined, email: undefined }),
      },
      't-acme',
    )
    expect(pageText()).toContain('This person loses access to this workspace.')
  })

  it('stays open when the server refuses, and sends only one request while it waits', async () => {
    let fail: (e: unknown) => void = () => undefined
    const remove = vi.spyOn(api, 'removeUnitMember').mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject
        }),
    )
    const wrapper = await openDialog(
      RemoveMemberDialog,
      { unit: 'organizations', id: 'o-1', member: member() },
      't-acme',
    )
    await submit()
    await submit()
    expect(remove).toHaveBeenCalledTimes(1)
    fail(new ApiError(403, 'no'))
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('StatusDialog (organizations and workspaces)', () => {
  it.each([
    ['suspend', 'Suspend organization', 'is closed until it is activated again'],
    ['activate', 'Activate organization', 'opens again.'],
    ['archive', 'Archive organization', 'Archiving is final.'],
  ] as const)('words the %s action and applies it', async (action, title, line) => {
    const set = vi.spyOn(api, 'setUnitStatus').mockResolvedValue({} as never)
    const wrapper = await openDialog(
      StatusDialog,
      { unit: 'organizations', id: 'o-1', name: 'Support', action },
      't-acme',
    )
    expect(pageText()).toContain(title)
    expect(pageText()).toContain(`Support ${line}`.replace('Support Archiving', 'Archiving'))
    await submit()
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('organizations', 'o-1', action))
    await vi.waitFor(() => expect(lastOpen(wrapper)).toEqual([false]))
  })

  it('stays open when the server refuses, and sends one request while it waits', async () => {
    let fail: (e: unknown) => void = () => undefined
    const set = vi.spyOn(api, 'setUnitStatus').mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject
        }),
    )
    const wrapper = await openDialog(
      StatusDialog,
      { unit: 'workspaces', id: 'w-1', name: 'Desk', action: 'suspend' },
      't-acme',
    )
    expect(pageText()).toContain('Suspend workspace')
    await submit()
    await submit()
    expect(set).toHaveBeenCalledTimes(1)
    fail(new ApiError(500, 'down'))
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('ChangeStatusDialog (tenants)', () => {
  const props = { tenantId: 't-1', tenantName: 'Acme' }

  it('suspends a tenant and closes', async () => {
    const suspend = vi.spyOn(api, 'suspendTenant').mockResolvedValue({} as never)
    const activate = vi.spyOn(api, 'activateTenant')
    const wrapper = await openDialog(ChangeStatusDialog, { ...props, action: 'suspend' })
    expect(pageText()).toContain('Suspend tenant')
    expect(pageText()).toContain('Acme is closed at once')
    await submit()
    await vi.waitFor(() => expect(suspend).toHaveBeenCalledWith('t-1'))
    expect(activate).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(lastOpen(wrapper)).toEqual([false]))
  })

  it('activates a tenant and closes', async () => {
    const activate = vi.spyOn(api, 'activateTenant').mockResolvedValue({} as never)
    const suspend = vi.spyOn(api, 'suspendTenant')
    const wrapper = await openDialog(ChangeStatusDialog, { ...props, action: 'activate' })
    expect(pageText()).toContain('Activate tenant')
    expect(pageText()).toContain('Acme opens again for its members.')
    await submit()
    await vi.waitFor(() => expect(activate).toHaveBeenCalledWith('t-1'))
    expect(suspend).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(lastOpen(wrapper)).toEqual([false]))
  })

  it('stays open when the server refuses, and sends one request while it waits', async () => {
    let fail: (e: unknown) => void = () => undefined
    const activate = vi.spyOn(api, 'activateTenant').mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject
        }),
    )
    const wrapper = await openDialog(ChangeStatusDialog, { ...props, action: 'activate' })
    await submit()
    await submit()
    expect(activate).toHaveBeenCalledTimes(1)
    fail(new ApiError(500, 'down'))
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('cancelling', () => {
  const candidate = { userId: 'u-1', displayName: 'Alex', email: 'alex@x.test', status: 'ACTIVE' }

  it.each([
    [
      'AddMemberDialog',
      AddMemberDialog,
      { unit: 'organizations', id: 'o-1', present: new Set<string>() },
    ],
    [
      'RemoveMemberDialog',
      RemoveMemberDialog,
      { unit: 'organizations', id: 'o-1', member: { id: 'm-1', userId: 'u-1' } },
    ],
    [
      'StatusDialog',
      StatusDialog,
      { unit: 'organizations', id: 'o-1', name: 'Support', action: 'archive' },
    ],
    [
      'ChangeStatusDialog',
      ChangeStatusDialog,
      { tenantId: 't-1', tenantName: 'Acme', action: 'suspend' },
    ],
  ] as const)('closes %s without changing anything', async (_name, component, props) => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({ items: [candidate] } as never)
    const calls = [
      vi.spyOn(api, 'addUnitMember'),
      vi.spyOn(api, 'removeUnitMember'),
      vi.spyOn(api, 'setUnitStatus'),
      vi.spyOn(api, 'suspendTenant'),
    ]
    const wrapper = await openDialog(component, { ...props }, 't-acme')
    await press('Cancel')
    expect(lastOpen(wrapper)).toEqual([false])
    for (const call of calls) expect(call).not.toHaveBeenCalled()
  })
})
