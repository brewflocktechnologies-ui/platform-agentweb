<script setup lang="ts">
import { PButton, PSkeleton, PThreePaneLayout } from '@brewflocktechnologies-ui/ui-kit'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadError from '@/components/LoadError.vue'
import { useIsNarrow } from '@/composables/useIsNarrow'
import ChatThread from '@/features/inbox/ChatThread.vue'
import ConversationList from '@/features/inbox/ConversationList.vue'
import InboxFilters from '@/features/inbox/InboxFilters.vue'
import { filterCounts, filterLabel, listConversations } from '@/features/inbox/inbox'
import { useInboxQuery } from '@/queries/inbox'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const ui = useUiStore()
const inbox = useInboxQuery()

// Narrow: one pane at a time. Compact: list and thread, with the filters behind a button.
const narrow = useIsNarrow()
const compact = useIsNarrow('(max-width: 1179px)')
const search = ref('')
const userId = computed(() => session.user?.id ?? '')

// The route changes before this page has faded out, so only follow it while it points here.
const onInbox = () => route.path === '/inbox' || route.path.startsWith('/inbox/')
const routeId = ref<string>()
watch(
  () => route.params.id,
  (id) => {
    if (onInbox()) routeId.value = typeof id === 'string' && id ? id : undefined
  },
  { immediate: true },
)

const counts = computed(() =>
  inbox.data.value ? filterCounts(inbox.data.value, userId.value) : undefined,
)
const visible = computed(() =>
  listConversations(inbox.data.value?.conversations ?? [], {
    userId: userId.value,
    filter: ui.inboxFilter,
    sort: ui.inboxSort,
    search: search.value,
  }),
)
const selected = computed(() => inbox.data.value?.conversations.find((c) => c.id === routeId.value))

// Side by side, an address with no conversation opens the first in the list. On a small screen
// it shows the list itself.
watch(
  [routeId, () => visible.value[0]?.id, () => !!selected.value, () => !!inbox.data.value, narrow],
  ([id, first, found, loaded, small]) => {
    if (!onInbox() || !loaded || found) return
    if (!small && first) void router.replace(`/inbox/${first}`)
    else if (small && id) void router.replace('/inbox')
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
  if (ui.inboxFilter === 'resolved-ai') {
    return 'Conversations resolved by AI are not part of the demo data.'
  }
  return 'No conversations here.'
})
</script>

<template>
  <div ref="root" class="screen-page inbox-page">
    <LoadError
      v-if="inbox.isError.value"
      message="Your inbox could not be loaded."
      @retry="inbox.refetch()"
    />
    <div v-else-if="inbox.isPending.value" class="inbox-loading" role="status">
      <span class="sr-only">Loading your inbox</span>
      <PSkeleton v-for="n in 4" :key="n" class="h-20 w-full" />
    </div>
    <PThreePaneLayout v-else :single="narrow ? (selected ? 'thread' : 'list') : undefined">
      <template v-if="!compact" #filters>
        <InboxFilters v-model="ui.inboxFilter" :counts="counts" />
      </template>
      <template #list>
        <ConversationList
          v-model:search="search"
          v-model:sort="ui.inboxSort"
          v-model:filter="ui.inboxFilter"
          :title="filterLabel(ui.inboxFilter)"
          :count="counts?.[ui.inboxFilter] ?? 0"
          :conversations="visible"
          :selected-id="selected?.id"
          :empty-text="emptyText"
          :counts="counts"
          :with-filters="compact"
        />
      </template>
      <template v-if="selected" #thread>
        <ChatThread :conversation="selected">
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
  </div>
</template>

<style scoped>
.inbox-page {
  overflow: hidden;
  padding: 0;
}
.inbox-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 28px;
}
</style>
