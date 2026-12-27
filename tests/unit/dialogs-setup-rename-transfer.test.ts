import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatInbox, ChatSite, Tenant } from '@/api'
import InboxDialog from '@/features/chatsetup/InboxDialog.vue'
import SiteKeyDialog from '@/features/chatsetup/SiteKeyDialog.vue'
import { embedSnippet, setupError } from '@/features/chatsetup/chatsetup'
import TransferDialog from '@/features/chatwork/TransferDialog.vue'
import RenameTenantDialog from '@/features/tenants/RenameTenantDialog.vue'
import { button, field, openDialog, pageText, press, submit, type } from './dialog-helper'

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(navigator, 'clipboard')
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const closed = (wrapper: Awaited<ReturnType<typeof openDialog>>) =>
  wrapper.emitted('update:open')?.at(-1)?.[0] === false
const inbox = (id: string, name: string, over: Partial<ChatInbox> = {}): ChatInbox => ({
  id,
  workspaceId: 'w-1',
  code: name.toLowerCase(),
  name,
  status: 'ACTIVE',
  ...over,
})

describe('InboxDialog', () => {
  const props = { workspaceId: 'w-1' }

  it('creates an inbox with the code and the trimmed name, and closes', async () => {
    const create = vi.spyOn(api, 'createInbox').mockResolvedValue(inbox('i-9', 'Billing'))
    const wrapper = await openDialog(InboxDialog, props, 't-acme')
    expect(pageText()).toContain('New inbox')
    await type('inbox-code', 'billing')
    await type('inbox-name', '  Billing  ')
    await submit()
    await vi.waitFor(() =>
      expect(create).toHaveBeenCalledWith('w-1', { code: 'billing', name: 'Billing' }),
    )
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('asks for a valid code and a name before it asks the server', async () => {
    const create = vi.spyOn(api, 'createInbox')
    await openDialog(InboxDialog, props, 't-acme')
    await submit()
    expect(pageText()).toContain('Use 2 to 40 lower-case letters, digits or hyphens.')
    expect(pageText()).toContain('Enter a name of 1 to 100 characters.')
    await type('inbox-code', 'billing')
    expect(pageText()).not.toContain('Use 2 to 40 lower-case letters, digits or hyphens.')
    await type('inbox-name', 'Billing')
    expect(pageText()).not.toContain('Enter a name of 1 to 100 characters.')
    expect(create).not.toHaveBeenCalled() // nothing was sent while the form had problems
  })

  it('puts a taken code beside the code field and stays open', async () => {
    const taken = new ApiError(409, 'taken', 'CHAT_INBOX_CODE_TAKEN')
    vi.spyOn(api, 'createInbox').mockRejectedValue(taken)
    const wrapper = await openDialog(InboxDialog, props, 't-acme')
    await type('inbox-code', 'billing')
    await type('inbox-name', 'Billing')
    await submit()
    await flushPromises()
    expect(pageText()).toContain(setupError(taken))
    expect(closed(wrapper)).toBe(false)
  })

  it('stays open with a message when the server refuses for another reason', async () => {
    vi.spyOn(api, 'createInbox').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(InboxDialog, props, 't-acme')
    await type('inbox-code', 'billing')
    await type('inbox-name', 'Billing')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })

  it('renames an existing inbox, with its code fixed', async () => {
    const update = vi.spyOn(api, 'updateInbox').mockResolvedValue(inbox('i-1', 'Support'))
    const wrapper = await openDialog(
      InboxDialog,
      { ...props, inbox: inbox('i-1', 'General') },
      't-acme',
    )
    expect(pageText()).toContain('Rename inbox')
    expect(pageText()).toContain('The code stays the same.')
    expect(field('inbox-code')).toBeNull()
    expect(field('inbox-name')!.value).toBe('General')
    await type('inbox-name', ' Support ')
    await submit()
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('w-1', 'i-1', { name: 'Support' }))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('does not rename to an empty name', async () => {
    const update = vi.spyOn(api, 'updateInbox')
    await openDialog(InboxDialog, { ...props, inbox: inbox('i-1', 'General') }, 't-acme')
    await type('inbox-name', '   ')
    await submit()
    expect(pageText()).toContain('Enter a name of 1 to 100 characters.')
    expect(update).not.toHaveBeenCalled()
  })
})

describe('SiteKeyDialog', () => {
  const site = { id: 's-1', name: 'Docs', publicKey: 'pk_live_abc123' } as ChatSite

  function clipboard(write: () => Promise<void>) {
    const writeText = vi.fn(write)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    return writeText
  }

  it('shows the key and the snippet that carries it', async () => {
    await openDialog(SiteKeyDialog, { site }, 't-acme')
    expect(pageText()).toContain('Docs: widget key')
    expect(document.querySelector('[data-testid="widget-key"]')!.textContent).toBe('pk_live_abc123')
    expect(document.querySelector('pre')!.textContent).toBe(embedSnippet('pk_live_abc123'))
  })

  it('copies the key, says so, and goes back to "Copy key" after two seconds', async () => {
    const writeText = clipboard(() => Promise.resolve())
    await openDialog(SiteKeyDialog, { site }, 't-acme')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await press('Copy key')
    expect(writeText).toHaveBeenCalledWith('pk_live_abc123')
    expect(pageText()).toContain('Copied')
    expect(button('Copy key')).toBeUndefined()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(button('Copy key')).toBeDefined()
  })

  it('copies the snippet', async () => {
    const writeText = clipboard(() => Promise.resolve())
    await openDialog(SiteKeyDialog, { site }, 't-acme')
    await press('Copy snippet')
    expect(writeText).toHaveBeenCalledWith(embedSnippet('pk_live_abc123'))
  })

  it('tells the person to copy it by hand when the browser refuses', async () => {
    clipboard(() => Promise.reject(new Error('denied')))
    await openDialog(SiteKeyDialog, { site }, 't-acme')
    await press('Copy key')
    expect(button('Copy key')).toBeDefined()
    expect(pageText()).not.toContain('Copied')
  })

  it('closes with Done', async () => {
    const wrapper = await openDialog(SiteKeyDialog, { site }, 't-acme')
    await submit()
    expect(closed(wrapper)).toBe(true)
  })
})

describe('RenameTenantDialog (platform administrator)', () => {
  const props = { tenantId: 't-9', currentName: 'Nine Ltd' }
  const tenant = { id: 't-9', name: 'Nine Group' } as Tenant

  it('starts with the current name and renames to the trimmed new one', async () => {
    const rename = vi.spyOn(api, 'renameTenant').mockResolvedValue(tenant)
    const wrapper = await openDialog(RenameTenantDialog, props, 't-acme')
    expect(field('tenant-name')!.value).toBe('Nine Ltd')
    await type('tenant-name', '  Nine Group ')
    await submit()
    await vi.waitFor(() => expect(rename).toHaveBeenCalledWith('t-9', 'Nine Group'))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
  })

  it('asks for a name when it is left empty, and clears the message once one is typed', async () => {
    const rename = vi.spyOn(api, 'renameTenant')
    await openDialog(RenameTenantDialog, props, 't-acme')
    await type('tenant-name', '  ')
    await submit()
    expect(pageText()).toContain('Enter a name for the tenant.')
    expect(rename).not.toHaveBeenCalled()
    await type('tenant-name', 'Nine')
    expect(pageText()).not.toContain('Enter a name for the tenant.')
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'renameTenant').mockRejectedValue(new ApiError(404, 'gone'))
    const wrapper = await openDialog(RenameTenantDialog, props, 't-acme')
    await type('tenant-name', 'Other')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
  })
})

describe('TransferDialog (agent)', () => {
  const inboxes = [
    inbox('i-1', 'General'),
    inbox('i-2', 'Billing'),
    inbox('i-3', 'Sales'),
    inbox('i-4', 'Old', { status: 'INACTIVE' }),
  ]
  const props = {
    workspaceId: 'w-1',
    conversationId: 'c-1',
    inboxId: 'i-1',
    inboxes,
    name: 'Casey',
  }

  it('moves the chat to the first other active inbox, and says it did', async () => {
    const transfer = vi.spyOn(api, 'transferConversation').mockResolvedValue({} as never)
    const wrapper = await openDialog(TransferDialog, props, 't-acme')
    expect(pageText()).toContain('the chat with Casey back in the queue of another inbox')
    await submit()
    await vi.waitFor(() => expect(transfer).toHaveBeenCalledWith('w-1', 'c-1', 'i-2'))
    await vi.waitFor(() => expect(closed(wrapper)).toBe(true))
    expect(wrapper.emitted('transferred')).toHaveLength(1)
  })

  it('moves it to the inbox that was chosen', async () => {
    const transfer = vi.spyOn(api, 'transferConversation').mockResolvedValue({} as never)
    const wrapper = await openDialog(TransferDialog, props, 't-acme')
    wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', 'i-3')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(transfer).toHaveBeenCalledWith('w-1', 'c-1', 'i-3'))
  })

  it('says there is no other active inbox, and moves nothing', async () => {
    const transfer = vi.spyOn(api, 'transferConversation')
    await openDialog(TransferDialog, { ...props, inboxes: [inboxes[0], inboxes[3]] }, 't-acme')
    expect(pageText()).toContain('There is no other active inbox in this workspace.')
    await submit()
    expect(transfer).not.toHaveBeenCalled()
  })

  it('stays open, and does not announce a move, when the server refuses', async () => {
    vi.spyOn(api, 'transferConversation').mockRejectedValue(new ApiError(409, 'closed'))
    const wrapper = await openDialog(TransferDialog, props, 't-acme')
    await submit()
    await flushPromises()
    expect(closed(wrapper)).toBe(false)
    expect(wrapper.emitted('transferred')).toBeUndefined()
  })
})
