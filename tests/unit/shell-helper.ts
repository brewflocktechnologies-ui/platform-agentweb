import { vi } from 'vitest'
import { ApiError, api } from '@/api'
import type { CapabilityAccess, MyTenant, TenantRole, Workspace } from '@/api'

export const ME = 'u-alex'

export const workspace = (id: string, name = `Space ${id}`): Workspace => ({
  id,
  name,
  status: 'ACTIVE',
  createdAt: 1_000,
  organizationId: 'o-1',
})

export interface ShellFakes {
  /** The person's role in the tenant; `null`: in no tenant. */
  role?: TenantRole | null
  workspaces?: Workspace[] | ApiError
  /** What the person may do in a workspace; an `ApiError` is the server refusing the context. */
  permissions?: string[] | ApiError
  /** Whether human chat is usable; `null`: the plan has no such capability. */
  chat?: boolean | null
}

/** The server a signed-in person's shell asks first: tenants, workspaces, the workspace context and the plan. */
export function fakeShell(fakes: ShellFakes = {}) {
  const role = fakes.role === undefined ? 'OWNER' : fakes.role
  const mine: MyTenant[] = role
    ? [{ tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role }]
    : []
  const workspaces = fakes.workspaces ?? [workspace('w-1')]
  const permissions = fakes.permissions ?? ['chat.agent']
  const capabilities: CapabilityAccess[] =
    fakes.chat === null
      ? []
      : [
          {
            capability: 'HUMAN_CHAT',
            entitled: true,
            rolledOut: true,
            allowed: fakes.chat ?? true,
          },
        ]
  return {
    tenants: vi.spyOn(api, 'listMyTenants').mockResolvedValue(mine),
    workspaces: vi.spyOn(api, 'listMyWorkspaces').mockImplementation(() =>
      workspaces instanceof ApiError
        ? Promise.reject(workspaces)
        : Promise.resolve({
            items: workspaces,
            page: 0,
            size: 20,
            total: workspaces.length,
          }),
    ),
    context: vi.spyOn(api, 'getWorkspaceContext').mockImplementation((id) =>
      permissions instanceof ApiError
        ? Promise.reject(permissions)
        : Promise.resolve({
            workspaceId: id,
            organizationId: 'o-1',
            userId: ME,
            permissions,
          }),
    ),
    plan: vi.spyOn(api, 'getCapabilities').mockResolvedValue({
      plan: 'PROFESSIONAL',
      subscriptionStatus: 'ACTIVE',
      capabilities,
    }),
  }
}
