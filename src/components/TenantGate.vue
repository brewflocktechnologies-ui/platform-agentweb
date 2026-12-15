<script setup lang="ts">
import { PEmptyState, PSkeleton } from '@brewflocktechnologies-ui/ui-kit'
import type { Permission } from '@/api/permissions'
import LoadError from '@/components/LoadError.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'

const props = defineProps<{ permission?: Permission }>()
const tenant = useActiveTenant()
</script>

<template>
  <LoadError
    v-if="tenant.isError.value"
    message="Your tenants could not be loaded."
    @retry="tenant.refetch()"
  />
  <div v-else-if="tenant.isPending.value" class="table-loading" role="status">
    <span class="sr-only">Loading your tenants</span>
    <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
  </div>
  <PEmptyState
    v-else-if="!tenant.hasTenant.value"
    kind="no-results"
    title="You are not a member of any tenant"
    description="Ask a tenant owner to add you, then reload."
  />
  <PEmptyState
    v-else-if="props.permission && !tenant.can(props.permission)"
    kind="no-results"
    title="You do not have access to this"
    description="Your role in this tenant does not allow it."
  />
  <slot v-else :tenant-id="tenant.id.value!" :role="tenant.role.value!" />
</template>
