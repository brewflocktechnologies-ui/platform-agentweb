import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { Subscription, Tenant, TenantMember } from '@/api'
import ChangePlanDialog from '@/features/plan/ChangePlanDialog.vue'
import ChangeRoleDialog from '@/features/team/ChangeRoleDialog.vue'
import RemoveMemberDialog from '@/features/team/RemoveMemberDialog.vue'
import RenameDialog from '@/features/team/RenameDialog.vue'
import { field, openDialog, pageText, submit, type } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const tenant = { id: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE' } as Tenant
const member = (over: Partial<TenantMember> = {}): TenantMember => ({
  id: 'm-1',
  userId: 'u-1',
  displayName: 'Dana',
  email: 'dana@x.test',
  role: 'MEMBER',
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const closed = (wrapper: Awaited<ReturnType<typeof openDialog>>) =>
  wrapper.emitted('update:open')?.at(-1)?.[0] === false

describe('RenameDialog (team)', () => {
  it('starts with the current name, and renames to the trimmed new one', async () => {
    const rename = vi.spyOn(api, 'renameMyTenant').mockResolvedValue(tenant)
    const wrapper = await openDialog(RenameDialog, { currentName: 'Acme' }, 't-acme')
    expect(field('tenant-name')!.value).toBe('Acme')
    await type('tenant-name', '  Acme Group  ')
    await submit()
    await vi.waitFor(() => expect(rename).toHaveBeenCalledWith('Acme Group'))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('asks for a name when it is left empty, and clears the message once one is typed', async () => {
    const rename = vi.spyOn(api, 'renameMyTenant')
    await openDialog(RenameDialog, { currentName: 'Acme' }, 't-acme')
    await type('tenant-name', '   ')
    await submit()
    expect(pageText()).toContain('Enter a name for the tenant.')
    expect(rename).not.toHaveBeenCalled()
    await type('tenant-name', 'Acme 2')
    expect(pageText()).not.toContain('Enter a name for the tenant.')
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'renameMyTenant').mockRejectedValue(new ApiError(403, 'no'))
    const wrapper = await openDialog(RenameDialog, { currentName: 'Acme' }, 't-acme')
    await type('tenant-name', 'Other')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })
})

describe('ChangeRoleDialog', () => {
  it('closes without a request when the role is unchanged', async () => {
    const change = vi.spyOn(api, 'changeMemberRole')
    const wrapper = await openDialog(
      ChangeRoleDialog,
      { member: member(), canManageTenant: true },
      't-acme',
    )
    expect(pageText()).toContain('What Dana may do in this tenant.')
    await submit()
    expect(change).not.toHaveBeenCalled()
    expect(closed(wrapper)).toBe(true)
  })

  it('names a person without a name by e-mail', async () => {
    await openDialog(
      ChangeRoleDialog,
      { member: member({ displayName: null }), canManageTenant: false },
      't-acme',
    )
    expect(pageText()).toContain('What dana@x.test may do in this tenant.')
  })

  it('calls a person with neither name nor e-mail "this person"', async () => {
    await openDialog(
      ChangeRoleDialog,
      { member: member({ displayName: null, email: null }), canManageTenant: false },
      't-acme',
    )
    expect(pageText()).toContain('What this person may do in this tenant.')
  })

  it('changes the role to the one chosen, and closes', async () => {
    const change = vi.spyOn(api, 'changeMemberRole').mockResolvedValue(member({ role: 'ADMIN' }))
    const wrapper = await openDialog(
      ChangeRoleDialog,
      { member: member(), canManageTenant: true },
      't-acme',
    )
    wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', 'ADMIN')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(change).toHaveBeenCalledWith('m-1', 'ADMIN'))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'changeMemberRole').mockRejectedValue(new ApiError(409, 'last owner'))
    const wrapper = await openDialog(
      ChangeRoleDialog,
      { member: member(), canManageTenant: true },
      't-acme',
    )
    wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', 'OWNER')
    await flushPromises()
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })
})

describe('RemoveMemberDialog (team)', () => {
  it('removes the person and closes', async () => {
    const remove = vi.spyOn(api, 'removeMember').mockResolvedValue(member())
    const wrapper = await openDialog(RemoveMemberDialog, { member: member() }, 't-acme')
    expect(pageText()).toContain('Dana loses access to this tenant at once.')
    await submit()
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('m-1'))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('stays open when the person is already gone', async () => {
    vi.spyOn(api, 'removeMember').mockRejectedValue(new ApiError(404, 'gone'))
    const wrapper = await openDialog(RemoveMemberDialog, { member: member() }, 't-acme')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })
})

describe('ChangePlanDialog', () => {
  const props = { tenantId: 't-acme', tenantName: 'Acme', plan: 'PROFESSIONAL', status: 'TRIAL' }
  const saved = { plan: 'PROFESSIONAL', status: 'TRIAL' } as Subscription

  it('starts from the current plan and status, and saves them', async () => {
    const save = vi.spyOn(api, 'setSubscription').mockResolvedValue(saved)
    const wrapper = await openDialog(ChangePlanDialog, props, 't-acme')
    expect(pageText()).toContain('Acme can use at once')
    await submit()
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith('t-acme', { plan: 'PROFESSIONAL', status: 'TRIAL' }),
    )
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('falls back to Starter and Active for values it does not know', async () => {
    const save = vi.spyOn(api, 'setSubscription').mockResolvedValue(saved)
    await openDialog(ChangePlanDialog, { ...props, plan: 'LEGACY', status: 'PAUSED' }, 't-acme')
    await submit()
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith('t-acme', { plan: 'STARTER', status: 'ACTIVE' }),
    )
  })

  it('saves a plan and status that were chosen', async () => {
    const save = vi.spyOn(api, 'setSubscription').mockResolvedValue(saved)
    const wrapper = await openDialog(ChangePlanDialog, props, 't-acme')
    const [plan, status] = wrapper.findAllComponents({ name: 'PSelect' })
    plan!.vm.$emit('update:modelValue', 'ENTERPRISE')
    status!.vm.$emit('update:modelValue', 'CANCELLED')
    await flushPromises()
    await submit()
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith('t-acme', { plan: 'ENTERPRISE', status: 'CANCELLED' }),
    )
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'setSubscription').mockRejectedValue(new ApiError(422, 'no'))
    const wrapper = await openDialog(ChangePlanDialog, props, 't-acme')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })
})
