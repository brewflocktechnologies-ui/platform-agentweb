<script setup lang="ts">
import { PBadge, PButton, PSkeleton } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import LoadError from '@/components/LoadError.vue'
import { useSubscriptionQuery } from '@/queries/plan'
import ChangePlanDialog from './ChangePlanDialog.vue'
import { capabilityLabel, grantsAccess, planLabel, statusLabel } from './plan'

const props = defineProps<{ tenantId: string; tenantName: string }>()
const subscription = useSubscriptionQuery(() => props.tenantId)
const changing = ref(false)
</script>

<template>
  <LoadError
    v-if="subscription.isError.value"
    message="The plan could not be loaded."
    @retry="subscription.refetch()"
  />
  <div v-else-if="subscription.isPending.value" class="table-loading" role="status">
    <span class="sr-only">Loading plan</span>
    <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
  </div>
  <div v-else-if="subscription.data.value" class="plan-panel">
    <dl class="plan-facts">
      <div>
        <dt>Plan</dt>
        <dd>
          <PBadge class="bf-badge">{{ planLabel(subscription.data.value.plan) }}</PBadge>
        </dd>
      </div>
      <div>
        <dt>Subscription</dt>
        <dd>
          <PBadge
            class="bf-badge"
            :class="{ 'bf-badge-tertiary': !grantsAccess(subscription.data.value.status) }"
          >
            {{ statusLabel(subscription.data.value.status) }}
          </PBadge>
        </dd>
      </div>
      <div>
        <dt>Capabilities</dt>
        <dd>
          {{
            subscription.data.value.capabilities.length > 0
              ? subscription.data.value.capabilities.map(capabilityLabel).join(', ')
              : 'None: the subscription is not current'
          }}
        </dd>
      </div>
    </dl>
    <div>
      <PButton
        class="bf-btn bf-btn-primary"
        label="Change plan"
        @click="changing = true"
      />
    </div>
    <ChangePlanDialog
      v-model:open="changing"
      :tenant-id="tenantId"
      :tenant-name="tenantName"
      :plan="subscription.data.value.plan"
      :status="subscription.data.value.status"
    />
  </div>
</template>
