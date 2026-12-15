/** Keys of data that belongs to one tenant carry its id, so a cache entry is never read for another tenant. */
export const scoped = (tenantId: string, ...parts: unknown[]) =>
  ['tenant', tenantId, ...parts] as const

export const queryKeys = {
  mine: ['me', 'tenants'] as const,
  agents: ['agents'] as const,
  kpis: ['kpis'] as const,
  people: ['people'] as const,
  inbox: ['inbox'] as const,
  messages: (conversationId: string) => ['messages', conversationId] as const,
  notifications: ['notifications'] as const,
  // Everything below `tenants` is invalidated together when a tenant changes.
  tenants: ['tenants'] as const,
  tenantList: (query: object) => ['tenants', 'list', query] as const,
  tenant: (id: string) => ['tenants', 'detail', id] as const,
  tenantMembers: (id: string, page: number) => ['tenants', 'members', id, page] as const,
  tenantAudit: (id: string, page: number) => ['tenants', 'audit', id, page] as const,
  userSearch: (text: string) => ['users', 'search', text] as const,
}
