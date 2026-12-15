import { computed } from 'vue'
import { ApiError } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useMyWorkspacesQuery } from '@/queries/orgs'
import { usePlanQuery } from '@/queries/plan'
import { useWorkspaceContextQuery } from '@/queries/workspaceContext'
import { useWorkspaceStore } from '@/stores/workspace'

/**
 * Where the chat screens work: the active tenant and workspace, whether the tenant's plan includes human chat, and
 * what the person may do in that workspace (`can('chat.configure')`, `can('chat.agent')`, `can('chat.supervise')`).
 * `can` decides what to show; the server checks every call and a refusal is explained.
 */
export function useChatContext() {
  const tenant = useActiveTenant()
  const store = useWorkspaceStore()
  const workspaces = useMyWorkspacesQuery(0)
  const list = computed(() => workspaces.data.value?.items ?? [])
  const workspace = computed(() => list.value.find((w) => w.id === store.activeId))
  const context = useWorkspaceContextQuery(() => workspace.value?.id ?? null)
  const plan = usePlanQuery()
  const permissions = computed(() => new Set(context.data.value?.permissions ?? []))
  const humanChat = computed(
    () => plan.data.value?.capabilities.find((c) => c.capability === 'HUMAN_CHAT') ?? null,
  )

  return {
    tenant,
    workspaces: list,
    workspace,
    workspaceId: computed(() => workspace.value?.id ?? null),
    isPending: computed(() => workspaces.isPending.value || tenant.isPending.value),
    isError: computed(() => workspaces.isError.value),
    refetch: () => workspaces.refetch(),
    /** The person is not an active member of the chosen workspace. */
    notMember: computed(
      () => context.error.value instanceof ApiError && context.error.value.status === 403,
    ),
    contextPending: context.isPending,
    /** Human chat is in the plan and rolled out; null until the plan has loaded. */
    chatEnabled: computed(() => (humanChat.value ? humanChat.value.allowed : null)),
    can: (permission: string) => permissions.value.has(permission),
    select: (id: string | null) => store.select(id),
    ensure: (ids: string[]) => store.ensure(ids),
  }
}
