import { trimChar } from '@/utils/trim'
import { ApiError } from './errors'

/**
 * The backend-for-frontend (BFF) that signs people in and proxies the API. Set `VITE_BFF_BASE` (e.g. `/bff`) to use
 * it; empty means the mock. The browser holds no token: the BFF keeps them and sets an HttpOnly session cookie.
 */
export const bffBase = trimChar((import.meta.env.VITE_BFF_BASE ?? '').trim(), '/', 'end')
export const bffConfigured = bffBase !== ''

export interface BffSession {
  authenticated: boolean
  user?: { id: string; name: string; email: string }
  platformAdmin?: boolean
}

/** The double-submit CSRF token: the BFF sets this readable cookie on any GET, and writes must echo it. */
export function xsrfToken(): string {
  const hit = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='))
  return hit ? decodeURIComponent(hit.slice('XSRF-TOKEN='.length)) : ''
}

/** The `detail` of a problem+json refusal, else its title, else a plain message. */
export async function problemError(response: Response): Promise<ApiError> {
  const problem = (await response.json().catch(() => ({}))) as {
    detail?: string
    title?: string
    code?: string
  }
  return new ApiError(
    response.status,
    problem.detail ?? problem.title ?? `Request failed (${response.status})`,
    problem.code,
  )
}

export function createBff(base: string, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const send = (path: string, method: string, body?: unknown) =>
    fetcher(`${base}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'X-XSRF-TOKEN': xsrfToken() }),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  async function session(): Promise<BffSession> {
    const response = await send('/session', 'GET')
    if (!response.ok) throw await problemError(response)
    return (await response.json()) as BffSession
  }

  return {
    session,
    async login(credentials: { username: string; password: string }): Promise<BffSession> {
      if (!xsrfToken()) await session() // the CSRF cookie comes with any GET
      const response = await send('/login', 'POST', credentials)
      if (!response.ok) throw await problemError(response)
      return (await response.json()) as BffSession
    },
    async logout(): Promise<void> {
      await send('/logout', 'POST')
    },
  }
}

export const bff = createBff(bffBase)
