import type { HttpCore } from '../httpCore'
import type { ChatAgent, ChatInbox, ChatSite } from './chatTypes'

export interface NewInboxInput {
  code: string
  name: string
}
export interface InboxPatch {
  name?: string
  status?: 'ACTIVE' | 'INACTIVE'
}
export interface NewSiteInput {
  inboxId: string
  name: string
  allowedOrigins: string[]
  allowAnonymous: boolean
}
export interface SitePatch {
  name?: string
  allowedOrigins?: string[]
  allowAnonymous?: boolean
  enabled?: boolean
}

/** The rules the server enforces, so the screen, the mock and the HTTP client word them the same. */
export const INBOX_CODE = /^[a-z0-9-]{2,40}$/
export const MAX_ORIGINS = 20
export const MAX_CAPACITY = 50
const ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[a-z0-9.-]+(:\d{1,5})?$/

/** Why a code is refused, or null when it is fine. */
export const codeProblem = (code: string) =>
  INBOX_CODE.test(code) ? null : 'Use 2 to 40 lower-case letters, digits or hyphens.'
/** Why a name is refused, or null when it is fine. */
export const nameProblem = (name: string) => {
  const length = name.trim().length
  return length >= 1 && length <= 100 ? null : 'Enter a name of 1 to 100 characters.'
}
/** Why a list of origins is refused, or null when it is fine. Each is exactly `scheme://host[:port]`, lower case. */
export function originsProblem(origins: string[]): string | null {
  if (origins.length < 1) return 'Enter at least one origin.'
  if (origins.length > MAX_ORIGINS) return `Enter at most ${MAX_ORIGINS} origins.`
  const bad = origins.find((o) => !ORIGIN.test(o))
  return bad
    ? `“${bad}” is not an origin. Use scheme://host or scheme://host:port in lower case, with no path.`
    : null
}
/** Origins typed one per line or separated by commas or spaces; blanks dropped, repeats removed, order kept. */
export const parseOrigins = (text: string): string[] => [
  ...new Set(text.split(/[\s,]+/).filter(Boolean)),
]
export const capacityProblem = (n: number) =>
  Number.isInteger(n) && n >= 0 && n <= MAX_CAPACITY
    ? null
    : `Capacity is a whole number from 0 to ${MAX_CAPACITY}.`

/** The chatSetup part of the `Api`: inboxes, widget sites and agents of a workspace (needs chat.configure). */
export interface ChatSetupApi {
  listInboxes(workspaceId: string): Promise<ChatInbox[]>
  /** Repeating the same code and name changes nothing; another name for a used code is CHAT_INBOX_CODE_TAKEN (409). */
  createInbox(workspaceId: string, input: NewInboxInput): Promise<ChatInbox>
  updateInbox(workspaceId: string, inboxId: string, patch: InboxPatch): Promise<ChatInbox>
  listSites(workspaceId: string): Promise<ChatSite[]>
  /** The server makes the widget key. CHAT_INBOX_NOT_AVAILABLE (422) when the inbox is missing or inactive. */
  createSite(workspaceId: string, input: NewSiteInput): Promise<ChatSite>
  updateSite(workspaceId: string, siteId: string, patch: SitePatch): Promise<ChatSite>
  listChatAgents(workspaceId: string): Promise<ChatAgent[]>
  /** Enrols a workspace member, or changes their capacity. CHAT_AGENT_INVALID (422) for anyone else. */
  enrolAgent(workspaceId: string, userId: string, maxConcurrent: number): Promise<ChatAgent>
  /** Puts the agent into the inbox, or takes them out. */
  setAgentInbox(
    workspaceId: string,
    inboxId: string,
    userId: string,
    enabled: boolean,
  ): Promise<ChatAgent>
}

export function createChatSetupHttp({ call }: HttpCore): ChatSetupApi {
  const base = (ws: string) => `/v1/chat/workspaces/${encodeURIComponent(ws)}`
  const part = encodeURIComponent
  return {
    async listInboxes(ws) {
      return (await call<{ items: ChatInbox[] }>('GET', `${base(ws)}/inboxes`, { tenant: true }))
        .items
    },
    createInbox: (ws, body) =>
      call<ChatInbox>('POST', `${base(ws)}/inboxes`, { tenant: true, body }),
    updateInbox: (ws, id, body) =>
      call<ChatInbox>('PATCH', `${base(ws)}/inboxes/${part(id)}`, { tenant: true, body }),
    async listSites(ws) {
      return (
        await call<{ items: ChatSite[] }>('GET', `${base(ws)}/widget-sites`, { tenant: true })
      ).items
    },
    createSite: (ws, body) =>
      call<ChatSite>('POST', `${base(ws)}/widget-sites`, { tenant: true, body }),
    updateSite: (ws, id, body) =>
      call<ChatSite>('PATCH', `${base(ws)}/widget-sites/${part(id)}`, { tenant: true, body }),
    async listChatAgents(ws) {
      return (await call<{ items: ChatAgent[] }>('GET', `${base(ws)}/agents`, { tenant: true }))
        .items
    },
    enrolAgent: (ws, userId, maxConcurrent) =>
      call<ChatAgent>('PUT', `${base(ws)}/agents/${part(userId)}`, {
        tenant: true,
        body: { maxConcurrent },
      }),
    setAgentInbox: (ws, inboxId, userId, enabled) =>
      call<ChatAgent>('PUT', `${base(ws)}/inboxes/${part(inboxId)}/agents/${part(userId)}`, {
        tenant: true,
        body: { enabled },
      }),
  }
}
