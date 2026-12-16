import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'
import { createMockApi } from '@/api/mock'
import {
  loadText,
  personName,
  stateLabel,
  transferTargets,
} from '@/features/chatsupervise/supervise'

const WS = 'w-1'
const make = () => createMockApi({ delay: 0, now: () => Date.UTC(2026, 0, 1, 12) })
const code = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (e) {
    return e instanceof ApiError ? `${e.status} ${e.code}` : 'other'
  }
  return 'ok'
}

afterEach(() => setActiveTenant(null))

describe('supervising in the mock', () => {
  it('refuses a tenant member and lets an admin see everything newest first', async () => {
    const api = make()
    setActiveTenant('t-hooli')
    expect(await code(api.listWorkspaceConversations(WS))).toBe('403 CHAT_FORBIDDEN')
    expect(await code(api.listSupervisedAgents(WS))).toBe('403 CHAT_FORBIDDEN')
    setActiveTenant('t-globex')
    const { items } = await api.listWorkspaceConversations(WS)
    expect(items).toHaveLength(4)
    const times = items.map((c) => c.lastMessageAt ?? 0)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('filters by lifecycle and inbox', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const open = await api.listWorkspaceConversations(WS, { lifecycle: 'OPEN' })
    expect(open.items.every((c) => c.lifecycle === 'OPEN')).toBe(true)
    expect(open.items).toHaveLength(3)
    const closed = await api.listWorkspaceConversations(WS, { lifecycle: 'CLOSED' })
    expect(closed.items).toHaveLength(1)
    const [general, billing] = await api.listSupervisedInboxes(WS)
    const inBilling = await api.listWorkspaceConversations(WS, { inboxId: billing!.id })
    expect(inBilling.items).toHaveLength(1)
    expect((await api.listWorkspaceConversations(WS, { inboxId: general!.id })).items).toHaveLength(
      3,
    )
  })

  it('pages by the last id and ends with no cursor', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const first = await api.listWorkspaceConversations(WS, { limit: 3 })
    expect(first.items).toHaveLength(3)
    expect(first.nextBeforeId).toBe(first.items[2]!.id)
    const second = await api.listWorkspaceConversations(WS, {
      limit: 3,
      beforeId: first.nextBeforeId!,
    })
    expect(second.items).toHaveLength(1)
    expect(second.nextBeforeId).toBeNull()
    expect(await code(api.listWorkspaceConversations(WS, { beforeId: 'nope' }))).toBe(
      '404 CHAT_NOT_FOUND',
    )
  })

  it('reads any history and says 404 for an unknown id', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const [first] = (await api.listWorkspaceConversations(WS)).items
    const history = await api.listSupervisedMessages(WS, first!.id)
    expect(history.items.map((m) => m.seq)).toEqual(
      [...history.items.map((m) => m.seq)].sort((a, b) => a - b),
    )
    const before = await api.listSupervisedMessages(WS, first!.id, {
      beforeSeq: history.items.at(-1)!.seq,
    })
    expect(before.items).toEqual(history.items.slice(0, -1))
    expect(await code(api.getSupervisedConversation(WS, 'nope'))).toBe('404 CHAT_NOT_FOUND')
    expect(await code(api.listSupervisedMessages(WS, 'nope'))).toBe('404 CHAT_NOT_FOUND')
  })

  it('closes as supervisor, frees the agent slot, and closing again changes nothing', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const active = (await api.listWorkspaceConversations(WS)).items.find(
      (c) => c.handlingState === 'HUMAN_ACTIVE',
    )!
    const before = (await api.listSupervisedAgents(WS))[0]!
    const closed = await api.superviseClose(WS, active.id)
    expect(closed).toMatchObject({ lifecycle: 'CLOSED', closeReason: 'SUPERVISOR_CLOSED' })
    expect(closed.closedAt).not.toBeNull()
    expect((await api.listSupervisedAgents(WS))[0]!.activeCount).toBe(before.activeCount - 1)
    const again = await api.superviseClose(WS, active.id)
    expect(again.version).toBe(closed.version)
    expect(again.closedAt).toBe(closed.closedAt)
  })

  it('transfers to another active inbox only', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const [general, billing] = await api.listSupervisedInboxes(WS)
    const active = (await api.listWorkspaceConversations(WS)).items.find(
      (c) => c.handlingState === 'HUMAN_ACTIVE',
    )!
    expect(await code(api.superviseTransfer(WS, active.id, general!.id))).toBe(
      '422 CHAT_INBOX_NOT_AVAILABLE',
    )
    expect(await code(api.superviseTransfer(WS, active.id, 'nope'))).toBe(
      '422 CHAT_INBOX_NOT_AVAILABLE',
    )
    const moved = await api.superviseTransfer(WS, active.id, billing!.id)
    expect(moved).toMatchObject({
      inboxId: billing!.id,
      handlingState: 'QUEUED',
      assignedAgentUserId: null,
    })
    const closed = (await api.listWorkspaceConversations(WS, { lifecycle: 'CLOSED' })).items[0]!
    expect(await code(api.superviseTransfer(WS, closed.id, billing!.id))).toBe(
      '409 CHAT_CONVERSATION_CLOSED',
    )
  })

  it('keeps the state per workspace', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const [one] = (await api.listWorkspaceConversations('w-a')).items
    await api.superviseClose('w-a', one!.id)
    expect(
      (await api.listWorkspaceConversations('w-b', { lifecycle: 'CLOSED' })).items,
    ).toHaveLength(1)
  })
})

