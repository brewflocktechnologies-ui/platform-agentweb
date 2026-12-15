/**
 * The tenant the person is working in, for the API layer. The tenant store sets it; the HTTP client reads it to
 * set `X-Tenant-ID`, and the mock reads it to answer for that tenant. Plain module state so that `src/api` need not
 * import a store (which imports `src/api`).
 */
let active: string | null = null

export const setActiveTenant = (id: string | null) => {
  active = id
}
export const getActiveTenant = (): string | null => active
