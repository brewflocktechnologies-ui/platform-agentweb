import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

const session = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }))

describe('the API entry point without a BFF', () => {
  it('serves the mock and keeps session listeners that nothing calls', async () => {
    vi.stubEnv('VITE_BFF_BASE', '')
    const { api, onSessionExpired, ApiError } = await import('@/api')
    const listener = vi.fn()
    onSessionExpired(listener)
    expect((await api.getCurrentUser()).name).toEqual(expect.any(String))
    expect((await api.listAgents()).length).toBeGreaterThan(0)
    expect(listener).not.toHaveBeenCalled()
    expect(new ApiError(401, 'x')).toBeInstanceOf(Error)
  })
})

describe('the mock delay', () => {
  it('answers instantly under test and after a short delay otherwise', async () => {
    vi.stubEnv('VITE_BFF_BASE', '')
    vi.stubEnv('MODE', 'development')
    vi.useFakeTimers()
    try {
      const { api } = await import('@/api')
      const done = vi.fn()
      const pending = api.listAgents().then(done)
      await vi.advanceTimersByTimeAsync(149)
      expect(done).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(done).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the API entry point with a BFF', () => {
  async function load(fetcher: ReturnType<typeof session>) {
    vi.stubEnv('VITE_BFF_BASE', '/bff/')
    vi.stubGlobal('fetch', fetcher)
    return import('@/api')
  }

  it('takes the signed-in user from the BFF session, with the role it implies', async () => {
    const user = { id: 'u-1', name: 'Ada', email: 'ada@example.test' }
    const agent = await load(session({ authenticated: true, user }))
    expect(await agent.api.getCurrentUser()).toEqual({ ...user, role: 'Agent' })
    const [url] = vi.mocked(fetch).mock.calls[0] as unknown as [string]
    expect(url).toBe('/bff/session')

    vi.resetModules()
    const admin = await load(session({ authenticated: true, user, platformAdmin: true }))
    expect((await admin.api.getCurrentUser()).role).toBe('Platform administrator')
  })

  it('refuses with 401 when signed out or when the session has no user', async () => {
    const out = await load(session({ authenticated: false }))
    await expect(out.api.getCurrentUser()).rejects.toMatchObject({
      status: 401,
      message: 'Signed out',
    })
    vi.resetModules()
    const empty = await load(session({ authenticated: true }))
    await expect(empty.api.getCurrentUser()).rejects.toMatchObject({ status: 401 })
  })

  it('keeps mock data for what the BFF does not serve, and tells listeners when the session ended', async () => {
    const fetcher = session({ title: 'Unauthorized' }, 401)
    const { api, onSessionExpired } = await load(fetcher)
    const first = vi.fn()
    const second = vi.fn()
    onSessionExpired(first)
    onSessionExpired(second)
    expect((await api.listAgents()).length).toBeGreaterThan(0)
    expect(fetcher).not.toHaveBeenCalled()

    await expect(api.listMyTenants()).rejects.toMatchObject({ status: 401 })
    expect(fetcher).toHaveBeenCalledOnce()
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
  })
})
