import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import type { ChatAssignment, ChatConversation } from '@/api/areas/chatTypes'
import {
  CUSTOMER_DELIVERED_MS,
  CUSTOMER_READ_MS,
  CUSTOMER_REPLY_MS,
  CUSTOMER_TYPING_MS,
  createChatWorkMock,
} from '@/api/areas/chatWork.mock'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'
import { chatState } from '@/api/mock/chatWorld'
import { listenLocal } from '@/api/mock/localBus'
import { createWorld } from '@/api/mock/world'
import { highestCustomerSeq, receiptStatus } from '@/features/inbox/inbox'
import { parseEvent } from '@/realtime/events'
import {
  TYPING_TTL_MS,
  clearAllTyping,
  clearTyping,
  setTyping,
  useCustomerTyping,
} from '@/realtime/typing'
import { useSoundStore } from '@/stores/sound'
import {
  CHIME_GAP_MS,
  alertCount,
  badgeText,
  createChimeDecider,
  inboxLabel,
  titleWithCount,
  unreadConversations,
} from '@/utils/chatAlerts'
import {
  DELIVERED_GAP_MS,
  TYPING_EVERY_MS,
  TYPING_IDLE_MS,
  createDeliveredTracker,
  createTypingSender,
} from '@/utils/receipts'

const NOW = 1_000_000
const conv = (id: string, over: Partial<ChatConversation> = {}): ChatConversation => ({
  id,
  workspaceId: 'w',
  inboxId: 'i',
  lifecycle: 'OPEN',
  handlingState: 'HUMAN_ACTIVE',
  subject: null,
  lastMessageSeq: 3,
  lastMessageAt: 1,
  createdAt: 1,
  closedAt: null,
  closeReason: null,
  myLastReadSeq: 3,
  peerLastReadSeq: 0,
  peerLastDeliveredSeq: 0,
  version: 1,
  customer: null,
  assignedAgentUserId: 'me',
  ...over,
})
const offer = (id: string, expires: number | null = NOW + 30_000): ChatAssignment => ({
  id,
  workspaceId: 'w',
  inboxId: 'i',
  conversationId: `c-${id}`,
  queueEntryId: 'q',
  agentUserId: 'me',
  status: 'OFFERED',
  source: 'AUTO',
  offeredAt: 0,
  offerExpiresAt: expires,
  acceptedAt: null,
  releasedAt: null,
  subject: null,
  customerDisplayName: null,
})

describe('the alert count', () => {
  it('is open offers plus my open conversations with something after my read cursor', () => {
    const list = [
      conv('a', { myLastReadSeq: 1 }), // unread
      conv('b'), // read
      conv('c', { myLastReadSeq: 0, lifecycle: 'CLOSED' }), // closed never alerts
      conv('d', { myLastReadSeq: 0, assignedAgentUserId: 'other' }), // not mine
    ]
    expect(unreadConversations(list, 'me').map((c) => c.id)).toEqual(['a'])
    expect(alertCount([offer('o1'), offer('o2', NOW - 1)], list, 'me', NOW)).toBe(2)
    expect(alertCount([offer('o1', null)], [], 'me', NOW)).toBe(1)
    expect(alertCount([], [], 'me', NOW)).toBe(0)
  })

  it('words the badge: hidden at 0, 9+ above 9, a name with the count', () => {
    expect([0, 1, 9, 10, 42].map(badgeText)).toEqual(['', '1', '9', '9+', '9+'])
    expect(inboxLabel(0)).toBe('Inbox')
    expect(inboxLabel(3)).toBe('Inbox, 3 new')
    expect(inboxLabel(12)).toBe('Inbox, more than 9 new')
  })

  it('prefixes the tab title and replaces an earlier prefix', () => {
    expect(titleWithCount('Inbox · Brewflock', 2)).toBe('(2) Inbox · Brewflock')
    expect(titleWithCount('(2) Inbox · Brewflock', 3)).toBe('(3) Inbox · Brewflock')
    expect(titleWithCount('(3) Inbox · Brewflock', 0)).toBe('Inbox · Brewflock')
    expect(titleWithCount('Inbox', 12)).toBe('(9+) Inbox')
  })
})

