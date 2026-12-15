<script setup lang="ts">
import { PBadge, PEmptyState, PIdentity, PSkeleton, PTable } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { ChatAgent } from '@/api'
import LoadError from '@/components/LoadError.vue'
import {
  useSupervisedAgentsQuery,
  useSupervisedInboxesQuery,
  useUserNamesQuery,
} from '@/queries/chatSupervise'
import { chatError } from '../chat/chatErrors'
import { inboxName, loadText, personName, STATUS_LABEL } from './supervise'

const props = defineProps<{ workspaceId: string; search?: string; caption: string }>()

const agents = useSupervisedAgentsQuery(() => props.workspaceId)
const inboxes = useSupervisedInboxesQuery(() => props.workspaceId)
const names = useUserNamesQuery(() => props.workspaceId)

const COLUMNS = [
  { id: 'person', header: 'Person' },
  { id: 'status', header: 'Status' },
  { id: 'load', header: 'Live load' },
  { id: 'connected', header: 'Connected' },
  { id: 'inboxes', header: 'Inboxes' },
]
const agentOf = (row: unknown) => (row as { original: ChatAgent }).original
const nameOf = (a: ChatAgent) => personName(a.userId, names.data.value)

const matches = computed(() => {
  const needle = (props.search ?? '').trim().toLowerCase()
  const all = agents.data.value ?? []
  if (!needle) return all
  return all.filter((a) =>
    [
      nameOf(a),
      names.data.value?.[a.userId]?.email ?? '',
      STATUS_LABEL[a.status],
      ...a.inboxIds.map((id) => inboxName(id, inboxes.data.value)),
    ].some((text) => text.toLowerCase().includes(needle)),
  )
})
const inboxList = (a: ChatAgent) =>
  a.inboxIds.map((id) => inboxName(id, inboxes.data.value)).join(', ') || 'None'
</script>

<template>
  <LoadError
    v-if="agents.isError.value"
    :message="chatError(agents.error.value, 'The agents could not be loaded.')"
    @retry="agents.refetch()"
  />
  <div v-else-if="agents.isPending.value" class="table-loading" role="status">
    <span class="sr-only">Loading agents</span>
    <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
  </div>
  <PEmptyState
    v-else-if="(agents.data.value ?? []).length === 0"
    kind="no-results"
    title="No agents are enrolled in this workspace"
    description="Agents are enrolled in the chat setup. Only supervisors see this list."
  />
  <PTable
    v-else
    class="bf-table"
    :data="matches"
    :columns="COLUMNS"
    :caption="caption"
    empty="No people match your search."
  >
    <template #caption
      ><span class="sr-only">{{ caption }}</span></template
    >
    <template #person-cell="{ row }">
      <PIdentity
        :name="nameOf(agentOf(row))"
        :detail="names.data.value?.[agentOf(row).userId]?.email ?? ''"
      />
    </template>
    <template #status-cell="{ row }">
      <PBadge
        class="bf-badge"
        :class="{ 'bf-badge-tertiary': agentOf(row).status !== 'AVAILABLE' }"
      >
        {{ STATUS_LABEL[agentOf(row).status] }}
      </PBadge>
    </template>
    <template #load-cell="{ row }">{{ loadText(agentOf(row)) }}</template>
    <template #connected-cell="{ row }">
      <PBadge
        class="bf-badge"
        :class="{ 'bf-badge-tertiary': !agentOf(row).connected }"
        :label="agentOf(row).connected ? 'Connected' : 'Not connected'"
      />
    </template>
    <template #inboxes-cell="{ row }">{{ inboxList(agentOf(row)) }}</template>
  </PTable>
</template>
