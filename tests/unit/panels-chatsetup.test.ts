import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import AgentsPanel from '@/features/chatsetup/AgentsPanel.vue'
import InboxesPanel from '@/features/chatsetup/InboxesPanel.vue'
import SitesPanel from '@/features/chatsetup/SitesPanel.vue'
import { button, mountPanel, pageText, press, submit } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const WS = { workspaceId: 'w-1' }
const inbox = (id: string, name: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') =>
  ({ id, workspaceId: 'w-1', code: name.toLowerCase(), name, status }) as never
const site = (over: Record<string, unknown> = {}) =>
  ({
    id: 's-1',
    workspaceId: 'w-1',
    inboxId: 'i-1',
    name: 'Help centre',
    publicKey: 'pk_test_1',
    allowedOrigins: ['https://help.example.com'],
    allowAnonymous: true,
    enabled: true,
    ...over,
  }) as never
const agent = (over: Record<string, unknown> = {}) =>
  ({
    userId: 'u-1',
    status: 'AVAILABLE',
    maxConcurrent: 3,
    activeCount: 1,
    reservedCount: 0,
    connected: true,
    inboxIds: ['i-1'],
    ...over,
  }) as never
const person = (userId: string, displayName: string) =>
  ({ userId, displayName, email: `${userId}@x.test`, status: 'ACTIVE' }) as never

describe('InboxesPanel', () => {
  it('shows the loading state, then the inboxes with what can be done to each', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([
      inbox('i-1', 'General'),
      inbox('i-2', 'Billing', 'INACTIVE'),
    ])
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('General'))
    expect(wrapper.text()).toContain('Billing')
    expect(wrapper.text()).toContain('Inactive')
    expect(wrapper.find('[aria-label="Deactivate General"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Activate Billing"]').exists()).toBe(true)
  })

  it('says there are no inboxes yet', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No inboxes yet'))
  })

  it('offers to try again when the inboxes cannot be loaded', async () => {
    const list = vi
      .spyOn(api, 'listInboxes')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue([inbox('i-1', 'General')])
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('The inboxes could not be loaded.'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('General'))
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('activates an inactive inbox at once', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-2', 'Billing', 'INACTIVE')])
    const update = vi.spyOn(api, 'updateInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Activate Billing"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Activate Billing"]').trigger('click')
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 'i-2', { status: 'ACTIVE' }))
  })

  it('asks before it deactivates an inbox', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Deactivate General"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Deactivate General"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('stops receiving new conversations at once')
    expect(update).not.toHaveBeenCalled()
    await submit()
    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith('w-1', 'i-1', { status: 'INACTIVE' }),
    )
  })

  it('opens the new inbox dialog', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    const wrapper = await mountPanel(InboxesPanel, WS)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'New inbox')!
      .trigger('click')
    await flushPromises()
    expect(document.querySelector('form')).not.toBeNull()
  })
})

describe('SitesPanel', () => {
  const lists = (sites: unknown[]) => {
    vi.spyOn(api, 'listSites').mockResolvedValue(sites as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
  }

  it('lists the sites with their inbox, origins and status', async () => {
    lists([site(), site({ id: 's-2', name: 'Docs', enabled: false, allowAnonymous: false })])
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Help centre'))
    const text = wrapper.text()
    expect(text).toContain('General')
    expect(text).toContain('https://help.example.com')
    expect(text).toContain('Enabled')
    expect(text).toContain('Disabled')
    expect(text).toContain('Not allowed')
  })

  it('says there are no sites yet, and reports a load failure', async () => {
    lists([])
    const empty = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() => expect(empty.text()).toContain('No widget sites yet'))
    vi.restoreAllMocks()
    vi.spyOn(api, 'listSites').mockRejectedValue(new ApiError(500, 'down'))
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    const broken = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() => expect(broken.text()).toContain('The widget sites could not be loaded.'))
  })

  it('enables a disabled site at once', async () => {
    lists([site({ enabled: false })])
    const update = vi.spyOn(api, 'updateSite').mockResolvedValue({} as never)
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Enable Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Enable Help centre"]').trigger('click')
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 's-1', { enabled: true }))
  })

  it('asks before it disables a site', async () => {
    lists([site()])
    const update = vi.spyOn(api, 'updateSite').mockResolvedValue({} as never)
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Disable Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Disable Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('stops accepting visitors at once')
    expect(update).not.toHaveBeenCalled()
    await submit()
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 's-1', { enabled: false }))
  })

  it('opens the key, the edit and the new site dialogs', async () => {
    lists([site()])
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Widget key of Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Widget key of Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('pk_test_1')
    await wrapper.find('[aria-label="Edit Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Edit widget site')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'New site')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('New widget site')
  })
})

describe('AgentsPanel', () => {
  const lists = (
    agents: unknown[],
    people: unknown[] = [person('u-1', 'Alex'), person('u-2', 'Sam')],
  ) => {
    vi.spyOn(api, 'listChatAgents').mockResolvedValue(agents as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([
      inbox('i-1', 'General'),
      inbox('i-2', 'Billing'),
    ])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: people } as never)
  }

  it('lists the agents with their capacity, status, connection and inbox switches', async () => {
    lists([agent(), agent({ userId: 'u-2', status: 'BREAK', connected: false, inboxIds: [] })])
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    const text = wrapper.text()
    expect(text).toContain('Sam')
    expect(text).toContain('(1 active)')
    expect(text).toContain('Available')
    expect(text).toContain('On a break')
    expect(text).toContain('Connected')
    expect(text).toContain('Not connected')
    expect(wrapper.findAll('[role="switch"]')).toHaveLength(4)
  })

  it('says there are no agents yet', async () => {
    lists([])
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No agents yet'))
  })

  it('offers to try again when the agents cannot be loaded', async () => {
    vi.spyOn(api, 'listChatAgents').mockRejectedValue(new ApiError(500, 'down'))
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: [] } as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('The agents could not be loaded.'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await flushPromises()
  })

  it('adds an agent to an inbox from its switch', async () => {
    lists([agent()])
    const set = vi.spyOn(api, 'setAgentInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    const billing = wrapper.find('[aria-label="Billing for Alex"]')
    await billing.trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('w-1', 'i-2', 'u-1', true))
  })

  it('opens the enrol dialog with the members who are not agents yet', async () => {
    lists([agent()])
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Enrol agent')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Sam')
    expect(button('Cancel')).toBeDefined()
  })

  it('opens the capacity dialog for an agent', async () => {
    lists([agent()])
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Change capacity of Alex"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Change capacity of Alex"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Change capacity')
    await press('Cancel')
  })
})
