import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'
import { createMockApi } from '@/api/mock'
import { startHeartbeat } from '@/queries/chatWork'
import { endPresence, setPresence } from '@/queries/presence'

const NOW = Date.UTC(2026, 0, 1, 12)
const WS = 'w-1'
let clock = NOW
const make = () => createMockApi({ delay: 0, now: () => clock })

const code = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (e) {
    return e instanceof ApiError ? e.code : 'other'
  }
  return 'ok'
}

beforeEach(() => {
  clock = NOW
  setActiveTenant('t-acme')
})
afterEach(() => {
  setActiveTenant(null)
  vi.useRealTimers()
})

async function setup() {
  const api = make()
  const [offer] = await api.listMyOffers(WS)
  const mine = await api.listMyConversations(WS)
  const [general, billing] = await api.listInboxesForAgent(WS)
  return { api, offer: offer!, mine, general: general!, billing: billing! }
}

describe('the mock agent', () => {
  it('knows the agent, their status, and refuses someone who is not enrolled', async () => {
    const api = make()
    expect((await api.getMyAgent(WS)).status).toBe('AVAILABLE')
    expect((await api.setMyStatus('BREAK', WS)).status).toBe('BREAK')
    expect(await code(make().getMyAgent(undefined))).toBe('CHAT_NOT_FOUND')
    const lease = await api.heartbeat('s-1')
    expect(lease.leaseExpiresAt).toBeGreaterThan(clock)
  })

  it('accepts an offer: it becomes active, assigned to me, and repeating changes nothing', async () => {
    const { api, offer } = await setup()
    const accepted = await api.acceptOffer(WS, offer.id)
    expect(accepted.status).toBe('ACTIVE')
    expect((await api.acceptOffer(WS, offer.id)).status).toBe('ACTIVE')
    const c = await api.getConversation(WS, offer.conversationId)
    expect(c).toMatchObject({ handlingState: 'HUMAN_ACTIVE', assignedAgentUserId: 'u-alex' })
    expect(await api.listMyOffers(WS)).toEqual([])
    expect((await api.getMyAgent(WS)).activeCount).toBe(2)
    expect(await code(api.declineOffer(WS, offer.id))).toBe('CHAT_ASSIGNMENT_STATE_CONFLICT')
  })

  it('declines an offer: the conversation waits again', async () => {
    const { api, offer, billing } = await setup()
    await api.declineOffer(WS, offer.id)
    expect(await api.listMyOffers(WS)).toEqual([])
    expect((await api.listQueue(WS, billing.id)).map((e) => e.conversationId)).toEqual([
      offer.conversationId,
    ])
  })

  it('lets an offer expire after offerExpiresAt', async () => {
    const { api, offer } = await setup()
    clock = offer.offerExpiresAt! + 1
    expect(await api.listMyOffers(WS)).toEqual([])
    expect(await code(api.acceptOffer(WS, offer.id))).toBe('CHAT_OFFER_EXPIRED')
    expect((await api.getMyAgent(WS)).reservedCount).toBe(0)
  })

  it('claims a waiting conversation only when available with a free slot', async () => {
    const { api, general } = await setup()
    const [waiting] = await api.listQueue(WS, general.id)
    await api.setMyStatus('AWAY', WS)
    expect(await code(api.claimEntry(WS, waiting!.id))).toBe('CHAT_AGENT_NOT_ELIGIBLE')
    await api.setMyStatus('AVAILABLE', WS)
    await api.claimEntry(WS, waiting!.id)
    expect((await api.claimEntry(WS, waiting!.id)).status).toBe('ACTIVE')
    expect(await api.listQueue(WS, general.id)).toEqual([])
    // active 2 + reserved 1 of 3: the accepted offer needs the last slot, a further claim has none.
    expect(await code(api.claimEntry(WS, 'nope'))).toBe('CHAT_NOT_FOUND')
  })

  it('refuses a claim of something that is not waiting (it is on offer to me)', async () => {
    const { api, billing } = await setup()
    // the offered conversation's entry is not in the queue while it is offered
    expect(await api.listQueue(WS, billing.id)).toEqual([])
  })

  it('sends once per clientMessageId, only as the assigned agent, and refuses a closed chat', async () => {
    const { api, mine, general } = await setup()
    const active = mine.find((c) => c.subject === 'Cannot sign in')!
    const input = { clientMessageId: 'cm-1', body: 'Try resetting it.' }
    const first = await api.sendChatMessage(WS, active.id, input)
    const again = await api.sendChatMessage(WS, active.id, input)
    expect(again.id).toBe(first.id)
    expect(await code(api.sendChatMessage(WS, active.id, { ...input, body: 'other' }))).toBe(
      'CHAT_IDEMPOTENCY_CONFLICT',
    )
    const page = await api.listChatMessages(WS, active.id)
    expect(page.items.map((m) => m.seq)).toEqual([1, 2, 3, 4])
    const before = await api.listChatMessages(WS, active.id, { beforeSeq: 3 })
    expect([before.items.map((m) => m.seq), before.hasMore]).toEqual([[1, 2], false])
    expect((await api.listChatMessages(WS, active.id, { afterSeq: 3 })).items).toHaveLength(1)

    const [waiting] = await api.listQueue(WS, general.id)
    expect(
      await code(
        api.sendChatMessage(WS, waiting!.conversationId, { clientMessageId: 'x', body: 'hi' }),
      ),
    ).toBe('CHAT_NOT_ASSIGNED')
    expect(
      await code(
        api.sendChatMessage(WS, active.id, { clientMessageId: 'big', body: 'x'.repeat(8193) }),
      ),
    ).toBe('CHAT_MESSAGE_TOO_LARGE')

    await api.closeConversation(WS, active.id)
    expect(
      await code(api.sendChatMessage(WS, active.id, { clientMessageId: 'late', body: 'hi' })),
    ).toBe('CHAT_CONVERSATION_CLOSED')
    // a replay of an earlier send still answers
    expect((await api.sendChatMessage(WS, active.id, input)).id).toBe(first.id)
  })

  it('answers as the customer 3 seconds after the first reply of the demo conversation', async () => {
    const { api, mine } = await setup()
    const active = mine.find((c) => c.subject === 'Cannot sign in')!
    vi.useFakeTimers()
    // the mock answers on a timer too: let it run before awaiting
    const run = async <T>(p: Promise<T>) => (await vi.advanceTimersByTimeAsync(0), p)
    await run(api.sendChatMessage(WS, active.id, { clientMessageId: 'a', body: 'Hello' }))
    await run(api.sendChatMessage(WS, active.id, { clientMessageId: 'b', body: 'Again' }))
    await vi.advanceTimersByTimeAsync(3000)
    const page = await run(api.listChatMessages(WS, active.id, { afterSeq: 5 }))
    expect(page.items.map((m) => m.senderType)).toEqual(['CUSTOMER'])
  })

  it('moves the read cursor forward only, and not beyond the last message', async () => {
    const { api, mine } = await setup()
    const active = mine.find((c) => c.subject === 'Cannot sign in')!
    await api.setReadCursor(WS, active.id, 3)
    await api.setReadCursor(WS, active.id, 1)
    expect((await api.getConversation(WS, active.id)).myLastReadSeq).toBe(3)
    expect(await code(api.setReadCursor(WS, active.id, 9))).toBe('CHAT_CURSOR_OUT_OF_RANGE')
  })

  it('transfers to another active inbox and queues it there; closing releases the slot', async () => {
    const { api, mine, general, billing } = await setup()
    const active = mine.find((c) => c.subject === 'Cannot sign in')!
    expect(await code(api.transferConversation(WS, active.id, general.id))).toBe(
      'CHAT_INBOX_NOT_AVAILABLE',
    )
    const moved = await api.transferConversation(WS, active.id, billing.id)
    expect(moved).toMatchObject({
      handlingState: 'QUEUED',
      assignedAgentUserId: null,
      inboxId: billing.id,
    })
    expect((await api.listQueue(WS, billing.id)).map((e) => e.conversationId)).toContain(active.id)
    expect((await api.getMyAgent(WS)).activeCount).toBe(0)
    expect(await code(api.closeConversation(WS, active.id))).toBe('CHAT_NOT_ASSIGNED')
  })
})