describe('when the chime sounds', () => {
  const ctx = (now: number, over: { open?: string; visible?: boolean } = {}) => ({
    now,
    openConversationId: over.open,
    visible: over.visible ?? true,
  })
  const snap = (offers: string[], convs: ChatConversation[]) => ({
    offers: offers.map((id) => ({ id })),
    conversations: convs,
  })

  it('stays quiet on first load, then sounds for a new offer once', () => {
    const decide = createChimeDecider(() => 'me')
    expect(decide(snap(['o1'], [conv('a')]), ctx(0))).toBe(false)
    expect(decide(snap(['o1'], [conv('a')]), ctx(5_000))).toBe(false)
    expect(decide(snap(['o1', 'o2'], [conv('a')]), ctx(10_000))).toBe(true)
    expect(decide(snap(['o1', 'o2'], [conv('a')]), ctx(20_000))).toBe(false)
  })

  it('sounds for a new unread customer message, once per message', () => {
    const decide = createChimeDecider(() => 'me')
    decide(snap([], [conv('a')]), ctx(0))
    const newer = conv('a', { lastMessageSeq: 4 })
    expect(decide(snap([], [newer]), ctx(5_000))).toBe(true)
    expect(decide(snap([], [newer]), ctx(10_000))).toBe(false)
    expect(decide(snap([], [conv('a', { lastMessageSeq: 5 })]), ctx(15_000))).toBe(true)
  })

  it('is silent for my own reply, a closed or foreign conversation, and one just seen for the first time', () => {
    const decide = createChimeDecider(() => 'me')
    decide(snap([], [conv('a'), conv('b', { assignedAgentUserId: 'x' })]), ctx(0))
    expect(decide(snap([], [conv('a', { lastMessageSeq: 4, myLastReadSeq: 4 })]), ctx(5_000))).toBe(
      false,
    )
    expect(
      decide(
        snap([], [conv('b', { lastMessageSeq: 9, myLastReadSeq: 0, assignedAgentUserId: 'x' })]),
        ctx(9_000),
      ),
    ).toBe(false)
    expect(
      decide(
        snap([], [conv('a', { lifecycle: 'CLOSED', lastMessageSeq: 9, myLastReadSeq: 0 })]),
        ctx(10_000),
      ),
    ).toBe(false)
    expect(
      decide(snap([], [conv('new', { lastMessageSeq: 2, myLastReadSeq: 0 })]), ctx(20_000)),
    ).toBe(false)
  })

  it('is silent for the conversation open and showing, but not when the tab is hidden', () => {
    const decide = createChimeDecider(() => 'me')
    decide(snap([], [conv('a'), conv('b')]), ctx(0, { open: 'a' }))
    expect(
      decide(
        snap([], [conv('a', { lastMessageSeq: 4, myLastReadSeq: 3 })]),
        ctx(5_000, { open: 'a' }),
      ),
    ).toBe(false)
    expect(
      decide(
        snap([], [conv('b', { lastMessageSeq: 4, myLastReadSeq: 3 })]),
        ctx(10_000, { open: 'a' }),
      ),
    ).toBe(true)
    expect(
      decide(
        snap([], [conv('a', { lastMessageSeq: 5, myLastReadSeq: 3 })]),
        ctx(20_000, { open: 'a', visible: false }),
      ),
    ).toBe(true)
  })

  it('sounds at most once per 1.5 s, and the message that was throttled does not sound later', () => {
    const decide = createChimeDecider(() => 'me')
    decide(snap([], [conv('a'), conv('b')]), ctx(0))
    expect(
      decide(snap([], [conv('a', { lastMessageSeq: 4, myLastReadSeq: 3 })]), ctx(10_000)),
    ).toBe(true)
    expect(
      decide(
        snap(
          [],
          [
            conv('a', { lastMessageSeq: 4, myLastReadSeq: 3 }),
            conv('b', { lastMessageSeq: 4, myLastReadSeq: 3 }),
          ],
        ),
        ctx(10_000 + CHIME_GAP_MS - 1),
      ),
    ).toBe(false)
    expect(
      decide(
        snap(
          [],
          [
            conv('a', { lastMessageSeq: 4, myLastReadSeq: 3 }),
            conv('b', { lastMessageSeq: 4, myLastReadSeq: 3 }),
          ],
        ),
        ctx(10_000 + CHIME_GAP_MS),
      ),
    ).toBe(false)
  })
})

