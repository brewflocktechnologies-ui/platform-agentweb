import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import CreateTenantDialog from '@/features/tenants/CreateTenantDialog.vue'
import NameDialog from '@/features/orgs/NameDialog.vue'
import AddMemberDialog from '@/features/team/AddMemberDialog.vue'
import {
  buttonWith,
  field,
  openDialog,
  pageText,
  press,
  pressWith,
  submit,
  type,
} from './dialog-helper'

afterEach(() => vi.restoreAllMocks())

const user = { id: 'u-9', displayName: 'Dana Owner', email: 'dana@x.test' }

describe('CreateTenantDialog', () => {
  it('names every missing or invalid answer at once', async () => {
    const create = vi.spyOn(api, 'createTenant')
    await openDialog(CreateTenantDialog)
    await submit()
    const text = pageText()
    expect(text).toContain('Enter a name for the tenant.')
    expect(text).toContain('Use 3 to 63 lower-case letters, digits or hyphens')
    expect(text).toContain('Choose the first owner.')
    expect(create).not.toHaveBeenCalled()
  })

  it('suggests the key from the name until the person edits the key', async () => {
    await openDialog(CreateTenantDialog)
    await type('tenant-name', 'Acme Support')
    expect(field('tenant-key')!.value).toBe('acme-support')
    await type('tenant-key', 'my-own-key')
    await type('tenant-name', 'Something Else')
    expect(field('tenant-key')!.value).toBe('my-own-key')
  })

  it('searches for the owner, lets the person pick and change them, then creates the tenant', async () => {
    vi.spyOn(api, 'searchUsers').mockResolvedValue([user])
    const create = vi.spyOn(api, 'createTenant').mockResolvedValue({ id: 't-new' } as never)
    const wrapper = await openDialog(CreateTenantDialog)
    await type('tenant-name', 'Acme Support')
    await type('tenant-owner', 'da')
    await vi.waitFor(() => expect(pageText()).toContain('Dana Owner'))
    await pressWith('dana@x.test')
    expect(document.querySelector('.owner-chosen')?.textContent).toContain('dana@x.test')
    await press('Change')
    expect(field('tenant-owner')).not.toBeNull()
    await type('tenant-owner', 'da')
    await vi.waitFor(() => expect(buttonWith('dana@x.test')).toBeDefined())
    await pressWith('dana@x.test')
    await submit()
    await vi.waitFor(() => expect(wrapper.emitted('created')).toEqual([['t-new']]))
    expect(create).toHaveBeenCalledWith(
      { tenantKey: 'acme-support', name: 'Acme Support', ownerUserId: 'u-9' },
      expect.any(String),
    )
    expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false])
  })

  it('says so when no user matches', async () => {
    vi.spyOn(api, 'searchUsers').mockResolvedValue([])
    await openDialog(CreateTenantDialog)
    await type('tenant-owner', 'zz')
    await vi.waitFor(() => expect(pageText()).toContain('No user matches.'))
  })

  it('reports a key that is already used, and keeps the dialog open', async () => {
    vi.spyOn(api, 'searchUsers').mockResolvedValue([user])
    vi.spyOn(api, 'createTenant').mockRejectedValue(new ApiError(409, 'taken'))
    const wrapper = await openDialog(CreateTenantDialog)
    await type('tenant-name', 'Acme Support')
    await type('tenant-owner', 'da')
    await vi.waitFor(() => expect(buttonWith('dana@x.test')).toBeDefined())
    await pressWith('dana@x.test')
    await submit()
    await vi.waitFor(() =>
      expect(pageText()).toContain('This key is already used by another tenant.'),
    )
    expect(wrapper.emitted('created')).toBeUndefined()
  })

  it('keeps the dialog open when the server fails for another reason', async () => {
    vi.spyOn(api, 'searchUsers').mockResolvedValue([user])
    const create = vi.spyOn(api, 'createTenant').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(CreateTenantDialog)
    await type('tenant-name', 'Acme Support')
    await type('tenant-owner', 'da')
    await vi.waitFor(() => expect(buttonWith('dana@x.test')).toBeDefined())
    await pressWith('dana@x.test')
    await submit()
    await vi.waitFor(() => expect(create).toHaveBeenCalled())
    await flushPromises()
    expect(wrapper.emitted('created')).toBeUndefined()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('NameDialog (organizations and workspaces)', () => {
  it('asks for a name, and for at most 200 characters', async () => {
    const create = vi.spyOn(api, 'createOrganization')
    await openDialog(NameDialog, { unit: 'organizations', intent: 'create' })
    await submit()
    expect(pageText()).toContain('Enter a name for the organization.')
    await type('unit-name', 'x'.repeat(201))
    await submit()
    expect(pageText()).toContain('Use at most 200 characters.')
    expect(create).not.toHaveBeenCalled()
  })

  it('creates an organization with one key per opening, and tells the parent', async () => {
    const create = vi.spyOn(api, 'createOrganization').mockResolvedValue({ id: 'o-new' } as never)
    const wrapper = await openDialog(NameDialog, { unit: 'organizations', intent: 'create' })
    await type('unit-name', '  Acme Corp ')
    await submit()
    await vi.waitFor(() => expect(wrapper.emitted('created')).toEqual([['o-new']]))
    expect(create).toHaveBeenCalledWith('Acme Corp', expect.any(String))
    expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false])
  })

  it('creates a workspace inside its organization', async () => {
    const create = vi.spyOn(api, 'createWorkspace').mockResolvedValue({ id: 'w-new' } as never)
    const wrapper = await openDialog(NameDialog, {
      unit: 'workspaces',
      intent: 'create',
      parentId: 'o-1',
    })
    expect(pageText()).toContain('New workspace')
    await type('unit-name', 'Support')
    await submit()
    await vi.waitFor(() => expect(wrapper.emitted('created')).toEqual([['w-new']]))
    expect(create).toHaveBeenCalledWith('o-1', 'Support', expect.any(String))
  })

  it('starts a rename with the current name and renames the unit', async () => {
    const rename = vi.spyOn(api, 'renameOrganization').mockResolvedValue({} as never)
    const wrapper = await openDialog(NameDialog, {
      unit: 'organizations',
      intent: 'rename',
      id: 'o-1',
      currentName: 'Old name',
    })
    expect(field('unit-name')!.value).toBe('Old name')
    await type('unit-name', 'New name')
    await submit()
    await vi.waitFor(() => expect(rename).toHaveBeenCalledWith('o-1', 'New name'))
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('renames a workspace by its own call', async () => {
    const rename = vi.spyOn(api, 'renameWorkspace').mockResolvedValue({} as never)
    await openDialog(NameDialog, {
      unit: 'workspaces',
      intent: 'rename',
      id: 'w-1',
      currentName: 'Old',
    })
    await type('unit-name', 'Newer')
    await submit()
    await vi.waitFor(() => expect(rename).toHaveBeenCalledWith('w-1', 'Newer'))
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'createOrganization').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(NameDialog, { unit: 'organizations', intent: 'create' })
    await type('unit-name', 'Acme')
    await submit()
    await flushPromises()
    expect(wrapper.emitted('created')).toBeUndefined()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('AddMemberDialog (team)', () => {
  it('asks for the whole address before it looks anyone up', async () => {
    const lookup = vi.spyOn(api, 'lookupUser')
    await openDialog(AddMemberDialog, { canManageTenant: true })
    await press('Find')
    expect(pageText()).toContain('Enter the whole e-mail address.')
    expect(lookup).not.toHaveBeenCalled()
  })

  it('refuses to add before a person is found', async () => {
    const add = vi.spyOn(api, 'addMember')
    await openDialog(AddMemberDialog, { canManageTenant: true })
    await type('member-email', 'dana@x.test')
    await submit()
    expect(pageText()).toContain('Find the person by their whole e-mail address first.')
    expect(add).not.toHaveBeenCalled()
  })

  it('says when no one has that address, and clears it when the address changes', async () => {
    vi.spyOn(api, 'lookupUser').mockResolvedValue(null)
    await openDialog(AddMemberDialog, { canManageTenant: true })
    await type('member-email', 'nobody@x.test')
    await press('Find')
    await vi.waitFor(() =>
      expect(pageText()).toContain('No one has signed in with that address yet.'),
    )
    await type('member-email', 'other@x.test')
    expect(pageText()).not.toContain('No one has signed in with that address yet.')
  })

  it('finds the person and adds them as a member', async () => {
    vi.spyOn(api, 'lookupUser').mockResolvedValue(user)
    const add = vi.spyOn(api, 'addMember').mockResolvedValue({} as never)
    const wrapper = await openDialog(AddMemberDialog, { canManageTenant: true })
    await type('member-email', 'dana@x.test')
    await press('Find')
    await vi.waitFor(() => expect(pageText()).toContain('Dana Owner'))
    await submit()
    await vi.waitFor(() => expect(add).toHaveBeenCalledWith({ userId: 'u-9', role: 'MEMBER' }))
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('keeps the dialog open when the search or the add fails', async () => {
    vi.spyOn(api, 'lookupUser')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue(user)
    vi.spyOn(api, 'addMember').mockRejectedValue(new ApiError(409, 'already a member'))
    const wrapper = await openDialog(AddMemberDialog, { canManageTenant: false })
    await type('member-email', 'dana@x.test')
    await press('Find')
    await flushPromises()
    expect(document.querySelector('.team-found')).toBeNull()
    await press('Find')
    await vi.waitFor(() =>
      expect(document.querySelector('.team-found')?.textContent).toContain('Dana Owner'),
    )
    await submit()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
