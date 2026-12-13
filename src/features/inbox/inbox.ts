/** What the inbox shows, worked out from the data. No Vue here, so it is easy to test. */
import type { Conversation, ConversationState, Inbox } from '@/api'
import type { InboxFilter, InboxSort } from '@/stores/ui'

export interface FilterRow {
  id: InboxFilter
  label: string
  /** Drawn bold. */
  strong?: boolean
}

export const FILTER_GROUPS: Array<{ label?: string; rows: FilterRow[] }> = [
  {
    rows: [
      { id: 'open', label: 'All open', strong: true },
      { id: 'mine', label: 'Your inbox' },
      { id: 'waiting', label: 'Waiting for human', strong: true },
      { id: 'mentions', label: 'Mentions' },
    ],
  },
  {
    label: 'AI AGENTS',
    rows: [
      { id: 'ai', label: 'AI handling now', strong: true },
      { id: 'resolved-ai', label: 'Resolved by AI' },
    ],
  },
  { label: 'CHANNELS', rows: [{ id: 'web', label: 'Web chat', strong: true }] },
]

export const filterLabel = (id: InboxFilter): string =>
  FILTER_GROUPS.flatMap((group) => group.rows).find((row) => row.id === id)?.label ?? ''

const MATCHES: Record<InboxFilter, (c: Conversation, userId: string) => boolean> = {
  open: () => true,
  mine: (c, userId) => c.assigneeId === userId,
  waiting: (c) => c.state === 'waiting',
  mentions: (c) => c.mentioned,
  ai: (c) => c.aiHandling,
  // The demo data only counts these; it does not hold them.
  'resolved-ai': () => false,
  web: (c) => c.channel === 'web',
}

export function filterCounts(inbox: Inbox, userId: string): Record<InboxFilter, number> {
  const count = (id: InboxFilter) =>
    inbox.conversations.filter((c) => MATCHES[id](c, userId)).length
  return {
    open: count('open'),
    mine: count('mine'),
    waiting: count('waiting'),
    mentions: count('mentions'),
    ai: count('ai'),
    'resolved-ai': inbox.resolvedByAi,
    web: count('web'),
  }
}

export function listConversations(
  conversations: Conversation[],
  options: { userId: string; filter: InboxFilter; sort: InboxSort; search: string },
): Conversation[] {
  const needle = options.search.trim().toLowerCase()
  const direction = options.sort === 'newest' ? -1 : 1
  return conversations
    .filter((c) => MATCHES[options.filter](c, options.userId))
    .filter((c) => c.customer.toLowerCase().includes(needle))
    .sort((a, b) => (a.lastAt - b.lastAt) * direction)
}

export const STATE_LABEL: Record<ConversationState, string> = {
  ai: 'AI answering',
  waiting: 'Waiting',
  assigned: 'Assigned',
  resolved: 'Resolved',
}
