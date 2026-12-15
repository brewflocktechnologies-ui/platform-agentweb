import { problemError, xsrfToken } from './bff'
import type {
  Api,
  AuditEntry,
  Page,
  PageRequest,
  Tenant,
  TenantMember,
  TenantQuery,
  TenantSummary,
  UserHit,
} from './types'

export interface HttpOptions {
  /** The BFF prefix, e.g. `/bff`; calls go to `${bffBase}/api/...`, which the BFF proxies to platform-core. */
  bffBase: string
  /** Called when the server answers 401 (the session ended): show the sign-in page. */
  onUnauthorized: () => void
  fetcher?: typeof fetch
}

/** Dates arrive as ISO text; the screens use epoch milliseconds. */
const at = (value: string | null | undefined): number => (value ? Date.parse(value) : 0)

interface RawTenant {
  id: string
  tenantKey: string
  name: string
  status: Tenant['status']
  createdAt: string
  updatedAt: string
}

const tenantOf = (t: RawTenant): Tenant => ({
  ...t,
  createdAt: at(t.createdAt),
  updatedAt: at(t.updatedAt),
})

const pageOf = <R, T>(raw: Page<R>, map: (item: R) => T): Page<T> => ({
  ...raw,
  items: raw.items.map(map),
})

/**
 * The calls platform-core has an endpoint for today (its contract is docs/openapi.yaml in that repository):
 * the tenant registry. The browser holds no token: the HttpOnly session cookie goes with each call, the BFF adds
 * the bearer token, and writes carry the CSRF header. Everything else the screens ask for stays on the mock.
 */
export function createHttpApi(
  options: HttpOptions,
): Pick<
  Api,
  | 'listTenants'
  | 'getTenant'
  | 'createTenant'
  | 'renameTenant'
  | 'suspendTenant'
  | 'activateTenant'
  | 'listTenantMembers'
  | 'listTenantAudit'
  | 'searchUsers'
> {
  const doFetch = options.fetcher ?? fetch.bind(globalThis)

  async function call<T>(
    method: string,
    path: string,
    init: { body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<T> {
    const response = await doFetch(`${options.bffBase}/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'X-XSRF-TOKEN': xsrfToken() }),
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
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
  const tenantPath = (id: string) => `/v1/tenants/${encodeURIComponent(id)}`

  return {
    async listTenants({ q, status, page, size }: TenantQuery) {
      const raw = await call<Page<Omit<TenantSummary, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `/v1/tenants${query({ q: q?.trim(), status, page, size })}`,
      )
      return pageOf(raw, (t) => ({ ...t, createdAt: at(t.createdAt) }))
    },
    async getTenant(id) {
      return tenantOf(await call<RawTenant>('GET', tenantPath(id)))
    },
    async createTenant(input, idempotencyKey) {
      return tenantOf(
        await call<RawTenant>('POST', '/v1/tenants', {
          body: input,
          headers: { 'Idempotency-Key': idempotencyKey },
        }),
      )
    },
    async renameTenant(id, name) {
      return tenantOf(await call<RawTenant>('PATCH', tenantPath(id), { body: { name } }))
    },
    async suspendTenant(id) {
      return tenantOf(await call<RawTenant>('POST', `${tenantPath(id)}/suspend`))
    },
    async activateTenant(id) {
      return tenantOf(await call<RawTenant>('POST', `${tenantPath(id)}/activate`))
    },
    async listTenantMembers(id, request) {
      const raw = await call<Page<Omit<TenantMember, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `${tenantPath(id)}/memberships${paging(request)}`,
      )
      return pageOf(raw, (m) => ({ ...m, createdAt: at(m.createdAt) }))
    },
    async listTenantAudit(id, request) {
      const raw = await call<Page<Omit<AuditEntry, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `${tenantPath(id)}/audit${paging(request)}`,
      )
      return pageOf(raw, (e) => ({ ...e, createdAt: at(e.createdAt) }))
    },
    async searchUsers(text) {
      const raw = await call<{ items: UserHit[] }>(
        'GET',
        `/v1/platform/users${query({ q: text.trim() })}`,
      )
      return raw.items
    },
  }
}
