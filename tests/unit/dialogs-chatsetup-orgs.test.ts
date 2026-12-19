import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import EnrolDialog from '@/features/chatsetup/EnrolDialog.vue'
import SiteDialog from '@/features/chatsetup/SiteDialog.vue'
import AddMemberDialog from '@/features/orgs/AddMemberDialog.vue'
import { field, openDialog, pageText, submit, type } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const inbox = (id: string, name: string, status = 'ACTIVE') => ({ id, name, status }) as never
const INBOXES = [inbox('i-1', 'General'), inbox('i-2', 'Billing', 'DISABLED')]
const site = {
  id: 's-1',
  name: 'Help centre',
  allowedOrigins: ['https://help.example.com', 'http://localhost:3000'],
  allowAnonymous: false,
} as never

async function typeOrigins(value: string) {
  const origins = document.querySelector<HTMLTextAreaElement>('textarea[name="site-origins"]')!
  origins.value = value
  origins.dispatchEvent(new Event('input'))
  await flushPromises()
}

describe('SiteDialog', () => {
  const props = { workspaceId: 'w-1', inboxes: INBOXES }

  it('asks for a name and for valid origins', async () => {
    const create = vi.spyOn(api, 'createSite')
    await openDialog(SiteDialog, props)
    await submit()
    expect(pageText()).toContain('Enter a name of 1 to 100 characters.')
    expect(pageText()).toContain('Enter at least one origin.')
    await type('site-name', 'Docs')
    await typeOrigins('https://Docs.example.com/path')
    await submit()
    expect(pageText()).toContain('is not an origin')
    expect(create).not.toHaveBeenCalled()
  })

  it('asks for an active inbox first when there is none', async () => {
    const create = vi.spyOn(api, 'createSite')
    await openDialog(SiteDialog, { workspaceId: 'w-1', inboxes: [INBOXES[1]] })
    await type('site-name', 'Docs')
    await typeOrigins('https://docs.example.com')
    await submit()
    expect(pageText()).toContain('Create and activate an inbox first.')
    expect(create).not.toHaveBeenCalled()
  })

  it('creates a site in the first active inbox, with the origins listed once each', async () => {
    const create = vi.spyOn(api, 'createSite').mockResolvedValue({} as never)
    const wrapper = await openDialog(SiteDialog, props)
    await type('site-name', ' Docs ')
    await typeOrigins('https://docs.example.com, https://docs.example.com\nhttp://localhost:3000')
    await submit()
    await vi.waitFor(() =>
      expect(create).toHaveBeenCalledWith('w-1', {
        name: 'Docs',
        allowedOrigins: ['https://docs.example.com', 'http://localhost:3000'],
        allowAnonymous: true,
        inboxId: 'i-1',
      }),
    )
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('edits a site: shows what it has, saves a patch, and has no inbox to choose', async () => {
    const update = vi.spyOn(api, 'updateSite').mockResolvedValue({} as never)
    await openDialog(SiteDialog, { ...props, site })
    expect(pageText()).toContain('Edit widget site')
    expect(field('site-name')!.value).toBe('Help centre')
    expect(
      document.querySelector<HTMLTextAreaElement>('textarea[name="site-origins"]')!.value,
    ).toBe('https://help.example.com\nhttp://localhost:3000')
    expect(pageText()).not.toContain('Conversations from this site wait here.')
    await type('site-name', 'Help centre 2')
    await submit()
    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith('w-1', 's-1', {
        name: 'Help centre 2',
        allowedOrigins: ['https://help.example.com', 'http://localhost:3000'],
        allowAnonymous: false,
      }),
    )
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'createSite').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(SiteDialog, props)
    await type('site-name', 'Docs')
    await typeOrigins('https://docs.example.com')
    await submit()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('EnrolDialog', () => {
  const people = [
    { userId: 'u-1', name: 'Alex' },
    { userId: 'u-2', name: 'Sam' },
  ]

  it('enrols the first person with the default capacity', async () => {
    const enrol = vi.spyOn(api, 'enrolAgent').mockResolvedValue({} as never)
    const wrapper = await openDialog(EnrolDialog, { workspaceId: 'w-1', candidates: people })
    expect(pageText()).toContain('Enrol agent')
    await submit()
    await vi.waitFor(() => expect(enrol).toHaveBeenCalledWith('w-1', 'u-1', 3))
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('refuses a capacity that is not a whole number in range', async () => {
    const enrol = vi.spyOn(api, 'enrolAgent')
    await openDialog(EnrolDialog, { workspaceId: 'w-1', candidates: people })
    await type('agent-capacity', '2.5')
    await submit()
    expect(pageText()).toContain('Capacity is a whole number')
    expect(enrol).not.toHaveBeenCalled()
  })

  it('asks to choose a person when there is nobody to enrol', async () => {
    const enrol = vi.spyOn(api, 'enrolAgent')
    await openDialog(EnrolDialog, { workspaceId: 'w-1', candidates: [] })
    await submit()
    expect(pageText()).toContain('Choose a person.')
    expect(enrol).not.toHaveBeenCalled()
  })

  it('changes the capacity of an agent that is already enrolled', async () => {
    const enrol = vi.spyOn(api, 'enrolAgent').mockResolvedValue({} as never)
    await openDialog(EnrolDialog, {
      workspaceId: 'w-1',
      candidates: [],
      agent: { userId: 'u-1', name: 'Alex', maxConcurrent: 5 },
    })
    expect(pageText()).toContain('Change capacity')
    expect(field('agent-capacity')!.value).toBe('5')
    await type('agent-capacity', '7')
    await submit()
    await vi.waitFor(() => expect(enrol).toHaveBeenCalledWith('w-1', 'u-1', 7))
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'enrolAgent').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(EnrolDialog, { workspaceId: 'w-1', candidates: people })
    await submit()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('AddMemberDialog (organizations and workspaces)', () => {
  const base = { unit: 'organizations', id: 'o-1', present: new Set<string>() }
  const person = (userId: string, name: string) =>
    ({ userId, displayName: name, email: `${userId}@x.test`, status: 'ACTIVE' }) as never

  it('shows the people loading, then asks to choose one', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex')],
    } as never)
    const add = vi.spyOn(api, 'addUnitMember')
    await openDialog(AddMemberDialog, base, 't-acme')
    await vi.waitFor(() => expect(pageText()).toContain('Person'))
    await submit()
    expect(pageText()).toContain('Choose a person.')
    expect(add).not.toHaveBeenCalled()
  })

  it('says so when everyone is already in', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockResolvedValue({
      items: [person('u-1', 'Alex')],
    } as never)
    await openDialog(AddMemberDialog, { ...base, present: new Set(['u-1']) }, 't-acme')
    await vi.waitFor(() => expect(pageText()).toContain('No one to add'))
    expect(pageText()).toContain('already in it')
  })

  it('says so when the people could not be loaded', async () => {
    vi.spyOn(api, 'listPeopleToAdd').mockRejectedValue(new ApiError(500, 'down'))
    await openDialog(AddMemberDialog, base, 't-acme')
    await vi.waitFor(() => expect(pageText()).toContain('The people could not be loaded.'))
  })

  it('offers a workspace the members of its organization', async () => {
    const members = vi.spyOn(api, 'listUnitMembers').mockResolvedValue({
      items: [person('u-5', 'Robin')],
    } as never)
    await openDialog(
      AddMemberDialog,
      { unit: 'workspaces', id: 'w-1', organizationId: 'o-1', present: new Set<string>() },
      't-acme',
    )
    await vi.waitFor(() =>
      expect(members).toHaveBeenCalledWith('organizations', 'o-1', { page: 0, size: 100 }),
    )
    expect(pageText()).toContain('already a member of the organization')
  })
})
