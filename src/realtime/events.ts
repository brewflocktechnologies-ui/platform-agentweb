/** What the live-update server sends: identifiers only (see platform-core RealtimeRouting). The data stays in REST. */
export interface RealtimeEvent {
  eventId: string
  type: string
  conversationId?: string
  seq?: number
  messageId?: string
  inboxId?: string
  assignmentId?: string
  /** `receipt.updated`: which cursor of the customer moved. */
  kind?: 'read' | 'delivered'
  /** `typing`: started or stopped. */
  typing?: boolean
}

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length <= 200 ? v : undefined

/** A well-formed event, or null: anything else is dropped, never trusted. */
export function parseEvent(data: unknown): RealtimeEvent | null {
  if (typeof data !== 'object' || data === null) return null
  const d = data as Record<string, unknown>
  const eventId = text(d.eventId)
  const type = text(d.type)
  if (!eventId || !type || !/^[a-z.]+$/.test(type)) return null
  // The extra fields are checked strictly: a value of the wrong kind drops the whole event.
  if (d.kind !== undefined && d.kind !== 'read' && d.kind !== 'delivered') return null
  if (d.typing !== undefined && typeof d.typing !== 'boolean') return null
  const conversationId = text(d.conversationId)
  if (type === 'typing' && (!conversationId || d.typing === undefined)) return null
  if (type === 'receipt.updated' && (!conversationId || d.kind === undefined)) return null
  return {
    eventId,
    type,
    conversationId,
    seq: typeof d.seq === 'number' && Number.isFinite(d.seq) ? d.seq : undefined,
    messageId: text(d.messageId),
    inboxId: text(d.inboxId),
    assignmentId: text(d.assignmentId),
    kind: d.kind,
    typing: d.typing,
  }
}

/** Remembers the last `max` event ids: the server may send one twice and the screens need not refetch twice. */
export class Seen {
  private readonly ids = new Set<string>()
  constructor(private readonly max = 500) {}
  /** True the first time an id is shown. */
  fresh(id: string): boolean {
    if (this.ids.has(id)) return false
    this.ids.add(id)
    if (this.ids.size > this.max) this.ids.delete(this.ids.values().next().value as string)
    return true
  }
}

/** An address that may be dialled: a WebSocket (or the mock's in-page bus), never a page or a script. */
export const isSocketAddress = (endpoint: string, local: string): boolean =>
  endpoint === local || /^wss?:\/\/[^\s/]+(\/[^\s]*)?$/.test(endpoint)
