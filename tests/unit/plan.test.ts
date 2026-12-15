import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { createPlanHttp } from '@/api/areas/plan'
import { createHttpCore } from '@/api/httpCore'
import { createMockApi } from '@/api/mock'
import { missingFor, planError, whyNotUsable } from '@/features/plan/plan'

const ACME = 't-acme'
const GLOBEX = 't-globex'
const HOOLI = 't-hooli'
const make = () => createMockApi({ delay: 0 })

describe('plan helpers', () => {
  it('says why a capability cannot be used', () => {
    expect(whyNotUsable({ capability: 'X', entitled: true, rolledOut: true, allowed: true })).toBe(
      null,
    )
    expect(
      whyNotUsable({ capability: 'X', entitled: false, rolledOut: true, allowed: false }),
    ).toBe('Not in your plan')
    expect(
      whyNotUsable({ capability: 'X', entitled: true, rolledOut: false, allowed: false }),
    ).toBe('Not rolled out yet')
  })

  it('finds what a mode needs and the plan lacks', () => {
    const has = (...codes: string[]) =>
      ['HUMAN_CHAT', 'AI_CHAT', 'AI_HANDOFF'].map((capability) => ({
        capability,
        entitled: codes.includes(capability),
        rolledOut: true,
        allowed: codes.includes(capability),
      }))
    expect(missingFor('HUMAN_ONLY', has('HUMAN_CHAT'))).toEqual([])
    expect(missingFor('AI_FIRST', has('HUMAN_CHAT'))).toEqual(['AI_CHAT', 'AI_HANDOFF'])
  })

  it('words a refusal', () => {
    expect(planError(new ApiError(422, 'x'), ['AI_CHAT'])).toContain('AI-only support')
    expect(planError(new ApiError(409, 'x'))).toContain('Reload')
    expect(planError(new ApiError(403, 'x'))).toBe('You are not allowed to do this.')
    expect(planError(new Error('network'))).toBe('Please try again.')
  })
})

describe('mock plan', () => {
  beforeEach(() => setActiveTenant(ACME))

  it('shows an entitled capability that is not rolled out as not usable', async () => {
    const view = await make().getCapabilities()
    expect(view).toMatchObject({ plan: 'PROFESSIONAL', subscriptionStatus: 'ACTIVE' })
    const handoff = view.capabilities.find((c) => c.capability === 'AI_HANDOFF')
    expect(handoff).toMatchObject({ entitled: true, rolledOut: false, allowed: false })
    expect(view.capabilities.find((c) => c.capability === 'SAML')?.entitled).toBe(false)
  })

  it('changes the mode when the plan has what it needs, and refuses with the missing codes when not', async () => {
    const api = make()
    expect(await api.getSupportSettings()).toEqual({ mode: 'AI_FIRST', usable: true, missing: [] })
    expect((await api.setSupportMode('HUMAN_ONLY')).mode).toBe('HUMAN_ONLY')
    expect((await api.getSupportSettings()).mode).toBe('HUMAN_ONLY')

    setActiveTenant(GLOBEX)
    await expect(api.setSupportMode('AI_FIRST')).rejects.toMatchObject({
      status: 422,
      message: 'The plan does not include AI_CHAT, AI_HANDOFF',
    })
    expect((await api.getSupportSettings()).mode).toBe('HUMAN_ONLY')
  })

  it('lets a member read but not change', async () => {
    const api = make()
    setActiveTenant(HOOLI)
    expect((await api.getSupportSettings()).mode).toBe('AI_ONLY')
    expect((await api.getCapabilities()).plan).toBe('ENTERPRISE')
    await expect(api.setSupportMode('HUMAN_ONLY')).rejects.toMatchObject({ status: 403 })
  })

  it('refuses a call for a tenant the person is not in', async () => {
    setActiveTenant('t-nobody')
    await expect(make().getCapabilities()).rejects.toMatchObject({ status: 404 })
  })

  it('changes what the tenant sees when the administrator changes its plan', async () => {
    const api = make()
    expect(await api.getSubscription(GLOBEX)).toMatchObject({
      plan: 'STARTER',
      status: 'TRIAL',
      current: true,
      capabilities: ['HUMAN_CHAT'],
    })
    await api.setSubscription(GLOBEX, { plan: 'PROFESSIONAL', status: 'ACTIVE' })
    setActiveTenant(GLOBEX)
    const view = await api.getCapabilities()
    expect(view.plan).toBe('PROFESSIONAL')
    expect(view.capabilities.find((c) => c.capability === 'AI_CHAT')?.allowed).toBe(true)
    expect((await api.setSupportMode('AI_ONLY')).mode).toBe('AI_ONLY')

    await api.setSubscription(GLOBEX, { plan: 'ENTERPRISE', status: 'EXPIRED' })
    expect((await api.getSubscription(GLOBEX)).capabilities).toEqual([])
    expect((await api.getSupportSettings()).usable).toBe(false)
  })

  it('keeps a subscription for a tenant only the registry has, starter on trial by default', async () => {
    const api = make()
    expect(await api.getSubscription('t-initech')).toMatchObject({
      plan: 'STARTER',
      status: 'TRIAL',
    })
    await expect(
      api.setSubscription('t-initech', { plan: 'GOLD' as never, status: 'ACTIVE' }),
    ).rejects.toMatchObject({ status: 422 })
  })
})

