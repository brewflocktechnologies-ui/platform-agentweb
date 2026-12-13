<script setup lang="ts">
/** Maps the inbox's filters and counts onto the design system's filter column. */
import { PInboxFilters } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { InboxFilter } from '@/stores/ui'
import { FILTER_GROUPS } from './inbox'

const props = withDefaults(
  defineProps<{ counts?: Record<InboxFilter, number>; heading?: boolean }>(),
  { counts: undefined, heading: true },
)
const selected = defineModel<InboxFilter>({ required: true })

const groups = computed(() =>
  FILTER_GROUPS.map((group) => ({
    label: group.label,
    rows: group.rows.map((row) => ({ ...row, count: props.counts?.[row.id] })),
  })),
)
</script>

<template>
  <PInboxFilters
    :model-value="selected"
    :groups="groups"
    :heading="heading ? 'Inbox' : undefined"
    @update:model-value="selected = $event as InboxFilter"
  />
</template>