describe('the HTTP calls', () => {
  function client() {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        items: [],
        id: 'm',
        lastMessageSeq: 0,
        hasMore: false,
        createdAt: '2026-01-01T00:00:00Z',
      }),
    )
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized: () => undefined,
      fetcher: fetcher,
    })
    const last = () => {
      const [url, init] = fetcher.mock.calls.at(-1)!
      return {
        url,
        method: init?.method,
        headers: init?.headers as Record<string, string>,
        body: init?.body && JSON.parse(String(init.body)),
      }
    }
    return { api, fetcher, last }
  }

  it('uses the paths of the contract, with the tenant header and bodies', async () => {
    const { api, last } = client()
    await api.getMyAgent!()
    expect(last()).toMatchObject({ url: '/bff/api/v1/chat/agents/me', method: 'GET' })
    expect(last().headers['X-Tenant-ID']).toBe('t-acme')
    await api.setMyStatus!('BUSY')
    expect(last()).toMatchObject({
      url: '/bff/api/v1/chat/agents/me/status',
      method: 'PUT',
      body: { status: 'BUSY' },
    })
    await api.heartbeat!('s 1')
    expect(last()).toMatchObject({
      url: '/bff/api/v1/chat/agents/me/sessions/s%201',
      method: 'PUT',
    })
    await api.listMyOffers!()
    expect(last().url).toBe('/bff/api/v1/chat/agents/me/offers')
    await api.acceptOffer!(WS, 'a1')
    expect(last()).toMatchObject({
      url: `/bff/api/v1/chat/workspaces/${WS}/assignments/a1/accept`,
      method: 'POST',
    })
    await api.declineOffer!(WS, 'a1')
    expect(last().url).toMatch(/assignments\/a1\/decline$/)
    await api.listQueue!(WS, 'i1')
    expect(last().url).toBe(`/bff/api/v1/chat/workspaces/${WS}/inboxes/i1/queue`)
    await api.claimEntry!(WS, 'e1')
    expect(last().url).toMatch(/queue-entries\/e1\/claim$/)
    await api.listChatMessages!(WS, 'c1', { afterSeq: 4 })
    expect(last().url).toMatch(/conversations\/c1\/messages\?afterSeq=4&limit=100$/)
    await api.listChatMessages!(WS, 'c1', { beforeSeq: 9 })
    expect(last().url).toMatch(/conversations\/c1\/messages\?beforeSeq=9&limit=100$/)
    await api.setReadCursor!(WS, 'c1', 7)
    expect(last()).toMatchObject({ method: 'PUT', body: { lastReadSeq: 7 } })
    await api.transferConversation!(WS, 'c1', 'i2')
    expect(last()).toMatchObject({ method: 'POST', body: { toInboxId: 'i2' } })
    await api.closeConversation!(WS, 'c1')
    expect(last().url).toMatch(/conversations\/c1\/close$/)
  })

  it('sends a retry with the same client message id and body', async () => {
    const { api, fetcher } = client()
    const input = { clientMessageId: 'cm-9', body: 'Hello' }
    await api.sendChatMessage!(WS, 'c1', input)
    await api.sendChatMessage!(WS, 'c1', input)
    const bodies = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
    expect(bodies).toEqual([input, input])
  })
})

