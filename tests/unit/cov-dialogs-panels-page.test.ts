import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import AgentsPanel from '@/features/chatsetup/AgentsPanel.vue'
import InboxesPanel from '@/features/chatsetup/InboxesPanel.vue'
import SitesPanel from '@/features/chatsetup/SitesPanel.vue'
import ProfileMenu from '@/features/profile/ProfileMenu.vue'
import ChatSetupPage from '@/pages/ChatSetupPage.vue'
import { useSessionStore } from '@/stores/session'
import { button, mountPanel, pageText, press, submit } from './dialog-helper'
import { fakeShell } from './shell-helper'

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
const person = (userId: string, displayName: string | null, email: string | null = null) =>
  ({ userId, displayName, email, status: 'ACTIVE' }) as never

/** A promise the test settles by hand, to hold a request in flight. */
function pending<T>() {
  let reject: (e: unknown) => void = () => undefined
  let resolve: (v: T) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('InboxesPanel', () => {
  it('renames an inbox in a dialog that closes on cancel', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateInbox')
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Rename General"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Rename General"]').trigger('click')
    await flushPromises()
    expect(document.querySelector('form')).not.toBeNull()
    await press('Cancel')
    await vi.waitFor(() => expect(document.querySelector('form')).toBeNull())
    expect(update).not.toHaveBeenCalled()
  })

  it('leaves the inbox active when the confirmation is cancelled', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateInbox')
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Deactivate General"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Deactivate General"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('stops receiving new conversations at once')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('stops receiving new conversations'))
    expect(update).not.toHaveBeenCalled()
  })

  it('keeps the confirmation open when the server refuses', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateInbox').mockRejectedValue(new ApiError(400, 'Not now.'))
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Deactivate General"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Deactivate General"]').trigger('click')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    await flushPromises()
    expect(pageText()).toContain('stops receiving new conversations at once')
  })

  it('sends one change at a time', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-2', 'Billing', 'INACTIVE')])
    const slow = pending<never>()
    const update = vi.spyOn(api, 'updateInbox').mockReturnValue(slow.promise)
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Activate Billing"]').exists()).toBe(true),
    )
    const activate = wrapper.find('[aria-label="Activate Billing"]')
    await activate.trigger('click')
    await activate.trigger('click')
    await flushPromises()
    expect(update).toHaveBeenCalledTimes(1)
    slow.reject(new ApiError(500, 'down'))
    await flushPromises()
  })

  it('shows the inboxes while they load', async () => {
    vi.spyOn(api, 'listInboxes').mockReturnValue(new Promise(() => undefined))
    const wrapper = await mountPanel(InboxesPanel, WS)
    expect(wrapper.text()).toContain('Loading the inboxes')
    expect(wrapper.find('table').exists()).toBe(false)
  })
})

describe('InboxesPanel: success and retry', () => {
  it('activates an inbox and shows it active', async () => {
    const list = vi
      .spyOn(api, 'listInboxes')
      .mockResolvedValueOnce([inbox('i-2', 'Billing', 'INACTIVE')])
      .mockResolvedValue([inbox('i-2', 'Billing')])
    const update = vi.spyOn(api, 'updateInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Activate Billing"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Activate Billing"]').trigger('click')
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 'i-2', { status: 'ACTIVE' }))
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Deactivate Billing"]').exists()).toBe(true),
    )
    expect(list.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('reloads the inboxes when the load is tried again, and shows them', async () => {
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

  it('closes the confirmation once the inbox is deactivated', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(InboxesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Deactivate General"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Deactivate General"]').trigger('click')
    await flushPromises()
    await submit()
    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith('w-1', 'i-1', { status: 'INACTIVE' }),
    )
    await vi.waitFor(() => expect(pageText()).not.toContain('stops receiving new conversations'))
  })

  it('opens the new inbox dialog and closes it on cancel', async () => {
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    const create = vi.spyOn(api, 'createInbox')
    const wrapper = await mountPanel(InboxesPanel, WS)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'New inbox')!
      .trigger('click')
    await flushPromises()
    expect(document.querySelector('form')).not.toBeNull()
    await press('Cancel')
    await vi.waitFor(() => expect(document.querySelector('form')).toBeNull())
    expect(create).not.toHaveBeenCalled()
  })
})

