import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { createChatSetupMock } from '@/api/areas/chatSetup.mock'
import { chatState } from '@/api/mock/chatWorld'
import { createWorld, type MockEnv } from '@/api/mock/world'

const WS = 'w-setup'

function setup() {
  const now = Date.UTC(2026, 0, 1, 12)
  let sequence = 0
  const env: MockEnv = {
    startedAt: now,
    now: () => now,
    reply: async (value) => value,
    nextId: (prefix) => `${prefix}-${++sequence}`,
  }
  const world = createWorld(env)
  const api = createChatSetupMock(env, world)
  const state = chatState(env, world, WS)
  return { api, state }
}

const refusal = (status: number, code?: string) =>
  expect.objectContaining({ name: 'ApiError', status, code })

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => setActiveTenant(null))

describe('chat setup permissions in the mock', () => {
  it('refuses a plain member and a call with no tenant selected', async () => {
    const { api } = setup()
    setActiveTenant('t-hooli')
    await expect(api.listInboxes(WS)).rejects.toEqual(refusal(403, 'CHAT_FORBIDDEN'))
    setActiveTenant(null)
    await expect(api.listInboxes(WS)).rejects.toEqual(refusal(400))
  })

  it('lets an administrator set up', async () => {
    const { api } = setup()
    setActiveTenant('t-globex')
    expect((await api.listInboxes(WS)).map((i) => i.code)).toEqual(['general', 'billing'])
  })
})

describe('inboxes', () => {
  it('creates an inbox, trimming its name, and repeating it changes nothing', async () => {
    const { api, state } = setup()
    const created = await api.createInbox(WS, { code: 'sales', name: '  Sales  ' })
    expect(created).toMatchObject({
      code: 'sales',
      name: 'Sales',
      status: 'ACTIVE',
      workspaceId: WS,
    })
    expect(await api.createInbox(WS, { code: 'sales', name: 'Sales' })).toBe(created)
    expect(state.inboxes).toHaveLength(3)
  })

  it('refuses a code or name that is not valid, and a code used for another name', async () => {
    const { api } = setup()
    await expect(api.createInbox(WS, { code: 'Bad Code', name: 'X' })).rejects.toEqual(refusal(400))
    await expect(api.createInbox(WS, { code: 'ok-code', name: '   ' })).rejects.toEqual(
      refusal(400),
    )
    await expect(api.createInbox(WS, { code: 'general', name: 'Another' })).rejects.toEqual(
      refusal(409, 'CHAT_INBOX_CODE_TAKEN'),
    )
  })

  it('updates the name and status, each on its own', async () => {
    const { api, state } = setup()
    const id = state.inboxes[0]!.id
    expect((await api.updateInbox(WS, id, { name: ' Front desk ' })).name).toBe('Front desk')
    expect((await api.updateInbox(WS, id, { status: 'INACTIVE' })).status).toBe('INACTIVE')
    expect(await api.updateInbox(WS, id, {})).toMatchObject({
      name: 'Front desk',
      status: 'INACTIVE',
    })
    await expect(api.updateInbox(WS, id, { name: '' })).rejects.toEqual(refusal(400))
    await expect(api.updateInbox(WS, 'nope', {})).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })
})

