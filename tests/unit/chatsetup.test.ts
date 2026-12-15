import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { originsProblem, parseOrigins } from '@/api/areas/chatSetup'
import { createHttpApi } from '@/api/http'
import { createMockApi } from '@/api/mock'
import { embedSnippet } from '@/features/chatsetup/chatsetup'

const NOW = Date.UTC(2026, 0, 1, 12)
const make = () => createMockApi({ delay: 0, now: () => NOW })
const WS = 'ws-1'

const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (e) {
    if (e instanceof ApiError) return { status: e.status, code: e.code }
    throw e
  }
  return null
}

afterEach(() => setActiveTenant(null))

describe('setup helpers', () => {
  it('splits origins by line, comma or space and drops repeats', () => {
    expect(parseOrigins('https://a.io, https://b.io\nhttps://a.io  \n')).toEqual([
      'https://a.io',
      'https://b.io',
    ])
  })
  it('accepts only scheme://host[:port] in lower case, 1 to 20', () => {
    expect(originsProblem(['https://a.io', 'http://localhost:3000'])).toBeNull()
    expect(originsProblem([])).toContain('at least one')
    for (const bad of ['https://A.io', 'a.io', 'https://a.io/path', 'https://a.io/', 'https://']) {
      expect(originsProblem([bad]), bad).toContain('is not an origin')
    }
    expect(originsProblem(Array.from({ length: 21 }, (_, i) => `https://h${i}.io`))).toContain(
      'at most 20',
    )
  })
  it('builds the embed tag of the widget from its key and the two origins', () => {
    const tag = embedSnippet('wk_abc', 'https://cdn.example', 'https://api.example')
    expect(tag).toContain('src="https://cdn.example/embed/v1/loader.js"')
    expect(tag).toContain('data-widget-key="wk_abc"')
    expect(tag).toContain('data-api="https://api.example"')
    expect(tag).toContain('data-system="default"')
  })
})

describe('chat setup in the mock', () => {
  it('lets an owner set up an inbox, a site and an agent end to end', async () => {
    setActiveTenant('t-acme')
    const api = make()
    const inbox = await api.createInbox(WS, { code: 'sales', name: ' Sales ' })
    expect(inbox).toMatchObject({ code: 'sales', name: 'Sales', status: 'ACTIVE' })
    expect((await api.listInboxes(WS)).map((i) => i.code)).toEqual(['general', 'billing', 'sales'])

    const site = await api.createSite(WS, {
      inboxId: inbox.id,
      name: 'Shop',
      allowedOrigins: ['https://shop.example.test'],
      allowAnonymous: false,
    })
    expect(site.publicKey).toMatch(/^wk_/)
    expect(site.enabled).toBe(true)
    const off = await api.updateSite(WS, site.id, { enabled: false, name: 'Shop 2' })
    expect(off).toMatchObject({ enabled: false, name: 'Shop 2', allowAnonymous: false })

    const agent = await api.enrolAgent(WS, 'u-sam', 4)
    expect(agent).toMatchObject({ userId: 'u-sam', maxConcurrent: 4, inboxIds: [] })
    expect((await api.enrolAgent(WS, 'u-sam', 6)).maxConcurrent).toBe(6)
    expect((await api.setAgentInbox(WS, inbox.id, 'u-sam', true)).inboxIds).toEqual([inbox.id])
    expect((await api.setAgentInbox(WS, inbox.id, 'u-sam', false)).inboxIds).toEqual([])
    expect((await api.listChatAgents(WS)).map((a) => a.userId)).toContain('u-sam')
  })

  it('creates an inbox idempotently and refuses another name for a used code', async () => {
    setActiveTenant('t-acme')
    const api = make()
    const first = await api.createInbox(WS, { code: 'ops', name: 'Ops' })
    expect(await api.createInbox(WS, { code: 'ops', name: 'Ops' })).toEqual(first)
    expect(await refusal(api.createInbox(WS, { code: 'ops', name: 'Other' }))).toEqual({
      status: 409,
      code: 'CHAT_INBOX_CODE_TAKEN',
    })
    expect(await api.listInboxes(WS)).toHaveLength(3)
  })

  it('refuses bad codes, names, origins and capacities with 400', async () => {
    setActiveTenant('t-acme')
    const api = make()
    for (const code of ['A', 'x', 'has space', 'UPPER', 'a'.repeat(41)])
      expect((await refusal(api.createInbox(WS, { code, name: 'N' })))?.status, code).toBe(400)
    expect((await refusal(api.createInbox(WS, { code: 'okay', name: '  ' })))?.status).toBe(400)
    const [general] = await api.listInboxes(WS)
    const site = { inboxId: general!.id, name: 'S', allowAnonymous: true }
    for (const origins of [[], ['https://A.io'], ['https://a.io/x'], ['a.io']])
      expect(
        (await refusal(api.createSite(WS, { ...site, allowedOrigins: origins })))?.status,
      ).toBe(400)
    expect((await refusal(api.enrolAgent(WS, 'u-sam', 51)))?.status).toBe(400)
    expect((await refusal(api.enrolAgent(WS, 'u-sam', -1)))?.status).toBe(400)
    expect((await refusal(api.enrolAgent(WS, 'u-sam', 1.5)))?.status).toBe(400)
  })

  it('needs an active inbox for a site or an agent, and a known person to enrol', async () => {
    setActiveTenant('t-acme')
    const api = make()
    const inbox = await api.createInbox(WS, { code: 'temp', name: 'Temp' })
    await api.updateInbox(WS, inbox.id, { status: 'INACTIVE' })
    expect(
      await refusal(
        api.createSite(WS, {
          inboxId: inbox.id,
          name: 'S',
          allowedOrigins: ['https://a.io'],
          allowAnonymous: true,
        }),
      ),
    ).toEqual({ status: 422, code: 'CHAT_INBOX_NOT_AVAILABLE' })
    await api.enrolAgent(WS, 'u-sam', 2)
    expect(await refusal(api.setAgentInbox(WS, inbox.id, 'u-sam', true))).toEqual({
      status: 422,
      code: 'CHAT_INBOX_NOT_AVAILABLE',
    })
    expect(await refusal(api.enrolAgent(WS, 'u-nobody', 2))).toEqual({
      status: 422,
      code: 'CHAT_AGENT_INVALID',
    })
    expect(await refusal(api.setAgentInbox(WS, inbox.id, 'u-priya', false))).toEqual({
      status: 422,
      code: 'CHAT_AGENT_INVALID',
    })
    expect(await refusal(api.updateInbox(WS, 'nope', { name: 'x' }))).toEqual({
      status: 404,
      code: 'CHAT_NOT_FOUND',
    })
  })

  it('refuses a plain member with CHAT_FORBIDDEN, and keeps each workspace apart', async () => {
    setActiveTenant('t-hooli')
    const api = make()
    expect(await refusal(api.listInboxes(WS))).toEqual({ status: 403, code: 'CHAT_FORBIDDEN' })
    expect((await refusal(api.enrolAgent(WS, 'u-alex', 1)))?.code).toBe('CHAT_FORBIDDEN')
    setActiveTenant('t-globex') // an admin
    await api.createInbox('ws-a', { code: 'only-a', name: 'A' })
    expect((await api.listInboxes('ws-b')).map((i) => i.code)).not.toContain('only-a')
  })
})