describe('the sound setting', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  it('is on by default and kept under bf-chat-sound', async () => {
    const sound = useSoundStore()
    expect(sound.on).toBe(true)
    sound.toggle()
    await Promise.resolve()
    expect(JSON.parse(localStorage.getItem('bf-chat-sound')!)).toEqual({ on: false })
    setActivePinia(createPinia())
    expect(useSoundStore().on).toBe(false)
  })
})

describe('ticks', () => {
  it('map the customer cursors to sent, delivered, seen', () => {
    const peer = { peerLastDeliveredSeq: 4, peerLastReadSeq: 2 }
    expect(receiptStatus(1, peer)).toBe('read')
    expect(receiptStatus(2, peer)).toBe('read')
    expect(receiptStatus(3, peer)).toBe('delivered')
    expect(receiptStatus(4, peer)).toBe('delivered')
    expect(receiptStatus(5, peer)).toBe('sent')
    // a read message counts as delivered even when the delivered cursor lags
    expect(receiptStatus(2, { peerLastDeliveredSeq: 0, peerLastReadSeq: 2 })).toBe('read')
  })
  it('finds the highest customer message', () => {
    const m = (seq: number, senderType: 'CUSTOMER' | 'AGENT') => ({ seq, senderType }) as never
    expect(highestCustomerSeq([m(1, 'CUSTOMER'), m(2, 'AGENT'), m(3, 'AGENT')])).toBe(1)
    expect(highestCustomerSeq([])).toBe(0)
  })
})

describe('events', () => {
  it('accepts receipt and typing events and checks their extra fields', () => {
    expect(
      parseEvent({
        eventId: 'e',
        type: 'receipt.updated',
        conversationId: 'c',
        seq: 3,
        kind: 'read',
      }),
    ).toMatchObject({ kind: 'read', seq: 3 })
    expect(
      parseEvent({ eventId: 'e', type: 'typing', conversationId: 'c', typing: true }),
    ).toMatchObject({ typing: true })
    for (const bad of [
      { eventId: 'e', type: 'receipt.updated', conversationId: 'c', seq: 3, kind: 'seen' },
      { eventId: 'e', type: 'receipt.updated', conversationId: 'c', seq: 3 },
      { eventId: 'e', type: 'typing', conversationId: 'c', typing: 'yes' },
      { eventId: 'e', type: 'typing', conversationId: 'c' },
      { eventId: 'e', type: 'typing', typing: true },
    ])
      expect(parseEvent(bad)).toBeNull()
  })
})

describe('the typing store', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    clearAllTyping()
    vi.useRealTimers()
  })

  it('shows typing for 6 s, restarts on a fresh true, ends on false or clear', () => {
    const typing = useCustomerTyping('c1')
    expect(typing.value).toBe(false)
    setTyping('c1', true)
    expect(typing.value).toBe(true)
    vi.advanceTimersByTime(TYPING_TTL_MS - 1)
    setTyping('c1', true)
    vi.advanceTimersByTime(TYPING_TTL_MS - 1)
    expect(typing.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(typing.value).toBe(false)
    setTyping('c1', true)
    setTyping('c1', false)
    expect(typing.value).toBe(false)
    setTyping('c1', true)
    clearTyping('c1')
    expect(typing.value).toBe(false)
  })
})