describe('supervisor helpers', () => {
  it('words states, names and load', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const items = (await api.listWorkspaceConversations(WS)).items
    const names = { 'u-alex': { name: 'Alex Morgan', email: null } }
    const labels = items.map((c) => stateLabel(c, names)).sort()
    expect(labels).toEqual(['Closed', 'Offered', 'Queued', 'With Alex Morgan'])
    expect(personName('abcdef123', undefined)).toBe('Agent abcdef')
    const [me] = await api.listSupervisedAgents(WS)
    expect(loadText(me!)).toBe('2 / 3 chats')
    const inboxes = await api.listSupervisedInboxes(WS)
    expect(transferTargets(items[0]!, inboxes)).toHaveLength(1)
  })
})

describe('the HTTP calls', () => {
  function client(body: unknown = {}) {
    const fetcher = vi.fn(async () => Response.json(body))
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized: vi.fn(),
      fetcher: fetcher as unknown as typeof fetch,
    })
    const sent = () => {
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
      return {
        url,
        method: init.method,
        headers: init.headers as Record<string, string>,
        body: init.body,
      }
    }
    return { api, sent }
  }
  const TENANT = 'b5b7a8de-6f2a-4d3a-9d0e-2f8a5c1c0001'
  const W = 'c5b7a8de-6f2a-4d3a-9d0e-2f8a5c1c0002'
  const ID = 'd5b7a8de-6f2a-4d3a-9d0e-2f8a5c1c0003'
  const raw = {
    id: ID,
    workspaceId: W,
    inboxId: 'i',
    lifecycle: 'OPEN',
    handlingState: 'QUEUED',
    lastMessageSeq: 1,
    lastMessageAt: '2026-01-01T12:00:00Z',
    createdAt: '2026-01-01T11:00:00Z',
    myLastReadSeq: 0,
    version: 1,
  }

  it('lists with the filters in the query, the tenant header and dates in milliseconds', async () => {
    setActiveTenant(TENANT)
    const { api, sent } = client({ items: [raw, { ...raw, id: 'x' }] })
    const page = await api.listWorkspaceConversations!(W, {
      lifecycle: 'CLOSED',
      inboxId: 'i-1',
      beforeId: 'b-1',
      limit: 2,
    })
    expect(sent().url).toBe(
      `/bff/api/v1/chat/workspaces/${W}/conversations?lifecycle=CLOSED&inboxId=i-1&beforeId=b-1&limit=2`,
    )
    expect(sent().headers['X-Tenant-ID']).toBe(TENANT)
    expect(page.items[0]!.lastMessageAt).toBe(Date.UTC(2026, 0, 1, 12))
    expect(page.items[0]!.closedAt).toBeNull()
    expect(page.nextBeforeId).toBe('x')
  })

  it('reads one, its history, the agents and the inboxes', async () => {
    setActiveTenant(TENANT)
    let c = client(raw)
    await c.api.getSupervisedConversation!(W, ID)
    expect(c.sent().url).toBe(`/bff/api/v1/chat/workspaces/${W}/conversations/${ID}`)
    c = client({ items: [], lastMessageSeq: 0, hasMore: false })
    await c.api.listSupervisedMessages!(W, ID)
    expect(c.sent().url).toBe(
      `/bff/api/v1/chat/workspaces/${W}/conversations/${ID}/messages?limit=100`,
    )
    c = client({ items: [], lastMessageSeq: 0, hasMore: false })
    await c.api.listSupervisedMessages!(W, ID, { beforeSeq: 5 })
    expect(c.sent().url).toBe(
      `/bff/api/v1/chat/workspaces/${W}/conversations/${ID}/messages?beforeSeq=5&limit=100`,
    )
    c = client({ items: [{ userId: 'u' }] })
    expect(await c.api.listSupervisedAgents!(W)).toEqual([{ userId: 'u' }])
    expect(c.sent().url).toBe(`/bff/api/v1/chat/workspaces/${W}/agents`)
    c = client({ items: [] })
    await c.api.listSupervisedInboxes!(W)
    expect(c.sent().url).toBe(`/bff/api/v1/chat/workspaces/${W}/inboxes`)
  })

  it('closes and transfers with POST and the tenant header', async () => {
    setActiveTenant(TENANT)
    let c = client(raw)
    await c.api.superviseClose!(W, ID)
    expect(c.sent()).toMatchObject({
      url: `/bff/api/v1/chat/workspaces/${W}/conversations/${ID}/close`,
      method: 'POST',
    })
    expect(c.sent().headers['X-Tenant-ID']).toBe(TENANT)
    c = client(raw)
    await c.api.superviseTransfer!(W, ID, 'i-2')
    expect(c.sent().url).toBe(`/bff/api/v1/chat/workspaces/${W}/conversations/${ID}/transfer`)
    expect(JSON.parse(String(c.sent().body))).toEqual({ toInboxId: 'i-2' })
  })
})
