<script setup lang="ts">
/** The inbox's heading and filters, for widths with no room for the filter column. */
import { PButton, PPopover } from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import type { InboxFilter } from '@/stores/ui'
import InboxFilters from './InboxFilters.vue'

defineProps<{ counts?: Record<InboxFilter, number> }>()
const filter = defineModel<InboxFilter>({ required: true })

const open = ref(false)
watch(filter, () => (open.value = false))
</script>

<template>
  <div class="inbox-header">
    <h1>Inbox</h1>
    <PPopover v-model:open="open" :content="{ align: 'end' }">
      <PButton class="bf-btn bf-btn-outline bf-btn-md" color="neutral" variant="outline">
        Filters
      </PButton>
      <template #content>
        <div class="bf-popover header-filters">
          <InboxFilters v-model="filter" :counts="counts" :heading="false" />
        </div>
      </template>
    </PPopover>
  </div>
</template>

<style scoped>
.inbox-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.inbox-header h1 {
  font-size: 18px;
  font-weight: 700;
}
.header-filters {
  width: 240px;
  overflow: hidden;
  border-radius: 16px;
}
</style>
