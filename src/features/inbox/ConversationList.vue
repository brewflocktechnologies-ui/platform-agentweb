<script setup lang="ts">
/** Maps conversations onto the design system's queue, with the filters behind a button if asked. */
import { PConversationQueue, type QueueItem } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { Conversation } from '@/api'
import type { InboxFilter, InboxSort } from '@/stores/ui'
import { shortAge } from '@/utils/format'
import InboxFilters from './InboxFilters.vue'
import { STATE_LABEL } from './inbox'

const props = defineProps<{
  title: string
  /** How many the chosen filter holds, whatever the search box says. */
  count: number
  conversations: Conversation[]
  selectedId?: string
  emptyText: string
  counts?: Record<InboxFilter, number>
  /** For widths with no room for the filter column. */
  withFilters?: boolean
}>()
const search = defineModel<string>('search', { required: true })
const sort = defineModel<InboxSort>('sort', { required: true })
const filter = defineModel<InboxFilter>('filter', { required: true })

const items = computed<QueueItem[]>(() =>
  props.conversations.map((conversation) => ({
    id: conversation.id,
    to: `/inbox/${conversation.id}`,
    name: conversation.customer,
    age: shortAge(conversation.lastAt),
    preview: conversation.preview,
    status: STATE_LABEL[conversation.state],
    tone: conversation.state === 'waiting' ? 'warning' : 'primary',
    strong: conversation.state === 'ai',
  })),
)
</script>

<template>
  <PConversationQueue
    v-model:search="search"
    v-model:sort="sort"
    heading="Inbox"
    :title="title"
    :count="count"
    :items="items"
    :selected-id="selectedId"
    :empty-text="emptyText"
  >
    <template v-if="withFilters" #filters="{ close }">
      <InboxFilters
        v-model="filter"
        :counts="counts"
        :heading="false"
        @update:model-value="close"
      />
    </template>
  </PConversationQueue>
</template>