describe('chat setup over HTTP', () => {
  function client(body: unknown = {}) {
    document.cookie = 'XSRF-TOKEN=tok'
    const fetcher = vi.fn(async () => Response.json(body))
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized: vi.fn(),
      fetcher: fetcher as unknown as typeof fetch,
    })
    const sent = () => {
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
      return { url, init, headers: init.headers as Record<string, string> }
    }
    return { api, sent }
  }
  const PREFIX = '/bff/api/v1/chat/workspaces/w%201'

  it('lists with the tenant header and unwraps items', async () => {
    setActiveTenant('t-1')
    const { api, sent } = client({ items: [{ id: 'i1' }] })
    expect(await api.listInboxes('w 1')).toEqual([{ id: 'i1' }])
    expect(sent().url).toBe(`${PREFIX}/inboxes`)
    expect(sent().init.method).toBe('GET')
    expect(sent().headers['X-Tenant-ID']).toBe('t-1')
  })

  it.each([
    [
      'createInbox',
      (a: ReturnType<typeof client>['api']) => a.createInbox('w 1', { code: 'ab', name: 'N' }),
      'POST',
      '/inboxes',
      { code: 'ab', name: 'N' },
    ],
    [
      'updateInbox',
      (a: ReturnType<typeof client>['api']) => a.updateInbox('w 1', 'i/1', { status: 'INACTIVE' }),
      'PATCH',
      '/inboxes/i%2F1',
      { status: 'INACTIVE' },
    ],
    [
      'createSite',
      (a: ReturnType<typeof client>['api']) =>
        a.createSite('w 1', {
          inboxId: 'i',
          name: 'S',
          allowedOrigins: ['https://a.io'],
          allowAnonymous: true,
        }),
      'POST',
      '/widget-sites',
      { inboxId: 'i', name: 'S', allowedOrigins: ['https://a.io'], allowAnonymous: true },
    ],
    [
      'updateSite',
      (a: ReturnType<typeof client>['api']) => a.updateSite('w 1', 's1', { enabled: false }),
      'PATCH',
      '/widget-sites/s1',
      { enabled: false },
    ],
    [
      'enrolAgent',
      (a: ReturnType<typeof client>['api']) => a.enrolAgent('w 1', 'u1', 5),
      'PUT',
      '/agents/u1',
      { maxConcurrent: 5 },
    ],
    [
      'setAgentInbox',
      (a: ReturnType<typeof client>['api']) => a.setAgentInbox('w 1', 'i1', 'u1', true),
      'PUT',
      '/inboxes/i1/agents/u1',
      { enabled: true },
    ],
  ])('%s sends the right request', async (_name, run, method, path, body) => {
    setActiveTenant('t-1')
    const { api, sent } = client({ id: 'x' })
    await run(api)
    expect(sent().url).toBe(PREFIX + path)
    expect(sent().init.method).toBe(method)
    expect(JSON.parse(sent().init.body as string)).toEqual(body)
    expect(sent().headers['X-Tenant-ID']).toBe('t-1')
  })

  it('lists sites and agents from their own paths', async () => {
    setActiveTenant('t-1')
    const sites = client({ items: [] })
    await sites.api.listSites('w 1')
    expect(sites.sent().url).toBe(`${PREFIX}/widget-sites`)
    const agents = client({ items: [] })
    await agents.api.listChatAgents('w 1')
    expect(agents.sent().url).toBe(`${PREFIX}/agents`)
  })
})