describe('widget sites', () => {
  const input = (
    over: Partial<Parameters<ReturnType<typeof setup>['api']['createSite']>[1]> = {},
  ) => ({
    inboxId: '',
    name: ' Docs ',
    allowedOrigins: ['https://docs.example.test'],
    allowAnonymous: false,
    ...over,
  })

  it('creates a site with a public key, for an active inbox', async () => {
    const { api, state } = setup()
    const origins = ['https://docs.example.test']
    const site = await api.createSite(
      WS,
      input({ inboxId: state.inboxes[0]!.id, allowedOrigins: origins }),
    )
    expect(site).toMatchObject({ name: 'Docs', enabled: true, allowAnonymous: false })
    expect(site.publicKey).toMatch(/^wk_[a-z0-9]{10}$/)
    expect(site.allowedOrigins).toEqual(origins)
    expect(site.allowedOrigins).not.toBe(origins)
    expect(await api.listSites(WS)).toHaveLength(2)
  })

  it('refuses bad input and an inbox that is missing or inactive', async () => {
    const { api, state } = setup()
    const inboxId = state.inboxes[0]!.id
    await expect(api.createSite(WS, input({ inboxId, name: '' }))).rejects.toEqual(refusal(400))
    await expect(api.createSite(WS, input({ inboxId, allowedOrigins: [] }))).rejects.toEqual(
      refusal(400),
    )
    await expect(api.createSite(WS, input({ inboxId: 'nope' }))).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    state.inboxes[0]!.status = 'INACTIVE'
    await expect(api.createSite(WS, input({ inboxId }))).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
  })

  it('updates only the fields given', async () => {
    const { api, state } = setup()
    const id = state.sites[0]!.id
    expect(await api.updateSite(WS, id, {})).toMatchObject({
      name: 'Help centre',
      allowAnonymous: true,
      enabled: true,
    })
    const updated = await api.updateSite(WS, id, {
      name: ' Help ',
      allowedOrigins: ['https://a.example.test'],
      allowAnonymous: false,
      enabled: false,
    })
    expect(updated).toMatchObject({
      name: 'Help',
      allowedOrigins: ['https://a.example.test'],
      allowAnonymous: false,
      enabled: false,
    })
    await expect(api.updateSite(WS, id, { name: ' ' })).rejects.toEqual(refusal(400))
    await expect(api.updateSite(WS, id, { allowedOrigins: ['not an origin'] })).rejects.toEqual(
      refusal(400),
    )
    await expect(api.updateSite(WS, 'nope', {})).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })
})

describe('chat agents', () => {
  it('lists, enrols a known person and updates the capacity of one already enrolled', async () => {
    const { api } = setup()
    expect(await api.listChatAgents(WS)).toHaveLength(2)
    const agent = await api.enrolAgent(WS, 'u-sam', 4)
    expect(agent).toMatchObject({
      userId: 'u-sam',
      status: 'OFFLINE',
      maxConcurrent: 4,
      activeCount: 0,
      inboxIds: [],
    })
    expect(await api.listChatAgents(WS)).toHaveLength(3)
    expect((await api.enrolAgent(WS, 'u-sam', 1)).maxConcurrent).toBe(1)
    expect(await api.listChatAgents(WS)).toHaveLength(3)
  })

  it('refuses a bad capacity and someone unknown', async () => {
    const { api } = setup()
    await expect(api.enrolAgent(WS, 'u-sam', -1)).rejects.toEqual(refusal(400))
    await expect(api.enrolAgent(WS, 'u-sam', 1.5)).rejects.toEqual(refusal(400))
    await expect(api.enrolAgent(WS, 'u-nobody', 2)).rejects.toEqual(
      refusal(422, 'CHAT_AGENT_INVALID'),
    )
  })

  it('adds and removes an agent from an inbox without duplicating it', async () => {
    const { api, state } = setup()
    const [general, billing] = state.inboxes as [
      (typeof state.inboxes)[0],
      (typeof state.inboxes)[0],
    ]
    const other = state.agents[1]!.userId
    expect((await api.setAgentInbox(WS, billing.id, other, true)).inboxIds).toEqual([
      general.id,
      billing.id,
    ])
    expect((await api.setAgentInbox(WS, billing.id, other, true)).inboxIds).toEqual([
      general.id,
      billing.id,
    ])
    expect((await api.setAgentInbox(WS, general.id, other, false)).inboxIds).toEqual([billing.id])
  })

  it('refuses an unknown inbox, a person who is not an agent and an inactive inbox', async () => {
    const { api, state } = setup()
    const inbox = state.inboxes[1]!
    const other = state.agents[1]!.userId
    await expect(api.setAgentInbox(WS, 'nope', other, true)).rejects.toEqual(
      refusal(404, 'CHAT_NOT_FOUND'),
    )
    await expect(api.setAgentInbox(WS, inbox.id, 'u-sam', true)).rejects.toEqual(
      refusal(422, 'CHAT_AGENT_INVALID'),
    )
    inbox.status = 'INACTIVE'
    await expect(api.setAgentInbox(WS, inbox.id, other, true)).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    // switching an inactive inbox off is still allowed
    expect((await api.setAgentInbox(WS, inbox.id, other, false)).inboxIds).toEqual([
      state.inboxes[0]!.id,
    ])
  })
})
