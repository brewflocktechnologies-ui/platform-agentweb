/** The chat types shared by the setup and the work areas. Times are epoch milliseconds; ids are strings. */

export type ChatAgentStatus = 'AVAILABLE' | 'BUSY' | 'AWAY' | 'BREAK' | 'OFFLINE'
export type ChatLifecycle = 'OPEN' | 'CLOSED'
export type ChatHandlingState = 'UNASSIGNED' | 'QUEUED' | 'OFFERED' | 'HUMAN_ACTIVE'
export type ChatCloseReason = 'CUSTOMER_CLOSED' | 'AGENT_CLOSED' | 'SUPERVISOR_CLOSED'
export type ChatAssignmentStatus =
  'OFFERED' | 'ACTIVE' | 'DECLINED' | 'EXPIRED' | 'RELEASED' | 'REVOKED'

export interface ChatInbox {
  id: string
  workspaceId: string
  code: string
  name: string
  status: 'ACTIVE' | 'INACTIVE'
}

export interface ChatSite {
  id: string
  workspaceId: string
  inboxId: string
  name: string
  /** The widget key the customer's page uses. */
  publicKey: string
  allowedOrigins: string[]
  allowAnonymous: boolean
  enabled: boolean
}

export interface ChatAgent {
  userId: string
  status: ChatAgentStatus
  maxConcurrent: number
  activeCount: number
  reservedCount: number
  /** An agent's browser is sending heartbeats. */
  connected: boolean
  inboxIds: string[]
}

export interface ChatConversation {
  id: string
  workspaceId: string
  inboxId: string
  lifecycle: ChatLifecycle
  handlingState: ChatHandlingState
  subject: string | null
  lastMessageSeq: number
  lastMessageAt: number | null
  createdAt: number
  closedAt: number | null
  closeReason: ChatCloseReason | null
  /** The last message the signed-in agent has read. */
  myLastReadSeq: number
  /** The customer's cursors (the other side): the highest message they have read / received. 0 when none. */
  peerLastReadSeq: number
  peerLastDeliveredSeq: number
  version: number
  customer: { contactId: string; displayName: string } | null
  assignedAgentUserId: string | null
}

export interface ChatMessage {
  id: string
  conversationId: string
  seq: number
  senderType: 'CUSTOMER' | 'AGENT'
  participantId: string
  clientMessageId: string
  body: string
  createdAt: number
}

export interface ChatMessagePage {
  items: ChatMessage[]
  lastMessageSeq: number
  hasMore: boolean
}

export interface ChatQueueEntry {
  id: string
  conversationId: string
  inboxId: string
  status: string
  queuedAt: number
  attemptCount: number
  subject: string | null
  customerDisplayName: string | null
}

export interface ChatAssignment {
  id: string
  workspaceId: string
  inboxId: string
  conversationId: string
  queueEntryId: string
  agentUserId: string
  status: ChatAssignmentStatus
  source: 'AUTO' | 'MANUAL_PICK'
  offeredAt: number
  /** An offer not answered by then expires. */
  offerExpiresAt: number | null
  acceptedAt: number | null
  releasedAt: number | null
  subject: string | null
  customerDisplayName: string | null
}

/** What the caller may do in a workspace (`GET /workspaces/{id}/context`). */
export interface WorkspaceContext {
  workspaceId: string
  organizationId: string
  userId: string
  permissions: string[]
}

/** A short-lived pass to the live-update server. The channels are in the token: the client asks for none. */
export interface ChatRealtimeToken {
  token: string
  expiresAt: number
  channels: string[]
  /** The WebSocket address (ws:// or wss://). */
  endpoint: string
}
