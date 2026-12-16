/** What the inbox shows, worked out from the data. No Vue here, so it is easy to test. */
import type {
  ChatAssignment,
  ChatConversation,
  ChatInbox,
  ChatMessage,
  ChatQueueEntry,
} from '@/api/areas/chatTypes'
import type { InboxSort } from '@/stores/ui'

/** open: yours and waiting; mine: yours, open; waiting: in an inbox queue; closed: yours, closed. */
export type WorkFilter = 'open' | 'mine' | 'waiting' | 'closed'

export const FILTER_GROUPS: Array<{
  label?: string
  rows: Array<{ id: WorkFilter; label: string; strong?: boolean }>
}> = [
  {
    rows: [
      { id: 'open', label: 'All open', strong: true },
      { id: 'mine', label: 'Your conversations' },
      { id: 'waiting', label: 'Waiting for an agent', strong: true },
      { id: 'closed', label: 'Closed' },
    ],
  },
]

export const filterLabel = (id: WorkFilter): string =>
  FILTER_GROUPS.flatMap((group) => group.rows).find((row) => row.id === id)?.label ?? ''

/** One line of the list: one of your conversations, or a waiting one you could claim. */
export interface InboxRow {
  /** The conversation id: it is what the address carries. */
  id: string
  kind: 'mine' | 'closed' | 'waiting'
  name: string
  subject: string
  at: number
  /** Messages you have not read. */
  unread: number
  entry?: ChatQueueEntry
  conversation?: ChatConversation
}

export function buildRows(conversations: ChatConversation[], queue: ChatQueueEntry[]): InboxRow[] {
  const rows: InboxRow[] = conversations.map((c) => ({
    id: c.id,
    kind: c.lifecycle === 'CLOSED' ? 'closed' : 'mine',
    name: c.customer?.displayName ?? 'Customer',
    subject: c.subject ?? 'No subject',
    at: c.lastMessageAt ?? c.createdAt,
    unread: c.lifecycle === 'CLOSED' ? 0 : Math.max(0, c.lastMessageSeq - c.myLastReadSeq),
    conversation: c,
  }))
  const known = new Set(rows.map((r) => r.id))
  for (const e of queue) {
    if (known.has(e.conversationId)) continue
    rows.push({
      id: e.conversationId,
      kind: 'waiting',
      name: e.customerDisplayName ?? 'Customer',
      subject: e.subject ?? 'No subject',
      at: e.queuedAt,
      unread: 0,
      entry: e,
    })
  }
  return rows
}

const MATCHES: Record<WorkFilter, (r: InboxRow) => boolean> = {
  open: (r) => r.kind !== 'closed',
  mine: (r) => r.kind === 'mine',
  waiting: (r) => r.kind === 'waiting',
  closed: (r) => r.kind === 'closed',
}

export function filterCounts(rows: InboxRow[]): Record<WorkFilter, number> {
  const count = (id: WorkFilter) => rows.filter(MATCHES[id]).length
  return {
    open: count('open'),
    mine: count('mine'),
    waiting: count('waiting'),
    closed: count('closed'),
  }
}

export function listRows(
  rows: InboxRow[],
  options: { filter: WorkFilter; sort: InboxSort; search: string },
): InboxRow[] {
  const needle = options.search.trim().toLowerCase()
  const direction = options.sort === 'newest' ? -1 : 1
  return rows
    .filter(MATCHES[options.filter])
    .filter(
      (r) => r.name.toLowerCase().includes(needle) || r.subject.toLowerCase().includes(needle),
    )
    .sort((a, b) => (a.at - b.at) * direction)
}

export const ROW_STATUS: Record<InboxRow['kind'], string> = {
  mine: 'Yours',
  waiting: 'Waiting',
  closed: 'Closed',
}

/** Messages with the new ones added: ascending by seq, one per seq and one per client message id. */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const bySeq = new Map<number, ChatMessage>()
  for (const m of [...current, ...incoming]) if (!bySeq.has(m.seq)) bySeq.set(m.seq, m)
  const seen = new Set<string>()
  return [...bySeq.values()]
    .sort((a, b) => a.seq - b.seq)
    .filter((m) => !seen.has(m.clientMessageId) && !!seen.add(m.clientMessageId))
}

export const lastSeq = (messages: ChatMessage[]): number => messages.at(-1)?.seq ?? 0

/** Seconds an offer has left (0 when it is over or has no end). */
export function secondsLeft(offer: ChatAssignment, now: number): number {
  return offer.offerExpiresAt === null
    ? 0
    : Math.max(0, Math.ceil((offer.offerExpiresAt - now) / 1000))
}

/** Offers still open at `now`, and the ones that ran out (so the screen can say so). */
export function splitOffers(offers: ChatAssignment[], now: number) {
  return {
    live: offers.filter((o) => secondsLeft(o, now) > 0),
    expired: offers.filter((o) => secondsLeft(o, now) === 0),
  }
}

/** The inboxes a conversation can be transferred to: active ones other than where it is. */
export const transferTargets = (inboxes: ChatInbox[], current: string): ChatInbox[] =>
  inboxes.filter((i) => i.status === 'ACTIVE' && i.id !== current)

/** The body is sendable: not blank and at most 8192 UTF-8 bytes. */
export const canSend = (text: string): boolean =>
  text.trim().length > 0 && new TextEncoder().encode(text).length <= 8192

/** The kit's status menu has no "break": show it as away. */
export type PresenceShown = 'online' | 'busy' | 'away' | 'offline'
const TO_PRESENCE = {
  AVAILABLE: 'online',
  BUSY: 'busy',
  AWAY: 'away',
  BREAK: 'away',
  OFFLINE: 'offline',
} as const
export const presenceOf = (status: keyof typeof TO_PRESENCE): PresenceShown => TO_PRESENCE[status]
export const statusOf = (presence: PresenceShown) =>
  (({ online: 'AVAILABLE', busy: 'BUSY', away: 'AWAY', offline: 'OFFLINE' }) as const)[presence]

/** The ticks of a message the agent sent, from the customer's cursors: sent, delivered (2 ticks) or seen (read). */
export type ReceiptStatus = 'sent' | 'delivered' | 'read'
export function receiptStatus(
  seq: number,
  peer: Pick<ChatConversation, 'peerLastReadSeq' | 'peerLastDeliveredSeq'>,
): ReceiptStatus {
  if (seq <= peer.peerLastReadSeq) return 'read'
  // A read message was delivered, whatever the delivered cursor says.
  if (seq <= peer.peerLastDeliveredSeq) return 'delivered'
  return 'sent'
}

/** The highest seq of a customer message in the list: what the dashboard has received from the customer. */
export const highestCustomerSeq = (messages: ChatMessage[]): number =>
  messages.reduce((top, m) => (m.senderType === 'CUSTOMER' && m.seq > top ? m.seq : top), 0)
