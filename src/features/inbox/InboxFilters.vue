<script setup lang="ts">
/** Maps the inbox's filters and counts onto the design system's filter column. */
import { PInboxFilters } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { FILTER_GROUPS, type WorkFilter } from './inbox'

const props = withDefaults(
  defineProps<{ counts?: Record<WorkFilter, number>; heading?: boolean }>(),
  { counts: undefined, heading: true },
)
const selected = defineModel<WorkFilter>({ required: true })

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
    @update:model-value="selected = $event as WorkFilter"
  />
</template>
