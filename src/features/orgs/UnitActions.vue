<script setup lang="ts">
import { PButton } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { UnitAction, UnitKind, UnitStatus } from '@/api'
import NameDialog from './NameDialog.vue'
import StatusBadge from './StatusBadge.vue'
import StatusDialog from './StatusDialog.vue'

/** The status and, for people who manage it, Rename / Suspend or Activate / Archive. Archived offers nothing. */
const props = defineProps<{
  unit: UnitKind
  id: string
  name: string
  status: UnitStatus
  canManage: boolean
}>()

const renaming = ref(false)
const changing = ref<UnitAction | null>(null)
const statusOpen = computed({
  get: () => changing.value !== null,
  set: (value) => {
    if (!value) changing.value = null
  },
})
const actions = computed(() => props.canManage && props.status !== 'ARCHIVED')
</script>

<template>
  <StatusBadge :status="status" />
  <template v-if="actions">
    <PButton
      color="neutral"
      variant="outline"
      label="Rename"
      :disabled="status !== 'ACTIVE'"
      @click="renaming = true"
    />
    <PButton
      v-if="status === 'ACTIVE'"
      class="bf-btn"
      color="neutral"
      variant="outline"
      label="Suspend"
      @click="changing = 'suspend'"
    />
    <PButton v-else class="bf-btn bf-btn-primary" label="Activate" @click="changing = 'activate'" />
    <PButton
      class="bf-btn"
      color="error"
      variant="outline"
      label="Archive"
      @click="changing = 'archive'"
    />
    <NameDialog
      :id="id"
      v-model:open="renaming"
      :unit="unit"
      intent="rename"
      :current-name="name"
    />
    <StatusDialog
      v-if="changing"
      :id="id"
      v-model:open="statusOpen"
      :unit="unit"
      :name="name"
      :action="changing"
    />
  </template>
</template>