describe('plan over HTTP', () => {
  const ID = '11111111-1111-4111-8111-111111111111'
  const OTHER = '22222222-2222-4222-8222-222222222222'
  function client() {
    const fetcher = vi.fn(async () => Response.json({}))
    const core = createHttpCore({
      bffBase: '/bff',
      onUnauthorized: () => undefined,
      fetcher: fetcher as unknown as typeof fetch,
    })
    const sent = () => {
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
      return { url, init, headers: init.headers as Record<string, string> }
    }
    return { api: createPlanHttp(core), sent }
  }
  beforeEach(() => setActiveTenant(ID))

  it('reads capabilities with the tenant header', async () => {
    const { api, sent } = client()
    await api.getCapabilities()
    expect(sent().url).toBe('/bff/api/v1/me/capabilities')
    expect(sent().headers['X-Tenant-ID']).toBe(ID)
  })

  it('puts the active tenant in the path, with no tenant header, for support settings', async () => {
    const { api, sent } = client()
    await api.getSupportSettings()
    expect(sent().url).toBe(`/bff/api/v1/tenants/${ID}/support-settings`)
    expect(sent().headers['X-Tenant-ID']).toBeUndefined()
  })

  it('patches the mode', async () => {
    const { api, sent } = client()
    await api.setSupportMode('AI_ONLY')
    expect(sent().url).toBe(`/bff/api/v1/tenants/${ID}/support-settings`)
    expect(sent().init.method).toBe('PATCH')
    expect(JSON.parse(String(sent().init.body))).toEqual({ mode: 'AI_ONLY' })
    expect(sent().headers['X-Tenant-ID']).toBeUndefined()
  })

  it('refuses without a tenant, without calling the server', async () => {
    setActiveTenant(null)
    const { api, sent } = client()
    await expect(api.getSupportSettings()).rejects.toMatchObject({ status: 400 })
    await expect(api.getCapabilities()).rejects.toMatchObject({ status: 400 })
    expect(() => sent()).toThrow()
  })

  it('reads and puts a subscription by the tenant id given, not the active one', async () => {
    const { api, sent } = client()
    await api.setSubscription(OTHER, { plan: 'ENTERPRISE', status: 'ACTIVE' })
    expect(sent().url).toBe(`/bff/api/v1/tenants/${OTHER}/subscription`)
    expect(sent().init.method).toBe('PUT')
    expect(JSON.parse(String(sent().init.body))).toEqual({ plan: 'ENTERPRISE', status: 'ACTIVE' })
    expect(sent().headers['X-Tenant-ID']).toBeUndefined()
    const second = client()
    await second.api.getSubscription(OTHER)
    expect(second.sent().url).toBe(`/bff/api/v1/tenants/${OTHER}/subscription`)
  })
})
