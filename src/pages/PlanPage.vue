<script setup lang="ts">
import {
  PBadge,
  PCard,
  PEmptyState,
  PPageHeader,
  PSkeleton,
  PTable,
} from '@brewflocktechnologies-ui/ui-kit'
import type { CapabilityAccess } from '@/api'
import LoadError from '@/components/LoadError.vue'
import TenantGate from '@/components/TenantGate.vue'
import SupportModeCard from '@/features/plan/SupportModeCard.vue'
import {
  capabilityLabel,
  grantsAccess,
  planLabel,
  statusLabel,
  whyNotUsable,
} from '@/features/plan/plan'
import { usePlanQuery } from '@/queries/plan'

const plan = usePlanQuery()

const COLUMNS = [
  { accessorKey: 'capability', header: 'Capability' },
  { accessorKey: 'entitled', header: 'In your plan' },
  { accessorKey: 'rolledOut', header: 'Rolled out' },
  { accessorKey: 'allowed', header: 'You can use it' },
]
const accessOf = (row: unknown) => (row as { original: CapabilityAccess }).original
const yesNo = (value: boolean) => (value ? 'Yes' : 'No')
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Plan and support"
      description="What this tenant has and how support answers."
    />
    <TenantGate>
      <LoadError
        v-if="plan.isError.value"
        message="The plan could not be loaded."
        @retry="plan.refetch()"
      />
      <div v-else-if="plan.isPending.value" class="table-loading" role="status">
        <span class="sr-only">Loading plan</span>
        <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
      </div>
      <PEmptyState
        v-else-if="plan.data.value && plan.data.value.capabilities.length === 0"
        kind="no-results"
        title="No capabilities"
        description="This tenant has no capabilities to show."
      />
      <div v-else-if="plan.data.value" class="plan-grid">
        <PCard title="Plan" description="What the subscription of this tenant is.">
          <dl class="plan-facts">
            <div>
              <dt>Plan</dt>
              <dd>
                <PBadge class="bf-badge">{{ planLabel(plan.data.value.plan) }}</PBadge>
              </dd>
            </div>
            <div>
              <dt>Subscription</dt>
              <dd>
                <PBadge
                  class="bf-badge"
                  :class="{
                    'bf-badge-tertiary': !grantsAccess(plan.data.value.subscriptionStatus),
                  }"
                >
                  {{ statusLabel(plan.data.value.subscriptionStatus) }}
                </PBadge>
              </dd>
            </div>
          </dl>
          <p v-if="!grantsAccess(plan.data.value.subscriptionStatus)" role="alert">
            The subscription is not current, so nothing below can be used. Ask your administrator.
          </p>
        </PCard>

        <SupportModeCard :capabilities="plan.data.value.capabilities" />

        <PCard class="plan-wide" title="Capabilities" description="What you can use now.">
          <PTable
            class="bf-table"
            :data="plan.data.value.capabilities"
            :columns="COLUMNS"
            caption="Capabilities"
          >
            <template #caption><span class="sr-only">Capabilities</span></template>
            <template #capability-cell="{ row }">
              {{ capabilityLabel(accessOf(row).capability) }}
            </template>
            <template #entitled-cell="{ row }">{{ yesNo(accessOf(row).entitled) }}</template>
            <template #rolledOut-cell="{ row }">{{ yesNo(accessOf(row).rolledOut) }}</template>
            <template #allowed-cell="{ row }">
              <PBadge class="bf-badge" :class="{ 'bf-badge-tertiary': !accessOf(row).allowed }">
                {{ accessOf(row).allowed ? 'Usable' : whyNotUsable(accessOf(row)) }}
              </PBadge>
            </template>
          </PTable>
        </PCard>
      </div>
    </TenantGate>
  </section>
</template>