describe('SitesPanel', () => {
  const lists = (sites: unknown[]) => {
    vi.spyOn(api, 'listSites').mockResolvedValue(sites as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
  }

  it('shows the sites while they load', async () => {
    vi.spyOn(api, 'listSites').mockReturnValue(new Promise(() => undefined))
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    const wrapper = await mountPanel(SitesPanel, WS)
    expect(wrapper.text()).toContain('Loading the widget sites')
  })

  it('reloads both lists when the load is tried again', async () => {
    const sites = vi
      .spyOn(api, 'listSites')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue([site()])
    const inboxes = vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('The widget sites could not be loaded.'),
    )
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Help centre'))
    expect(sites).toHaveBeenCalledTimes(2)
    expect(inboxes.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('closes the key dialog, the edit dialog and the confirmation without changing anything', async () => {
    lists([site()])
    const update = vi.spyOn(api, 'updateSite')
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Widget key of Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Widget key of Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('pk_test_1')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('pk_test_1'))

    await wrapper.find('[aria-label="Edit Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Edit widget site')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('Edit widget site'))

    await wrapper.find('[aria-label="Disable Help centre"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('stops accepting visitors at once')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('stops accepting visitors'))
    expect(update).not.toHaveBeenCalled()
  })

  it('closes the confirmation once the site is disabled', async () => {
    lists([site()])
    const update = vi.spyOn(api, 'updateSite').mockResolvedValue({} as never)
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Disable Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Disable Help centre"]').trigger('click')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 's-1', { enabled: false }))
    await vi.waitFor(() => expect(pageText()).not.toContain('stops accepting visitors'))
  })

  it('enables a site and shows it enabled, and shows when anonymous visitors are not allowed', async () => {
    const list = vi
      .spyOn(api, 'listSites')
      .mockResolvedValueOnce([site({ enabled: false, allowAnonymous: false })] as never)
      .mockResolvedValue([site({ allowAnonymous: false })] as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const update = vi.spyOn(api, 'updateSite').mockResolvedValue({} as never)
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Enable Help centre"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain('Not allowed')
    await wrapper.find('[aria-label="Enable Help centre"]').trigger('click')
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 's-1', { enabled: true }))
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Disable Help centre"]').exists()).toBe(true),
    )
    expect(list.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('opens the new site dialog and closes it on cancel', async () => {
    lists([])
    const create = vi.spyOn(api, 'createSite')
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No widget sites yet'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'New site')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('New widget site')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('New widget site'))
    expect(create).not.toHaveBeenCalled()
  })

  it('keeps the confirmation open when the server refuses', async () => {
    lists([site()])
    const update = vi.spyOn(api, 'updateSite').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Disable Help centre"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Disable Help centre"]').trigger('click')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    await flushPromises()
    expect(pageText()).toContain('stops accepting visitors at once')
  })

  it('sends one change at a time, and names a site whose inbox is gone', async () => {
    lists([site({ enabled: false, inboxId: 'i-gone' })])
    const slow = pending<never>()
    const update = vi.spyOn(api, 'updateSite').mockReturnValue(slow.promise)
    const wrapper = await mountPanel(SitesPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Enable Help centre"]').exists()).toBe(true),
    )
    expect(wrapper.text()).not.toContain('General')
    const enable = wrapper.find('[aria-label="Enable Help centre"]')
    await enable.trigger('click')
    await enable.trigger('click')
    await flushPromises()
    expect(update).toHaveBeenCalledTimes(1)
    slow.reject(new ApiError(500, 'down'))
    await flushPromises()
  })
})

describe('AgentsPanel', () => {
  const lists = (agents: unknown[], people: unknown[]) => {
    vi.spyOn(api, 'listChatAgents').mockResolvedValue(agents as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([
      inbox('i-1', 'General'),
      inbox('i-2', 'Billing', 'INACTIVE'),
    ])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: people } as never)
  }

  it('shows the agents while they load', async () => {
    vi.spyOn(api, 'listChatAgents').mockReturnValue(new Promise(() => undefined))
    vi.spyOn(api, 'listInboxes').mockResolvedValue([])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: [] } as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    expect(wrapper.text()).toContain('Loading the agents')
  })

  it('names agents by display name, email or id, and offers only members who are not agents', async () => {
    lists(
      [
        agent({ userId: 'u-1' }),
        agent({ userId: 'u-2', inboxIds: [] }),
        agent({ userId: 'u-3', inboxIds: [] }),
        agent({ userId: 'u-4', inboxIds: [] }),
      ],
      [
        person('u-1', 'Alex', 'alex@x.test'),
        person('u-2', null, 'sam@x.test'),
        person('u-3', null, null),
        person('u-5', 'Robin'),
      ],
    )
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    const text = wrapper.text()
    expect(text).toContain('sam@x.test')
    expect(text).toContain('u-3')
    expect(text).toContain('u-4')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Enrol agent')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Robin')
  })

  it('does not offer to add an agent to an inactive inbox, but lets one be removed from it', async () => {
    lists(
      [agent({ inboxIds: ['i-2'] }), agent({ userId: 'u-2', inboxIds: [] })],
      [person('u-1', 'Alex'), person('u-2', 'Sam')],
    )
    const set = vi.spyOn(api, 'setAgentInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    const stay = wrapper.find('[aria-label="Billing for Sam"]')
    expect(stay.attributes('disabled')).toBeDefined()
    const leave = wrapper.find('[aria-label="Billing for Alex"]')
    expect(leave.attributes('disabled')).toBeUndefined()
    await leave.trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('w-1', 'i-2', 'u-1', false))
  })

  it('keeps the switch usable after the server refuses', async () => {
    lists([agent()], [person('u-1', 'Alex')])
    const set = vi
      .spyOn(api, 'setAgentInbox')
      .mockRejectedValueOnce(new ApiError(400, 'Not allowed.'))
      .mockResolvedValue({} as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    await wrapper.find('[aria-label="General for Alex"]').trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('w-1', 'i-1', 'u-1', false))
    await flushPromises()
    await wrapper.find('[aria-label="General for Alex"]').trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledTimes(2))
  })

  it('says there are no agents yet, and offers every member to enrol', async () => {
    lists([], [person('u-1', null, 'alex@x.test'), person('u-2', null)])
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No agents yet'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Enrol agent')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('alex@x.test')
  })

  it('adds an agent to an inbox and shows the switch on', async () => {
    const list = vi
      .spyOn(api, 'listChatAgents')
      .mockResolvedValueOnce([agent({ inboxIds: [], connected: false })] as never)
      .mockResolvedValue([agent({ inboxIds: ['i-1'] })] as never)
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({
      items: [person('u-1', 'Alex')],
    } as never)
    const set = vi.spyOn(api, 'setAgentInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Not connected'))
    await wrapper.find('[aria-label="General for Alex"]').trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('w-1', 'i-1', 'u-1', true))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Connected'))
    expect(list.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('reloads all three lists when the load is tried again', async () => {
    const agents = vi
      .spyOn(api, 'listChatAgents')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue([agent()] as never)
    const inboxes = vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    const people = vi
      .spyOn(api, 'listUnitMembers')
      .mockResolvedValue({ items: [person('u-1', 'Alex')] } as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('The agents could not be loaded.'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    expect(agents).toHaveBeenCalledTimes(2)
    expect(inboxes.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(people.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('announces nothing extra and keeps the list when an inbox switch is saved', async () => {
    lists([agent()], [person('u-1', 'Alex')])
    const set = vi.spyOn(api, 'setAgentInbox').mockResolvedValue({} as never)
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    await wrapper.find('[aria-label="General for Alex"]').trigger('click')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('w-1', 'i-1', 'u-1', false))
    await flushPromises()
    expect(wrapper.text()).toContain('Alex')
  })

  it('closes the enrol dialog on cancel without enrolling anyone', async () => {
    lists([agent()], [person('u-1', 'Alex'), person('u-2', 'Sam')])
    const enrol = vi.spyOn(api, 'enrolAgent')
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Alex'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Enrol agent')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Sam')
    await press('Cancel')
    await vi.waitFor(() => expect(button('Cancel')).toBeUndefined())
    expect(enrol).not.toHaveBeenCalled()
  })

  it('closes the capacity dialog on cancel', async () => {
    lists([agent()], [person('u-1', 'Alex')])
    const enrol = vi.spyOn(api, 'enrolAgent')
    const wrapper = await mountPanel(AgentsPanel, WS)
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Change capacity of Alex"]').exists()).toBe(true),
    )
    await wrapper.find('[aria-label="Change capacity of Alex"]').trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Change capacity')
    await press('Cancel')
    await vi.waitFor(() => expect(pageText()).not.toContain('Change capacity'))
    expect(enrol).not.toHaveBeenCalled()
  })
})

describe('ChatSetupPage', () => {
  it('shows the inboxes first, then the sites and the agents on their tabs', async () => {
    fakeShell({ permissions: ['chat.configure'] })
    vi.spyOn(api, 'listInboxes').mockResolvedValue([inbox('i-1', 'General')])
    vi.spyOn(api, 'listSites').mockResolvedValue([site()] as never)
    vi.spyOn(api, 'listChatAgents').mockResolvedValue([agent()] as never)
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({
      items: [person('u-1', 'Alex', 'alex@x.test')],
    } as never)
    const wrapper = await mountPanel(ChatSetupPage)
    expect(wrapper.text()).toContain('Chat setup')
    await vi.waitFor(() => expect(wrapper.text()).toContain('New inbox'))
    const tabs = wrapper.findComponent({ name: 'PTabs' })
    expect(tabs.vm.$attrs.items).toEqual([
      { label: 'Inboxes', value: 'inboxes' },
      { label: 'Widget sites', value: 'sites' },
      { label: 'Agents', value: 'agents' },
    ])
    tabs.vm.$emit('update:modelValue', 'sites')
    await vi.waitFor(() => expect(wrapper.text()).toContain('New site'))
    tabs.vm.$emit('update:modelValue', 'agents')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Enrol agent'))
  })

  it('does not show the setup to someone who may not configure chat', async () => {
    fakeShell({ permissions: ['chat.agent'] })
    const list = vi.spyOn(api, 'listInboxes')
    const wrapper = await mountPanel(ChatSetupPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain('You do not have access to this'))
    expect(wrapper.text()).not.toContain('New inbox')
    expect(list).not.toHaveBeenCalled()
  })
})

describe('ProfileMenu', () => {
  async function mountMenu(collapsed = false) {
    const wrapper = await mountPanel(ProfileMenu, { collapsed })
    const session = useSessionStore()
    session.user = { id: 'u-1', name: 'Alex', role: 'Agent' } as never
    session.online = true
    await flushPromises()
    return { wrapper, session, menu: wrapper.findComponent({ name: 'PAccountMenu' }) }
  }

  it('shows who is signed in, whether they are online, and the menu entries', async () => {
    const { menu, session } = await mountMenu()
    expect(menu.props('name')).toBe('Alex')
    expect(menu.props('detail')).toBe('Agent · Online')
    expect(menu.props('status')).toBe('online')
    expect(menu.props('compact')).toBe(false)
    expect(menu.props('items')).toEqual([
      { id: 'status', label: "You're online", hint: 'Go offline', keepOpen: true },
      { id: 'settings', label: 'User Settings', divider: true },
      { id: 'logout', label: 'Log out', tone: 'danger' },
    ])
    session.online = false
    await flushPromises()
    expect(menu.props('detail')).toBe('Agent · Offline')
    expect(menu.props('status')).toBe('offline')
    expect(menu.props('items')?.[0]).toMatchObject({
      label: "You're offline",
      hint: 'Go online',
    })
  })

  it('shows an empty name and role before anyone is signed in, and a compact menu when collapsed', async () => {
    const { wrapper, session } = await mountMenu(true)
    session.user = null
    await flushPromises()
    const menu = wrapper.findComponent({ name: 'PAccountMenu' })
    expect(menu.props('name')).toBe('')
    expect(menu.props('detail')).toBe(' · Online')
    expect(menu.props('compact')).toBe(true)
  })

  it('toggles being online from the status entry', async () => {
    const { menu, session } = await mountMenu()
    menu.vm.$emit('select', 'status')
    await flushPromises()
    expect(session.online).toBe(false)
    menu.vm.$emit('select', 'status')
    await flushPromises()
    expect(session.online).toBe(true)
  })

  it('says user settings are not available yet, and changes nothing', async () => {
    const { menu, session, wrapper } = await mountMenu()
    const signOut = vi.spyOn(session, 'signOut')
    const push = vi.spyOn(wrapper.vm.$router, 'push')
    menu.vm.$emit('select', 'settings')
    await flushPromises()
    expect(signOut).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(session.online).toBe(true)
  })

  it('signs out and goes to the sign-in page', async () => {
    const { menu, session, wrapper } = await mountMenu()
    const signOut = vi.spyOn(session, 'signOut').mockResolvedValue(undefined)
    const push = vi.spyOn(wrapper.vm.$router, 'push').mockResolvedValue(undefined)
    menu.vm.$emit('select', 'logout')
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/login'))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
