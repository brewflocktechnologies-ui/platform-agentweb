<script setup lang="ts">
import { PSelect } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useTenantStore } from '@/stores/tenant'

const store = useTenantStore()
const tenant = useActiveTenant()
const items = computed(() =>
  tenant.tenants.value.map((t) => ({ label: t.name, value: t.tenantId })),
)
const selected = computed({
  get: () => tenant.id.value ?? undefined,
  set: (id) => store.select(id ?? null),
})
</script>

<template>
  <PSelect
    v-if="items.length > 0"
    v-model="selected"
    class="tenant-switcher"
    :items="items"
    value-key="value"
    :aria-label="`Tenant: ${tenant.current.value?.name ?? ''}`"
  />
</template>
