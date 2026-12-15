import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type UnitMember } from '@/api'
import type { InboxPatch, NewInboxInput, NewSiteInput, SitePatch } from '@/api/areas/chatSetup'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { scoped } from './keys'

/** Every key is `scoped(tenant, 'chatsetup', workspace, ...)`, so one invalidation covers a workspace's setup. */
function useScope(workspaceId: MaybeRefOrGetter<string>) {
  const active = useActiveTenant()
  const ws = () => toValue(workspaceId)
  return {
    key: (...parts: unknown[]) =>
      computed(() => scoped(active.id.value ?? '', 'chatsetup', ws(), ...parts)),
    enabled: computed(() => active.hasTenant.value && !!ws()),
    ws,
    root: () => scoped(active.id.value ?? '', 'chatsetup', ws()),
  }
}

export function useInboxesQuery(workspaceId: MaybeRefOrGetter<string>) {
  const s = useScope(workspaceId)
  return useQuery({
    queryKey: s.key('inboxes'),
    queryFn: () => api.listInboxes(s.ws()),
    enabled: s.enabled,
  })
}

export function useSitesQuery(workspaceId: MaybeRefOrGetter<string>) {
  const s = useScope(workspaceId)
  return useQuery({
    queryKey: s.key('sites'),
    queryFn: () => api.listSites(s.ws()),
    enabled: s.enabled,
  })
}

export function useChatAgentsQuery(workspaceId: MaybeRefOrGetter<string>) {
  const s = useScope(workspaceId)
  return useQuery({
    queryKey: s.key('agents'),
    queryFn: () => api.listChatAgents(s.ws()),
    enabled: s.enabled,
  })
}

/** The workspace's active members: who can be enrolled, and the names of those who are (first 100). */
export function useWorkspacePeopleQuery(workspaceId: MaybeRefOrGetter<string>) {
  const s = useScope(workspaceId)
  return useQuery({
    queryKey: s.key('people'),
    queryFn: async (): Promise<UnitMember[]> =>
      (await api.listUnitMembers('workspaces', s.ws(), { page: 0, size: 100 })).items.filter(
        (m) => m.status === 'ACTIVE',
      ),
    enabled: s.enabled,
  })
}

/** Every change leaves everything of the workspace's setup stale. */
function useSetupChange<V, R>(
  workspaceId: MaybeRefOrGetter<string>,
  change: (ws: string, variables: V) => Promise<R>,
) {
  const client = useQueryClient()
  const s = useScope(workspaceId)
  return useMutation({
    mutationFn: (variables: V) => change(s.ws(), variables),
    onSettled: () => client.invalidateQueries({ queryKey: s.root() }),
  })
}

type W = MaybeRefOrGetter<string>
export const useCreateInbox = (w: W) =>
  useSetupChange(w, (ws, input: NewInboxInput) => api.createInbox(ws, input))
export const useUpdateInbox = (w: W) =>
  useSetupChange(w, (ws, v: { id: string; patch: InboxPatch }) =>
    api.updateInbox(ws, v.id, v.patch),
  )
export const useCreateSite = (w: W) =>
  useSetupChange(w, (ws, input: NewSiteInput) => api.createSite(ws, input))
export const useUpdateSite = (w: W) =>
  useSetupChange(w, (ws, v: { id: string; patch: SitePatch }) => api.updateSite(ws, v.id, v.patch))
export const useEnrolAgent = (w: W) =>
  useSetupChange(w, (ws, v: { userId: string; maxConcurrent: number }) =>
    api.enrolAgent(ws, v.userId, v.maxConcurrent),
  )
export const useSetAgentInbox = (w: W) =>
  useSetupChange(w, (ws, v: { inboxId: string; userId: string; enabled: boolean }) =>
    api.setAgentInbox(ws, v.inboxId, v.userId, v.enabled),
  )
