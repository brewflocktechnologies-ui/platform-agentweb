<script setup lang="ts">
/** Maps the inbox rows onto the design system's queue, with the filters behind a button if asked. */
import { PConversationQueue, type QueueItem } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { InboxSort } from '@/stores/ui'
import { shortAge } from '@/utils/format'
import InboxFilters from './InboxFilters.vue'
import { ROW_STATUS, type InboxRow, type WorkFilter } from './inbox'

const props = defineProps<{
  title: string
  /** How many the chosen filter holds, whatever the search box says. */
  count: number
  rows: InboxRow[]
  selectedId?: string
  emptyText: string
  counts?: Record<WorkFilter, number>
  /** For widths with no room for the filter column. */
  withFilters?: boolean
}>()
const search = defineModel<string>('search', { required: true })
const sort = defineModel<InboxSort>('sort', { required: true })
const filter = defineModel<WorkFilter>('filter', { required: true })

const items = computed<QueueItem[]>(() =>
  props.rows.map((row) => ({
    id: row.id,
    to: `/inbox/${row.id}`,
    name: row.name,
    age: shortAge(row.at),
    preview: row.subject,
    status: row.unread ? `${ROW_STATUS[row.kind]} · ${row.unread} new` : ROW_STATUS[row.kind],
    tone: row.kind === 'waiting' ? 'warning' : 'primary',
    strong: row.unread > 0,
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
