import { describe, expect, it } from 'vitest'
import type {
  ChatAssignment,
  ChatConversation,
  ChatMessage,
  ChatQueueEntry,
} from '@/api/areas/chatTypes'
import {
  buildRows,
  canSend,
  filterCounts,
  lastSeq,
  listRows,
  mergeMessages,
  presenceOf,
  secondsLeft,
  splitOffers,
  statusOf,
  transferTargets,
} from '@/features/inbox/inbox'

const conv = (id: string, over: Partial<ChatConversation> = {}): ChatConversation => ({
  id,
  workspaceId: 'w',
  inboxId: 'i1',
  lifecycle: 'OPEN',
  handlingState: 'HUMAN_ACTIVE',
  subject: `Subject ${id}`,
  lastMessageSeq: 3,
  lastMessageAt: 1000,
  createdAt: 500,
  closedAt: null,
  closeReason: null,
  myLastReadSeq: 1,
  peerLastReadSeq: 0,
  peerLastDeliveredSeq: 0,
  version: 1,
  customer: { contactId: 'c', displayName: `Customer ${id}` },
  assignedAgentUserId: 'me',
  ...over,
})
const entry = (conversationId: string, queuedAt: number): ChatQueueEntry => ({
  id: `e-${conversationId}`,
  conversationId,
  inboxId: 'i1',
  status: 'WAITING',
  queuedAt,
  attemptCount: 0,
  subject: null,
  customerDisplayName: 'Tess',
})
const msg = (seq: number, id = `c${seq}`): ChatMessage => ({
  id: `m${seq}`,
  conversationId: 'x',
  seq,
  senderType: 'CUSTOMER',
  participantId: 'p',
  clientMessageId: id,
  body: `m${seq}`,
  createdAt: seq,
})
const offer = (expires: number | null): ChatAssignment => ({
  id: 'a',
  workspaceId: 'w',
  inboxId: 'i',
  conversationId: 'x',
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

describe('inbox rows', () => {
  const rows = buildRows(
    [conv('a'), conv('b', { lastMessageAt: 2000 }), conv('c', { lifecycle: 'CLOSED' })],
    [entry('w1', 100), entry('a', 50)],
  )

  it('lists yours, closed and waiting once each, with unread counts', () => {
    expect(rows.map((r) => [r.id, r.kind, r.unread])).toEqual([
      ['a', 'mine', 2],
      ['b', 'mine', 2],
      ['c', 'closed', 0],
      ['w1', 'waiting', 0],
    ])
    expect(rows.find((r) => r.id === 'w1')).toMatchObject({ name: 'Tess', subject: 'No subject' })
  })

  it('counts, filters, searches and sorts', () => {
    expect(filterCounts(rows)).toEqual({ open: 3, mine: 2, waiting: 1, closed: 1 })
    const ids = (o: Partial<Parameters<typeof listRows>[1]>) =>
      listRows(rows, { filter: 'open', sort: 'newest', search: '', ...o }).map((r) => r.id)
    expect(ids({})).toEqual(['b', 'a', 'w1'].sort((x, y) => (x === 'w1' ? 1 : y === 'w1' ? -1 : 0)))
    expect(ids({ sort: 'oldest' })[0]).toBe('w1')
    expect(ids({ filter: 'waiting' })).toEqual(['w1'])
    expect(ids({ filter: 'closed' })).toEqual(['c'])
    expect(ids({ search: ' customer b ' })).toEqual(['b'])
  })
})

describe('messages', () => {
  it('merges ascending without duplicates by seq or client message id', () => {
    const merged = mergeMessages(
      [msg(1), msg(2)],
      [msg(2), msg(3), { ...msg(4), clientMessageId: 'c3' }],
    )
    expect(merged.map((m) => m.seq)).toEqual([1, 2, 3])
    expect(lastSeq(merged)).toBe(3)
    expect(lastSeq([])).toBe(0)
  })

  it('accepts a body of 1 to 8192 bytes that is not blank', () => {
    expect(canSend('  ')).toBe(false)
    expect(canSend('hi')).toBe(true)
    expect(canSend('é'.repeat(4096))).toBe(true)
    expect(canSend('é'.repeat(4097))).toBe(false)
  })
})

describe('offers and other helpers', () => {
  it('counts down and sets expired offers apart', () => {
    expect(secondsLeft(offer(10_500), 10_000)).toBe(1)
    expect(secondsLeft(offer(null), 0)).toBe(0)
    const { live, expired } = splitOffers([offer(5000), offer(20_000)], 10_000)
    expect([live.length, expired.length]).toEqual([1, 1])
  })

  it('offers only other active inboxes for a transfer', () => {
    const box = (id: string, status: 'ACTIVE' | 'INACTIVE') => ({
      id,
      workspaceId: 'w',
      code: id,
      name: id,
      status,
    })
    expect(
      transferTargets([box('a', 'ACTIVE'), box('b', 'ACTIVE'), box('c', 'INACTIVE')], 'a').map(
        (i) => i.id,
      ),
    ).toEqual(['b'])
  })

  it('maps the status to the kit menu and back (break shows as away)', () => {
    expect(presenceOf('BREAK')).toBe('away')
    expect(statusOf(presenceOf('AVAILABLE'))).toBe('AVAILABLE')
  })
})
