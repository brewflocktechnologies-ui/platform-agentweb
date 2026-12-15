<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import type { Plan, SubscriptionStatus } from '@/api'
import { useSetSubscription } from '@/queries/plan'
import { PLAN_ITEMS, planError, planLabel, STATUS_ITEMS, statusLabel } from './plan'

const props = defineProps<{
  tenantId: string
  tenantName: string
  plan: string
  status: string
}>()
const open = defineModel<boolean>('open', { required: true })

const nextPlan = ref<Plan>('STARTER')
const nextStatus = ref<SubscriptionStatus>('ACTIVE')
const save = useSetSubscription()
const { notify } = usePlatformToast()

watch(open, (isOpen) => {
  if (!isOpen) return
  nextPlan.value = (PLAN_ITEMS.some((i) => i.value === props.plan) ? props.plan : 'STARTER') as Plan
  nextStatus.value = (
    STATUS_ITEMS.some((i) => i.value === props.status) ? props.status : 'ACTIVE'
  ) as SubscriptionStatus
})

function submit() {
  if (save.isPending.value) return
  save.mutate(
    { tenantId: props.tenantId, plan: nextPlan.value, status: nextStatus.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`${props.tenantName} is now ${planLabel(nextPlan.value)}, ${statusLabel(nextStatus.value)}`)
      },
      onError: (e) => notify({ title: 'Plan not changed', description: planError(e) }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Change plan"
    :description="`This changes what ${tenantName} can use at once: its capabilities follow the plan and status you save.`"
    submit-label="Change plan"
    :busy="save.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Plan">
      <PSelect
        v-model="nextPlan"
        :items="PLAN_ITEMS"
        value-key="value"
        :search-input="false"
        :aria-label="`Plan: ${PLAN_ITEMS.find((i) => i.value === nextPlan)?.label ?? ''}`"
      />
    </PFormField>
    <PFormField class="bf-field" label="Subscription status">
      <PSelect
        v-model="nextStatus"
        :items="STATUS_ITEMS"
        value-key="value"
        :search-input="false"
        :aria-label="`Subscription status: ${STATUS_ITEMS.find((i) => i.value === nextStatus)?.label ?? ''}`"
      />
    </PFormField>
  </PFormDialog>
</template>
