import { getActiveTenant } from './context'
import { ApiError } from './errors'
import { problemError, xsrfToken } from './bff'
import type { Page, PageRequest } from './types'

export interface HttpOptions {
  /** The BFF prefix, e.g. `/bff`; calls go to `${bffBase}/api/...`, which the BFF proxies to platform-core. */
  bffBase: string
  /** Called when the server answers 401 (the session ended): show the sign-in page. */
  onUnauthorized: () => void
  fetcher?: typeof fetch
}

export interface CallInit {
  body?: unknown
  headers?: Record<string, string>
  /** A call inside the selected tenant: sends `X-Tenant-ID`. This is the one place that header is set. */
  tenant?: boolean
}

/** Dates arrive as ISO text; the screens use epoch milliseconds. */
export const at = (value: string | null | undefined): number => (value ? Date.parse(value) : 0)

export const pageOf = <R, T>(raw: Page<R>, map: (item: R) => T): Page<T> => ({
  ...raw,
  items: raw.items.map(map),
})

/**
 * The shared part of every HTTP call: the BFF prefix, the session cookie, the CSRF header on writes, the tenant
 * header on tenant calls, and problem+json turned into an `ApiError`. The browser holds no token.
 */
export function createHttpCore(options: HttpOptions) {
  const doFetch = options.fetcher ?? fetch.bind(globalThis)

  async function call<T>(method: string, path: string, init: CallInit = {}): Promise<T> {
    let tenant: string | null = null
    if (init.tenant) {
      tenant = getActiveTenant()
      if (!tenant) throw new ApiError(400, 'No tenant is selected')
    }
    const response = await doFetch(`${options.bffBase}/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'X-XSRF-TOKEN': xsrfToken() }),
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(tenant ? { 'X-Tenant-ID': tenant } : {}),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
    if (response.status === 401) options.onUnauthorized()
    if (!response.ok) throw await problemError(response)
    return (await response.json()) as T
  }

  const query = (params: Record<string, string | number | undefined>) => {
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') search.set(key, String(value))
    }
    const text = search.toString()
    return text ? `?${text}` : ''
  }
  const paging = ({ page, size }: PageRequest) => query({ page, size })

  return { call, query, paging }
}

export type HttpCore = ReturnType<typeof createHttpCore>
