<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PIdentity,
  PSkeleton,
  PSwitch,
  PTable,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { ChatAgent, ChatInbox } from '@/api'
import LoadError from '@/components/LoadError.vue'
import {
  useChatAgentsQuery,
  useInboxesQuery,
  useSetAgentInbox,
  useWorkspacePeopleQuery,
} from '@/queries/chatSetup'
import { personOf, setupError, type Person } from './chatsetup'
import EnrolDialog from './EnrolDialog.vue'

const props = defineProps<{ workspaceId: string }>()
const agents = useChatAgentsQuery(() => props.workspaceId)
const inboxes = useInboxesQuery(() => props.workspaceId)
const people = useWorkspacePeopleQuery(() => props.workspaceId)
const setInbox = useSetAgentInbox(() => props.workspaceId)
const { notify } = usePlatformToast()

const COLUMNS = [
  { accessorKey: 'userId', header: 'Agent' },
  { accessorKey: 'maxConcurrent', header: 'Capacity' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'connected', header: 'Connection' },
  { id: 'inboxes', header: 'Inboxes' },
  { id: 'actions', header: 'Actions' },
]
const STATUS: Record<ChatAgent['status'], string> = {
  AVAILABLE: 'Available',
  BUSY: 'Busy',
  AWAY: 'Away',
  BREAK: 'On a break',
  OFFLINE: 'Offline',
}
const agentOf = (row: unknown) => (row as { original: ChatAgent }).original

const names = computed(() => {
  const map = new Map<string, Person>()
  for (const m of people.data.value ?? [])
    map.set(m.userId, { name: m.displayName ?? m.email ?? m.userId, email: m.email })
  return map
})
const nameOf = (userId: string) => personOf(names.value, userId).name
const candidates = computed(() => {
  const enrolled = new Set((agents.data.value ?? []).map((a) => a.userId))
  return (people.data.value ?? [])
    .filter((m) => !enrolled.has(m.userId))
    .map((m) => ({ userId: m.userId, name: m.displayName ?? m.email ?? m.userId }))
})

const enrolling = ref(false)
const changing = ref<ChatAgent | null>(null)
const changeOpen = computed({
  get: () => changing.value !== null,
  set: (value) => {
    if (!value) changing.value = null
  },
})
const changeAgent = computed(() =>
  changing.value
    ? {
        userId: changing.value.userId,
        name: nameOf(changing.value.userId),
        maxConcurrent: changing.value.maxConcurrent,
      }
    : undefined,
)

function toggle(agent: ChatAgent, inbox: ChatInbox, enabled: boolean) {
  setInbox.mutate(
    { inboxId: inbox.id, userId: agent.userId, enabled },
    {
      onSuccess: () =>
        announce(`${nameOf(agent.userId)} ${enabled ? 'added to' : 'removed from'} ${inbox.name}`),
      onError: (e) => notify({ title: 'Not changed', description: setupError(e) }),
    },
  )
}
function retry() {
  void agents.refetch()
  void inboxes.refetch()
  void people.refetch()
}
</script>

<template>
  <div class="chatsetup-toolbar">
    <PButton class="bf-btn bf-btn-primary" label="Enrol agent" @click="enrolling = true" />
  </div>
  <LoadError
    v-if="agents.isError.value || inboxes.isError.value || people.isError.value"
    message="The agents could not be loaded."
    @retry="retry"
  />
  <div
    v-else-if="agents.isPending.value || inboxes.isPending.value || people.isPending.value"
    class="table-loading"
    role="status"
  >
    <span class="sr-only">Loading the agents</span>
    <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
  </div>
  <template v-else-if="agents.data.value && inboxes.data.value">
    <PEmptyState
      v-if="agents.data.value.length === 0"
      kind="no-results"
      title="No agents yet"
      description="Enrol workspace members so conversations can be offered to them."
    />
    <PTable v-else class="bf-table" :data="agents.data.value" :columns="COLUMNS" caption="Agents">
      <template #caption><span class="sr-only">Agents</span></template>
      <template #userId-cell="{ row }">
        <PIdentity
          :name="nameOf(agentOf(row).userId)"
          :detail="personOf(names, agentOf(row).userId).email ?? ''"
        />
      </template>
      <template #maxConcurrent-cell="{ row }">
        {{ agentOf(row).maxConcurrent }}
        <span class="team-muted">({{ agentOf(row).activeCount }} active)</span>
      </template>
      <template #status-cell="{ row }">{{ STATUS[agentOf(row).status] }}</template>
      <template #connected-cell="{ row }">
        <PBadge
          class="bf-badge"
          :class="{ 'bf-badge-tertiary': !agentOf(row).connected }"
          :label="agentOf(row).connected ? 'Connected' : 'Not connected'"
        />
      </template>
      <template #inboxes-cell="{ row }">
        <span class="chatsetup-switches">
          <PSwitch
            v-for="inbox in inboxes.data.value"
            :key="inbox.id"
            :model-value="agentOf(row).inboxIds.includes(inbox.id)"
            :label="inbox.name"
            :aria-label="`${inbox.name} for ${nameOf(agentOf(row).userId)}`"
            :disabled="
              setInbox.isPending.value ||
              (inbox.status !== 'ACTIVE' && !agentOf(row).inboxIds.includes(inbox.id))
            "
            @update:model-value="(v: boolean) => toggle(agentOf(row), inbox, v)"
          />
        </span>
      </template>
      <template #actions-cell="{ row }">
        <PButton
          color="neutral"
          variant="outline"
          label="Capacity"
          :aria-label="`Change capacity of ${nameOf(agentOf(row).userId)}`"
          @click="changing = agentOf(row)"
        />
      </template>
    </PTable>
  </template>
  <EnrolDialog v-model:open="enrolling" :workspace-id="workspaceId" :candidates="candidates" />
  <EnrolDialog
    v-if="changeAgent"
    v-model:open="changeOpen"
    :workspace-id="workspaceId"
    :candidates="[]"
    :agent="changeAgent"
  />
</template>

<style scoped>
.chatsetup-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 0.75rem;
}
.chatsetup-switches {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
