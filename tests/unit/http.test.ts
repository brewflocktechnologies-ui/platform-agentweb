import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi } from '@/api/http'

const NOW = Date.UTC(2026, 0, 1, 12)
const TENANT = {
  id: 't',
  tenantKey: 'k',
  name: 'N',
  status: 'ACTIVE',
  createdAt: '2026-01-01T12:00:00Z',
  updatedAt: '2026-01-01T12:00:00Z',
}

describe('HTTP client through the BFF', () => {
  afterEach(() => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })

  function client(response: { status?: number; body?: unknown }) {
    const fetcher = vi.fn(async () =>
      Response.json(response.body ?? {}, { status: response.status ?? 200 }),
    )
    const onUnauthorized = vi.fn()
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized,
      fetcher: fetcher as unknown as typeof fetch,
    })
    return { api, fetcher, onUnauthorized }
  }
  const sent = (fetcher: ReturnType<typeof vi.fn>) => {
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    return { url, init, headers: init.headers as Record<string, string> }
  }

  it('calls /bff/api with the cookie, no Authorization, and turns dates into epoch milliseconds', async () => {
    const { api, fetcher } = client({
      body: {
        items: [{ ...TENANT, activeMembers: 2, plan: null }],
        page: 0,
        size: 20,
        total: 1,
      },
    })
    const page = await api.listTenants({ q: ' acme ', status: 'ACTIVE', page: 0, size: 20 })
    const call = sent(fetcher)
    expect(call.url).toBe('/bff/api/v1/tenants?q=acme&status=ACTIVE&page=0&size=20')
    expect(call.init.credentials).toBe('same-origin')
    expect(Object.keys(call.headers).map((h) => h.toLowerCase())).not.toContain('authorization')
    expect(call.headers['X-XSRF-TOKEN']).toBeUndefined()
    expect(page.items[0]?.createdAt).toBe(NOW)
  })

  it('sends the CSRF header, the Idempotency-Key and the body on writes only', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-1'
    const { api, fetcher } = client({ status: 201, body: TENANT })
    await api.createTenant({ tenantKey: 'k', name: 'N', ownerUserId: 'u' }, 'a-key-1234')
    const call = sent(fetcher)
    expect(call.init.method).toBe('POST')
    expect(call.headers['X-XSRF-TOKEN']).toBe('csrf-1')
    expect(call.headers['Idempotency-Key']).toBe('a-key-1234')
    expect(JSON.parse(call.init.body as string)).toEqual({
      tenantKey: 'k',
      name: 'N',
      ownerUserId: 'u',
    })
  })

  it('reads the problem detail of a refusal, and reports an ended session on 401', async () => {
    const refused = client({
      status: 409,
      body: { detail: 'The tenant key is taken', title: 'Conflict' },
    })
    await expect(refused.api.getTenant('t')).rejects.toMatchObject({
      status: 409,
      message: 'The tenant key is taken',
    })
    expect(refused.onUnauthorized).not.toHaveBeenCalled()

    const expired = client({
      status: 401,
      body: { title: 'Unauthorized', detail: 'Session expired', code: 'SESSION_EXPIRED' },
    })
    await expect(expired.api.getTenant('t')).rejects.toMatchObject({ status: 401 })
    expect(expired.onUnauthorized).toHaveBeenCalledOnce()
  })

  it('escapes what goes in a path or query, and reads the search result list', async () => {
    const { api, fetcher } = client({
      body: { items: [{ id: 'u', displayName: 'U', email: 'u@x.test' }] },
    })
    expect((await api.searchUsers(' a&b ')).map((u) => u.id)).toEqual(['u'])
    expect(sent(fetcher).url).toBe('/bff/api/v1/platform/users?q=a%26b')
    const second = client({ body: {} })
    await second.api.getTenant('a/b').catch(() => undefined)
    expect(sent(second.fetcher).url).toBe('/bff/api/v1/tenants/a%2Fb')
  })
})
