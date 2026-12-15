<script setup lang="ts">
import {
  PButton,
  PConnectionBanner,
  PEmptyState,
  PSkeleton,
  PThreePaneLayout,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadError from '@/components/LoadError.vue'
import { useIsNarrow } from '@/composables/useIsNarrow'
import AgentStatus from '@/features/chatwork/AgentStatus.vue'
import OfferCards from '@/features/chatwork/OfferCards.vue'
import WaitingPanel from '@/features/chatwork/WaitingPanel.vue'
import {
  isNotEnrolled,
  useAgentHeartbeat,
  useConversationQuery,
  useInboxesQuery,
  useMyAgentQuery,
  useMyConversationsQuery,
  useOffersQuery,
  useWaitingQuery,
} from '@/queries/chatWork'
import { useUiStore } from '@/stores/ui'
import ChatThread from './ChatThread.vue'
import ConversationList from './ConversationList.vue'
import InboxFilters from './InboxFilters.vue'
import { useRealtime } from '@/realtime/useRealtime'
import { buildRows, filterCounts, filterLabel, listRows, type WorkFilter } from './inbox'

const props = defineProps<{ workspaceId: string }>()
const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const ws = () => props.workspaceId

const agent = useMyAgentQuery(ws)
const notEnrolled = computed(() => isNotEnrolled(agent.error.value))
const enrolled = computed(() => !!agent.data.value)
const meId = computed(() => agent.data.value?.userId ?? '')
useAgentHeartbeat(enrolled)
useRealtime(enrolled)

const offers = useOffersQuery(ws, enrolled)
const mine = useMyConversationsQuery(ws, enrolled)
const inboxes = useInboxesQuery(ws)
const waiting = useWaitingQuery(ws, () => agent.data.value?.inboxIds ?? [])

// Narrow: one pane at a time. Compact: list and thread, with the filters behind a button.
const narrow = useIsNarrow()
const compact = useIsNarrow('(max-width: 1179px)')
const filter = ref<WorkFilter>('open')
const search = ref('')

const loaded = computed(
  () =>
    !!mine.data.value && (waiting.data.value !== undefined || !agent.data.value?.inboxIds.length),
)
const rows = computed(() => buildRows(mine.data.value ?? [], waiting.data.value ?? []))
const counts = computed(() => filterCounts(rows.value))
const visible = computed(() =>
  listRows(rows.value, { filter: filter.value, sort: ui.inboxSort, search: search.value }),
)

const onInbox = () => route.path === '/inbox' || route.path.startsWith('/inbox/')
const routeId = ref<string>()
watch(
  () => route.params.id,
  (id) => {
    if (onInbox()) routeId.value = typeof id === 'string' && id ? id : undefined
  },
  { immediate: true },
)

const row = computed(() => rows.value.find((r) => r.id === routeId.value))
// An address in neither list (just closed, or transferred away) is read from the server.
const detail = useConversationQuery(ws, routeId, () => loaded.value && !row.value)
const conversation = computed(() => {
  if (row.value?.conversation) return row.value.conversation
  const d = detail.data.value
  return d && !row.value && (d.assignedAgentUserId === meId.value || d.lifecycle === 'CLOSED')
    ? d
    : undefined
})
const entry = computed(() => row.value?.entry)
const resolved = computed(() => !!conversation.value || !!entry.value)
const unknown = computed(
  () => !!routeId.value && loaded.value && !row.value && detail.isError.value,
)
const inboxName = (id: string) => inboxes.data.value?.find((i) => i.id === id)?.name ?? 'an inbox'

// Side by side, an address with no conversation opens the first in the list. On a small screen
// it shows the list itself.
watch(
  [routeId, () => visible.value[0]?.id, resolved, unknown, loaded, narrow],
  ([id, first, found, gone, ready, small]) => {
    if (!onInbox() || !ready || found) return
    if (!id || gone) {
      if (!small && first && first !== id) void router.replace(`/inbox/${first}`)
      else if (id) void router.replace('/inbox')
    }
  },
  { immediate: true },
)

// One pane at a time: keep keyboard focus with the pane that replaced the other.
const root = useTemplateRef<HTMLDivElement>('root')
watch(routeId, async (id, previous) => {
  if (!narrow.value) return
  await nextTick()
  const target = id ? '.thread-back' : previous && `a[href="/inbox/${previous}"]`
  if (target) root.value?.querySelector<HTMLElement>(target)?.focus()
})

const emptyText = computed(() => {
  if (search.value.trim()) return 'No customers match your search.'
  return {
    open: 'Nothing open right now.',
    mine: 'You have no open conversations.',
    waiting: 'No one is waiting.',
    closed: 'You have not closed any conversations.',
  }[filter.value]
})

const pollers = computed(() => [agent, offers, mine, waiting])
const connection = computed(() => {
  const failing = pollers.value.filter((q) => !(q === agent && notEnrolled.value))
  if (failing.some((q) => q.isError.value)) return 'offline' as const
  if (failing.some((q) => q.failureCount.value > 0)) return 'reconnecting' as const
  return 'live' as const
})
const firstLoadFailed = computed(
  () =>
    (mine.isError.value && !mine.data.value) ||
    (agent.isError.value && !notEnrolled.value && !agent.data.value),
)
</script>

<template>
  <div ref="root" class="inbox-work">
    <div v-if="agent.isPending.value" class="inbox-loading" role="status">
      <span class="sr-only">Loading your inbox</span>
      <PSkeleton v-for="n in 4" :key="n" class="h-20 w-full" />
    </div>
    <PEmptyState
      v-else-if="notEnrolled"
      kind="no-results"
      title="You are not an agent of this workspace"
      description="Ask an administrator to enrol you, then reload."
    />
    <LoadError
      v-else-if="firstLoadFailed"
      message="Your inbox could not be loaded."
      @retry="[agent.refetch(), mine.refetch()]"
    />
    <template v-else-if="agent.data.value">
      <PConnectionBanner :state="connection" />
      <div class="inbox-bar">
        <AgentStatus :workspace-id="workspaceId" :agent="agent.data.value" />
      </div>
      <OfferCards :workspace-id="workspaceId" :offers="offers.data.value ?? []" />
      <div v-if="!loaded" class="inbox-loading" role="status">
        <span class="sr-only">Loading your conversations</span>
        <PSkeleton v-for="n in 3" :key="n" class="h-20 w-full" />
      </div>
      <PThreePaneLayout
        v-else
        class="inbox-layout"
        :single="narrow ? (resolved ? 'thread' : 'list') : undefined"
      >
        <template v-if="!compact" #filters>
          <InboxFilters v-model="filter" :counts="counts" />
        </template>
        <template #list>
          <ConversationList
            v-model:search="search"
            v-model:sort="ui.inboxSort"
            v-model:filter="filter"
            :title="filterLabel(filter)"
            :count="counts[filter]"
            :rows="visible"
            :selected-id="row?.id"
            :empty-text="emptyText"
            :counts="counts"
            :with-filters="compact"
          />
        </template>
        <template v-if="resolved" #thread>
          <WaitingPanel
            v-if="entry"
            :key="entry.id"
            :workspace-id="workspaceId"
            :entry="entry"
            :inbox-name="inboxName(entry.inboxId)"
          />
          <ChatThread
            v-else-if="conversation"
            :key="conversation.id"
            :workspace-id="workspaceId"
            :conversation="conversation"
            :inboxes="inboxes.data.value ?? []"
            :me-id="meId"
            @gone="router.replace('/inbox')"
          >
            <template v-if="narrow" #back>
              <PButton
                class="bf-icon-btn thread-back"
                color="neutral"
                variant="ghost"
                to="/inbox"
                aria-label="Back to conversations"
              >
                ←
              </PButton>
            </template>
          </ChatThread>
        </template>
      </PThreePaneLayout>
    </template>
  </div>
</template>

<style scoped>
.inbox-work {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.inbox-bar {
  padding: 8px 16px;
  border-bottom: 1px solid var(--ui-border);
}
.inbox-layout {
  flex: 1;
  min-height: 0;
}
.inbox-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 28px;
}
</style>