describe('the delivered tracker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends a value once, never lower, and a newer one after the gap', () => {
    const send = vi.fn()
    const t = createDeliveredTracker(send)
    t.offer('c', 3)
    t.offer('c', 3)
    t.offer('c', 2)
    expect(send.mock.calls).toEqual([['c', 3]])
    t.offer('c', 5)
    t.offer('c', 6)
    expect(send).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(DELIVERED_GAP_MS)
    expect(send.mock.calls).toEqual([
      ['c', 3],
      ['c', 6],
    ])
    vi.advanceTimersByTime(DELIVERED_GAP_MS * 3)
    expect(send).toHaveBeenCalledTimes(2)
    t.offer('other', 1)
    expect(send).toHaveBeenLastCalledWith('other', 1)
    t.stop()
  })
})

describe('the agent typing sender', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends true at most every 2 s, false after 4 s idle or when stopped', () => {
    const send = vi.fn()
    const s = createTypingSender(send)
    s.input()
    s.input()
    expect(send.mock.calls).toEqual([[true]])
    vi.advanceTimersByTime(TYPING_EVERY_MS)
    s.input()
    expect(send.mock.calls).toEqual([[true], [true]])
    vi.advanceTimersByTime(TYPING_IDLE_MS)
    expect(send.mock.calls).toEqual([[true], [true], [false]])
    s.input()
    s.stop()
    s.stop()
    expect(send.mock.calls.slice(3)).toEqual([[true], [false]])
  })
})

describe('the mock', () => {
  const WS = 'w-1'
  function setup() {
    setActiveTenant('t-acme')
    let n = 0
    const env = {
      startedAt: NOW,
      now: Date.now,
      reply: async <T>(v: T) => v,
      nextId: (p: string) => `${p}-${++n}`,
    }
    const world = createWorld(env)
    const api = createChatWorkMock(env, world)
    return { api, state: chatState(env, world, WS) }
  }
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    setActiveTenant(null)
    vi.useRealTimers()
  })

  it('starts with peer cursors at 0', async () => {
    const { api } = setup()
    const list = await api.listMyConversations(WS)
    expect(list.every((c) => c.peerLastReadSeq === 0 && c.peerLastDeliveredSeq === 0)).toBe(true)
  })

  it('keeps the delivered cursor monotonic, refuses one past the last message, and records the call', async () => {
    const { api, state } = setup()
    const active = (await api.listMyConversations(WS)).find((c) => c.subject === 'Cannot sign in')!
    expect(await api.setDeliveredCursor(WS, active.id, 2)).toEqual({
      conversationId: active.id,
      lastDeliveredSeq: 2,
    })
    expect((await api.setDeliveredCursor(WS, active.id, 1)).lastDeliveredSeq).toBe(2)
    await expect(api.setDeliveredCursor(WS, active.id, 9)).rejects.toMatchObject({
      code: 'CHAT_CURSOR_OUT_OF_RANGE',
      status: 422,
    })
    expect(state.calls.delivered.map((c) => c.seq)).toEqual([2, 1])
    expect(state.delivered.get(active.id)).toBe(2)
  })

  it('accepts typing only from the assigned agent and records it', async () => {
    const { api, state } = setup()
    const list = await api.listMyConversations(WS)
    const active = list.find((c) => c.subject === 'Cannot sign in')!
    await api.sendTyping(WS, active.id, true)
    expect(state.calls.typing).toEqual([{ conversationId: active.id, typing: true }])
    const queued = state.conversations.find((c) => c.subject === 'How do I export my data?')!
    await expect(api.sendTyping(WS, queued.id, true)).rejects.toBeInstanceOf(ApiError)
  })

  it('has the demo customer receive, read, type, then answer after the agent replies', async () => {
    const { api } = setup()
    const events: Array<Record<string, unknown>> = []
    const stop = listenLocal((d) => events.push(d as Record<string, unknown>))
    const active = (await api.listMyConversations(WS)).find((c) => c.subject === 'Cannot sign in')!
    const sent = await api.sendChatMessage(WS, active.id, { clientMessageId: 'x', body: 'Hello' })
    const peer = async () => await api.getConversation(WS, active.id)
    await vi.advanceTimersByTimeAsync(CUSTOMER_DELIVERED_MS)
    expect(await peer()).toMatchObject({ peerLastDeliveredSeq: sent.seq, peerLastReadSeq: 0 })
    await vi.advanceTimersByTimeAsync(CUSTOMER_READ_MS - CUSTOMER_DELIVERED_MS)
    expect(await peer()).toMatchObject({
      peerLastDeliveredSeq: sent.seq,
      peerLastReadSeq: sent.seq,
    })
    await vi.advanceTimersByTimeAsync(CUSTOMER_TYPING_MS - CUSTOMER_READ_MS)
    expect(events.at(-1)).toMatchObject({ type: 'typing', typing: true, conversationId: active.id })
    await vi.advanceTimersByTimeAsync(CUSTOMER_REPLY_MS - CUSTOMER_TYPING_MS)
    stop()
    expect(
      events.map(
        (e) =>
          `${e.type}${e.kind ? `:${e.kind}` : ''}${e.typing !== undefined ? `:${e.typing}` : ''}`,
      ),
    ).toEqual([
      'receipt.updated:delivered',
      'receipt.updated:read',
      'typing:true',
      'typing:false',
      'message.created',
    ])
    expect(events.every((e) => parseEvent(e) !== null)).toBe(true)
  })
})

