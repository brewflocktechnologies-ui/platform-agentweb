/** What the supervisor screens show, worked out from the data. No Vue here, so it is easy to test. */
import type { ChatAgent, ChatAgentStatus, ChatConversation, ChatInbox } from '@/api'

export type NameBook = Record<string, { name: string; email: string | null }>

export const STATUS_LABEL: Record<ChatAgentStatus, string> = {
  AVAILABLE: 'Available',
  BUSY: 'Busy',
  AWAY: 'Away',
  BREAK: 'On a break',
  OFFLINE: 'Offline',
}

/** A person's name from the member lists; without one, a short form of the id that is still recognisable. */
export const personName = (userId: string, names: NameBook | undefined) =>
  names?.[userId]?.name ?? `Agent ${userId.slice(0, 6)}`

export const inboxName = (inboxId: string, inboxes: ChatInbox[] | undefined) =>
  inboxes?.find((i) => i.id === inboxId)?.name ?? 'Unknown inbox'

/** "Queued", "Offered", "With Olive", "Closed": where a conversation stands. */
export function stateLabel(c: ChatConversation, names: NameBook | undefined): string {
  if (c.lifecycle === 'CLOSED') return 'Closed'
  if (c.handlingState === 'HUMAN_ACTIVE' && c.assignedAgentUserId)
    return `With ${personName(c.assignedAgentUserId, names)}`
  if (c.handlingState === 'OFFERED') return 'Offered'
  if (c.handlingState === 'QUEUED') return 'Queued'
  return 'Unassigned'
}

export const CLOSE_REASON: Record<string, string> = {
  CUSTOMER_CLOSED: 'Closed by the customer',
  AGENT_CLOSED: 'Closed by the agent',
  SUPERVISOR_CLOSED: 'Closed by a supervisor',
}

/** Slots in use (answering plus offers held) against the most the agent takes. */
export const agentLoad = (a: ChatAgent) => ({
  used: a.activeCount + a.reservedCount,
  max: a.maxConcurrent,
})
export const loadText = (a: ChatAgent) => `${agentLoad(a).used} / ${agentLoad(a).max} chats`

/** Only an open conversation can be closed or moved. */
export const canAct = (c: ChatConversation) => c.lifecycle === 'OPEN'

/** The other ACTIVE inboxes a conversation can be moved to. */
export const transferTargets = (c: ChatConversation, inboxes: ChatInbox[] | undefined) =>
  (inboxes ?? []).filter((i) => i.status === 'ACTIVE' && i.id !== c.inboxId)
