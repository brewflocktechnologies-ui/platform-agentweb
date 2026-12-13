<script setup lang="ts">
import { PSkeleton } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadError from '@/components/LoadError.vue'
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

// With no conversation in the address, open the first one in the list.
watch(
  [routeId, () => visible.value[0]?.id, () => !!selected.value],
  ([id, first, found]) => {
    if (onInbox() && first && (!id || !found)) void router.replace(`/inbox/${first}`)
  },
  { immediate: true },
)

const emptyText = computed(() => {
  if (search.value.trim()) return 'No customers match your search.'
  if (ui.inboxFilter === 'resolved-ai') {
    return 'Conversations resolved by AI are not part of the demo data.'
  }
  return 'No conversations here.'
})
</script>

<template>
  <div class="screen-page inbox-page">
    <LoadError
      v-if="inbox.isError.value"
      message="Your inbox could not be loaded."
      @retry="inbox.refetch()"
    />
    <div v-else-if="inbox.isPending.value" class="inbox-loading" role="status">
      <span class="sr-only">Loading your inbox</span>
      <PSkeleton v-for="n in 4" :key="n" class="h-20 w-full" />
    </div>
    <div v-else class="inbox-grid">
      <InboxFilters v-model="ui.inboxFilter" :counts="counts" />
      <ConversationList
        v-model:search="search"
        v-model:sort="ui.inboxSort"
        :title="filterLabel(ui.inboxFilter)"
        :count="counts?.[ui.inboxFilter] ?? 0"
        :conversations="visible"
        :selected-id="selected?.id"
        :empty-text="emptyText"
      />
      <ChatThread v-if="selected" :conversation="selected" />
      <div v-else class="thread-empty">Select a conversation.</div>
    </div>
  </div>
</template>

<style scoped>
.inbox-page {
  overflow: hidden;
  padding: 0;
}
.inbox-grid {
  display: grid;
  grid-template-columns: 220px 300px minmax(0, 1fr);
  grid-template-rows: 100%;
  height: 100%;
}
.inbox-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 28px;
}
.thread-empty {
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bf-surface);
  font-size: 13px;
  color: var(--ui-text-muted);
}
</style>
