import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { safeNext } from '@/features/auth/next'

type Reply = { status?: number; body: unknown }
const SIGNED_OUT = { authenticated: false }
const signedIn = (platformAdmin: boolean) => ({
  authenticated: true,
  user: { id: 'u1', name: 'Sam', email: 'sam@x.test' },
  platformAdmin,
})

/** A fake BFF: `replies` is keyed "METHOD /path"; every call is recorded. */
function fakeBff(replies: Record<string, Reply>) {
  const calls: Array<{ key: string; init: RequestInit }> = []
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url}`
    calls.push({ key, init })
    const reply = replies[key] ?? { status: 404, body: {} }
    return Response.json(reply.body, { status: reply.status ?? 200 })
  })
  vi.stubGlobal('fetch', fetcher)
  return { calls, replies }
}

// Each test loads the whole router (every page and Nuxt UI) fresh, which takes more than the 5 s default, and
// longer still under coverage instrumentation.
vi.setConfig({ testTimeout: 30_000 })

// The BFF is configured when VITE_BFF_BASE is set at load time, so load the app fresh with it set
async function realApp() {
  vi.stubEnv('VITE_BFF_BASE', '/bff')
  vi.resetModules()
  const { createAppRouter } = await import('@/router')
  const { useSessionStore } = await import('@/stores/session')
  setActivePinia(createPinia())
  return { router: createAppRouter(createMemoryHistory()), session: useSessionStore() }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('session through the BFF', () => {
  it('restores a session once, and signs in and out with the CSRF header', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-9'
    const bff = fakeBff({
      'GET /bff/session': { body: signedIn(true) },
      'POST /bff/login': { body: signedIn(false) },
      'POST /bff/logout': { status: 204, body: null },
    })
    const { session } = await realApp()
    await session.restore()
    await session.restore()
    expect(bff.calls.filter((c) => c.key === 'GET /bff/session')).toHaveLength(1)
    expect(session.user?.name).toBe('Sam')
    expect(session.platformAdmin).toBe(true)

    await session.signIn({ username: 'sam@x.test', password: 'pw' })
    const login = bff.calls.find((c) => c.key === 'POST /bff/login')
    expect((login?.init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('csrf-9')
    expect(login?.init.credentials).toBe('same-origin')
    expect(JSON.parse(login?.init.body as string)).toEqual({
      username: 'sam@x.test',
      password: 'pw',
    })
    expect(session.platformAdmin).toBe(false)

    const { queryClient } = await import('@/queries/client')
    queryClient.setQueryData(['x'], 1)
    await session.signOut()
    expect(bff.calls.some((c) => c.key === 'POST /bff/logout')).toBe(true)
    expect(session.signedIn).toBe(false)
    expect(queryClient.getQueryData(['x'])).toBeUndefined()
    // Nothing about the person or a token is kept in the browser
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })

  it('throws the server detail on wrong credentials and stays signed out', async () => {
    document.cookie = 'XSRF-TOKEN=c'
    fakeBff({
      'POST /bff/login': {
        status: 401,
        body: { title: 'Unauthorized', detail: 'Wrong e-mail or password' },
      },
    })
    const { session } = await realApp()
    await expect(session.signIn({ username: 'a', password: 'b' })).rejects.toMatchObject({
      status: 401,
      message: 'Wrong e-mail or password',
    })
    expect(session.signedIn).toBe(false)
  })
})

describe('routes with sign-in through the BFF', () => {
  it('sends a signed-out visitor to log in and remembers where they were going', async () => {
    fakeBff({ 'GET /bff/session': { body: SIGNED_OUT } })
    const { router } = await realApp()
    await router.push('/tenants?x=1')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/tenants?x=1')
  })

  it('keeps the session across a reload by asking the BFF', async () => {
    const bff = fakeBff({ 'GET /bff/session': { body: signedIn(true) } })
    const { router } = await realApp()
    await router.push('/tenants')
    expect(router.currentRoute.value.path).toBe('/tenants')
    expect(bff.calls).toHaveLength(1)
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/agents')
    expect(bff.calls).toHaveLength(1)
  })

  it('has no sign-up page, because accounts are not made here', async () => {
    fakeBff({ 'GET /bff/session': { body: SIGNED_OUT } })
    const { router } = await realApp()
    await router.push('/signup')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('keeps Tenants for platform administrators', async () => {
    fakeBff({ 'GET /bff/session': { body: signedIn(false) } })
    const { router } = await realApp()
    await router.push('/tenants')
    expect(router.currentRoute.value.path).toBe('/agents')
  })

  it('shows the sign-in page again when the BFF reports the session ended', async () => {
    fakeBff({
      'GET /bff/session': { body: signedIn(true) },
      'GET /bff/api/v1/tenants/t': {
        status: 401,
        body: { title: 'Unauthorized', code: 'SESSION_EXPIRED' },
      },
    })
    const { router, session } = await realApp()
    await router.push('/tenants')
    const { api } = await import('@/api')
    await expect(api.getTenant('t')).rejects.toMatchObject({ status: 401 })
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(session.signedIn).toBe(false)
    expect(router.currentRoute.value.query.next).toBe('/tenants')
  })
})

describe('where to go after sign-in', () => {
  it('accepts only a path inside the app', () => {
    expect(safeNext('/tenants?a=1')).toBe('/tenants?a=1')
    expect(safeNext('//evil.test')).toBe('/agents')
    expect(safeNext('https://evil.test')).toBe('/agents')
    expect(safeNext(undefined)).toBe('/agents')
  })
})
