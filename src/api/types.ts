export interface User {
  id: string
  name: string
  email: string
  role: string
}

export interface Agent {
  id: string
  name: string
  description: string
  status: 'active'
  footnote: string
}

export interface NewAgent {
  name: string
  description: string
}

export interface Kpi {
  id: string
  label: string
  value: string
  note: string
}

export interface Person {
  id: string
  name: string
  email: string
  presence: 'online' | 'away'
  role: 'Admin' | 'Lead' | 'Agent'
  teams: string[]
  liveLoad: number
  capacity: number
  resolved: number
}

export type ConversationState = 'ai' | 'waiting' | 'assigned' | 'resolved'

export interface Conversation {
  id: string
  customer: string
  preview: string
  /** When the last message arrived, in epoch milliseconds. */
  lastAt: number
  state: ConversationState
  channel: 'web'
  /** The AI is still answering. */
  aiHandling: boolean
  assigneeId: string | null
  mentioned: boolean
}

export interface Inbox {
  conversations: Conversation[]
  resolvedByAi: number
}

export interface Message {
  id: string
  author: 'customer' | 'ai' | 'agent'
  text: string
  at: number
}

export interface Notification {
  id: string
  title: string
  source: string
  at: number
  unread: boolean
}

/** Everything the screens ask a server for. The mock implements it from JSON files. */
export interface Api {
  getCurrentUser(): Promise<User>
  listAgents(): Promise<Agent[]>
  createAgent(input: NewAgent): Promise<Agent>
  listKpis(): Promise<Kpi[]>
  listPeople(): Promise<Person[]>
  getInbox(): Promise<Inbox>
  listMessages(conversationId: string): Promise<Message[]>
  sendMessage(conversationId: string, text: string): Promise<Message>
  takeOver(conversationId: string, userId: string): Promise<Conversation>
  listNotifications(): Promise<Notification[]>
  markAllNotificationsRead(): Promise<void>
  clearNotifications(): Promise<void>
}
