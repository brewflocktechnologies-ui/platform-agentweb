import type { HttpCore } from '../httpCore'
import type { WorkspaceContext } from './chatTypes'

/** What the signed-in person may do in a workspace; entering it needs an explicit active membership (else 403). */
export interface WorkspaceContextApi {
  getWorkspaceContext(workspaceId: string): Promise<WorkspaceContext>
}

export function createWorkspaceContextHttp(core: HttpCore): WorkspaceContextApi {
  return {
    getWorkspaceContext: (workspaceId) =>
      core.call<WorkspaceContext>(
        'GET',
        `/v1/workspaces/${encodeURIComponent(workspaceId)}/context`,
        {
          tenant: true,
        },
      ),
  }
}
