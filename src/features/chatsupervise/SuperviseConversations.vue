<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PSelect,
  PSkeleton,
  PTable,
  PTimestamp,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { ChatConversation, ChatLifecycle } from '@/api'
import LoadError from '@/components/LoadError.vue'
import {
  useSupervisedConversationsQuery,
  useSupervisedInboxesQuery,
  useUserNamesQuery,
} from '@/queries/chatSupervise'
import { useRealtime } from '@/realtime/useRealtime'
import { chatError } from '../chat/chatErrors'
import { inboxName, stateLabel } from './supervise'
import SuperviseThread from './SuperviseThread.vue'

const props = defineProps<{ workspaceId: string }>()

const lifecycle = ref<ChatLifecycle>('OPEN')
const inboxId = ref('all')
useRealtime()
const selectedId = ref<string | null>(null)

const inboxes = useSupervisedInboxesQuery(() => props.workspaceId)
const names = useUserNamesQuery(() => props.workspaceId)
const list = useSupervisedConversationsQuery(() => props.workspaceId, {
  lifecycle,
  inboxId: () => (inboxId.value === 'all' ? undefined : inboxId.value),
})

const LIFECYCLES = [
  { label: 'Open', value: 'OPEN' },
  { label: 'Closed', value: 'CLOSED' },
]
const inboxItems = computed(() => [
  { label: 'All inboxes', value: 'all' },
  ...(inboxes.data.value ?? []).map((i) => ({ label: i.name, value: i.id })),
])
const rows = computed(() => list.data.value?.pages.flatMap((p) => p.items) ?? [])
// The open one comes from the latest list, so it follows what the server says (closed, moved).
const selected = computed(() => rows.value.find((c) => c.id === selectedId.value) ?? null)

const COLUMNS = [
  { id: 'customer', header: 'Customer' },
  { id: 'subject', header: 'Subject' },
  { id: 'inbox', header: 'Inbox' },
  { id: 'state', header: 'State' },
  { id: 'last', header: 'Last message' },
  { id: 'open', header: 'Open' },
]
const conversationOf = (row: unknown) => (row as { original: ChatConversation }).original
const customerOf = (c: ChatConversation) => c.customer?.displayName ?? 'Unknown customer'
const labelOf = (items: Array<{ label: string; value: string }>, value: string) =>
  items.find((i) => i.value === value)?.label ?? value
</script>

<template>
  <SuperviseThread
    v-if="selected"
    :workspace-id="workspaceId"
    :conversation="selected"
    :inboxes="inboxes.data.value"
    :names="names.data.value"
    @back="selectedId = null"
  />
  <template v-else>
    <div class="supervise-filters" role="group" aria-label="Filter conversations">
      <PSelect
        v-model="lifecycle"
        :items="LIFECYCLES"
        value-key="value"
        :search-input="false"
        :aria-label="`Show: ${labelOf(LIFECYCLES, lifecycle)}`"
      />
      <PSelect
        v-model="inboxId"
        :items="inboxItems"
        value-key="value"
        :search-input="false"
        :aria-label="`Inbox: ${labelOf(inboxItems, inboxId)}`"
      />
    </div>
    <LoadError
      v-if="list.isError.value"
      :message="chatError(list.error.value, 'The conversations could not be loaded.')"
      @retry="list.refetch()"
    />
    <div v-else-if="list.isPending.value" class="table-loading" role="status">
      <span class="sr-only">Loading conversations</span>
      <PSkeleton v-for="n in 4" :key="n" class="h-14 w-full" />
    </div>
    <PEmptyState
      v-else-if="rows.length === 0"
      kind="no-results"
      :title="`No ${lifecycle === 'OPEN' ? 'open' : 'closed'} conversations`"
      description="Nothing matches these filters. The list refreshes every 10 seconds."
    />
    <template v-else>
      <PTable class="bf-table" :data="rows" :columns="COLUMNS" caption="Conversations">
        <template #caption><span class="sr-only">Conversations</span></template>
        <template #customer-cell="{ row }">{{ customerOf(conversationOf(row)) }}</template>
        <template #subject-cell="{ row }">{{
          conversationOf(row).subject ?? 'No subject'
        }}</template>
        <template #inbox-cell="{ row }">
          {{ inboxName(conversationOf(row).inboxId, inboxes.data.value) }}
        </template>
        <template #state-cell="{ row }">
          <PBadge
            class="bf-badge"
            :class="{ 'bf-badge-tertiary': conversationOf(row).lifecycle === 'CLOSED' }"
            :label="stateLabel(conversationOf(row), names.data.value)"
          />
        </template>
        <template #last-cell="{ row }">
          <PTimestamp :value="conversationOf(row).lastMessageAt ?? conversationOf(row).createdAt" />
        </template>
        <template #open-cell="{ row }">
          <PButton
            color="neutral"
            variant="outline"
            label="Open"
            :aria-label="`Open ${conversationOf(row).subject ?? 'conversation'} from ${customerOf(conversationOf(row))}`"
            @click="selectedId = conversationOf(row).id"
          />
        </template>
      </PTable>
      <div v-if="list.hasNextPage.value" class="supervise-more">
        <PButton
          color="neutral"
          variant="outline"
          label="Load more"
          :loading="list.isFetchingNextPage.value"
          @click="list.fetchNextPage()"
        />
      </div>
    </template>
  </template>
</template>

<style scoped>
.supervise-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.supervise-more {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
</style>