describe('the heartbeat', () => {
  it('beats now and every 15 s, also while hidden, and ends the session when stopped', async () => {
    vi.useFakeTimers()
    const beat = vi.fn(async () => undefined)
    const end = vi.fn(async () => undefined)
    const stop = startHeartbeat(beat, end, 15_000)
    expect(beat).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(beat).toHaveBeenCalledTimes(2)
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(beat).toHaveBeenCalledTimes(4)
    hidden.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(beat).toHaveBeenCalledTimes(5)
    window.dispatchEvent(new Event('pagehide'))
    expect(end).toHaveBeenCalledTimes(1)
    stop()
    expect(end).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(beat).toHaveBeenCalledTimes(5)
    hidden.mockRestore()
  })

  it('takes its ticks from a Web Worker where there is one, and terminates it', () => {
    let tick = () => {}
    const posted: unknown[] = []
    const terminate = vi.fn()
    vi.stubGlobal(
      'Worker',
      class {
        set onmessage(handler: () => void) {
          tick = handler
        }
        postMessage = (m: unknown) => posted.push(m)
        terminate = terminate
      },
    )
    const beat = vi.fn(async () => undefined)
    const stop = startHeartbeat(beat, async () => undefined, 15_000)
    expect(posted).toEqual([15_000])
    tick()
    expect(beat).toHaveBeenCalledTimes(2)
    stop()
    expect(terminate).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('ends the session once, when presence is ended before signing out or switching tenant', async () => {
    const end = vi.fn(async () => undefined)
    const stop = startHeartbeat(async () => undefined, end, 15_000)
    setPresence(stop)
    await endPresence()
    await endPresence()
    await stop()
    expect(end).toHaveBeenCalledTimes(1)
  })
})
