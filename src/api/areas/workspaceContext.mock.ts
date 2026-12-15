import { ApiError } from '../errors'
import type { MockEnv, MockWorld } from '../mock/world'
import type { WorkspaceContextApi } from './workspaceContext'

const ALL = [
  'workspace.read',
  'workspace.manage',
  'workspace.member.manage',
  'chat.configure',
  'chat.agent',
  'chat.supervise',
]

/**
 * In the mock, a tenant owner or admin is an administrator of every workspace (all chat permissions) and a plain
 * tenant member is an ordinary workspace member who can only work as an agent.
 */
export function createWorkspaceContextMock(env: MockEnv, world: MockWorld): WorkspaceContextApi {
  return {
    getWorkspaceContext: async (workspaceId) => {
      if (!workspaceId) throw new ApiError(404, 'No such workspace')
      const role = world.tenant().role
      return env.reply({
        workspaceId,
        organizationId: 'org-of-' + workspaceId,
        userId: world.me.id,
        permissions: role === 'MEMBER' ? ['workspace.read', 'chat.agent'] : ALL,
      })
    },
  }
}
