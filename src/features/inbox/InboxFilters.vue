<script setup lang="ts">
import { PButton } from '@brewflocktechnologies-ui/ui-kit'
import type { InboxFilter } from '@/stores/ui'
import { FILTER_GROUPS } from './inbox'

withDefaults(defineProps<{ counts?: Record<InboxFilter, number>; heading?: boolean }>(), {
  counts: undefined,
  heading: true,
})
const selected = defineModel<InboxFilter>({ required: true })
</script>

<template>
  <div class="inbox-filters">
    <h1 v-if="heading">Inbox</h1>
    <div
      v-for="(group, index) in FILTER_GROUPS"
      :key="index"
      role="group"
      :aria-label="group.label ?? 'Conversations'"
    >
      <p v-if="group.label" class="group-label" aria-hidden="true">{{ group.label }}</p>
      <PButton
        v-for="row in group.rows"
        :key="row.id"
        class="filter-row"
        :class="{ active: selected === row.id }"
        color="neutral"
        variant="ghost"
        :aria-pressed="selected === row.id"
        @click="selected = row.id"
      >
        <span>{{ row.label }}</span>
        <component :is="row.strong ? 'strong' : 'span'">{{ counts?.[row.id] ?? '' }}</component>
      </PButton>
    </div>
  </div>
</template>

<style scoped>
.inbox-filters {
  min-height: 0;
  overflow-y: auto;
  padding: 18px 12px;
  border-right: 1px solid var(--ui-border);
  background: var(--ui-bg-muted);
}
h1 {
  padding: 0 8px 12px;
  font-size: 16px;
  font-weight: 700;
}
.group-label {
  padding: 14px 8px 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--ui-text-muted);
}
.filter-row {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 400;
  line-height: normal;
  cursor: pointer;
  transition: background-color 0.18s;
}
.filter-row:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text);
}
.filter-row strong {
  font-weight: 700;
}
.filter-row.active {
  background: var(--bf-primary-container);
  color: var(--bf-on-primary-container);
  font-weight: 600;
}
</style>