describe('the HTTP calls', () => {
  beforeEach(() => setActiveTenant('t-acme'))
  afterEach(() => setActiveTenant(null))

  function client(response: () => Response) {
    const fetcher = vi.fn<typeof fetch>(async () => response())
    const api = createHttpApi({ bffBase: '/bff', onUnauthorized: () => undefined, fetcher })
    const last = () => {
      const [url, init] = fetcher.mock.calls.at(-1)!
      return {
        url,
        method: init?.method,
        headers: init?.headers as Record<string, string>,
        body: init?.body && JSON.parse(String(init.body)),
      }
    }
    return { api, last }
  }

  it('puts the delivered cursor', async () => {
    const { api, last } = client(() => Response.json({ conversationId: 'c1', lastDeliveredSeq: 7 }))
    expect(await api.setDeliveredCursor!('w-1', 'c1', 7)).toEqual({
      conversationId: 'c1',
      lastDeliveredSeq: 7,
    })
    expect(last()).toMatchObject({
      url: '/bff/api/v1/chat/workspaces/w-1/conversations/c1/delivered-cursor',
      method: 'PUT',
      body: { lastDeliveredSeq: 7 },
    })
    expect(last().headers['X-Tenant-ID']).toBe('t-acme')
  })

  it('posts typing and accepts the empty 204 answer', async () => {
    const { api, last } = client(() => new Response(null, { status: 204 }))
    await expect(api.sendTyping!('w-1', 'c1', true)).resolves.toBeUndefined()
    expect(last()).toMatchObject({
      url: '/bff/api/v1/chat/workspaces/w-1/conversations/c1/typing',
      method: 'POST',
      body: { typing: true },
    })
    expect(last().headers['X-Tenant-ID']).toBe('t-acme')
  })

  it('still reports a refusal of typing', async () => {
    const { api } = client(() => Response.json({ code: 'CHAT_NOT_ASSIGNED' }, { status: 403 }))
    await expect(api.sendTyping!('w-1', 'c1', true)).rejects.toBeInstanceOf(ApiError)
  })

  it('reads the customer cursors as 0 when the server sends none', async () => {
    const raw = {
      id: 'c1',
      workspaceId: 'w-1',
      inboxId: 'i',
      lifecycle: 'OPEN',
      handlingState: 'HUMAN_ACTIVE',
      lastMessageSeq: 1,
      lastMessageAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      closedAt: null,
      myLastReadSeq: 0,
      version: 1,
    }
    const { api } = client(() =>
      Response.json({
        items: [raw, { ...raw, id: 'c2', peerLastReadSeq: 4, peerLastDeliveredSeq: 5 }],
      }),
    )
    const [a, b] = await api.listMyConversations!()
    expect(a).toMatchObject({ peerLastReadSeq: 0, peerLastDeliveredSeq: 0 })
    expect(b).toMatchObject({ peerLastReadSeq: 4, peerLastDeliveredSeq: 5 })
  })
})
