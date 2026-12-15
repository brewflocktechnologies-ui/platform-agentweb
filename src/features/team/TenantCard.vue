<script setup lang="ts">
import { PAlert, PBadge, PButton, PSkeleton } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import LoadError from '@/components/LoadError.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useMyTenantQuery } from '@/queries/team'
import RenameDialog from './RenameDialog.vue'
import { STATUS_LABEL } from './team'

const active = useActiveTenant()
const tenant = useMyTenantQuery()
const renaming = ref(false)
</script>

<template>
  <LoadError
    v-if="tenant.isError.value"
    message="The tenant could not be loaded."
    @retry="tenant.refetch()"
  />
  <PSkeleton v-else-if="tenant.isPending.value" class="h-20 w-full" />
  <section v-else-if="tenant.data.value" class="team-tenant" aria-label="Tenant">
    <PAlert
      v-if="tenant.data.value.status !== 'ACTIVE'"
      color="warning"
      variant="subtle"
      role="alert"
      :title="`This tenant is ${STATUS_LABEL[tenant.data.value.status].toLowerCase()}`"
      description="It cannot be renamed, and its members may be locked out, until it is active again."
    />
    <div class="team-tenant-row">
      <div>
        <h2 class="team-tenant-name">{{ tenant.data.value.name }}</h2>
        <p class="team-muted">Key {{ tenant.data.value.tenantKey }}</p>
      </div>
      <PBadge
        class="bf-badge"
        :class="{ 'bf-badge-tertiary': tenant.data.value.status !== 'ACTIVE' }"
      >
        {{ STATUS_LABEL[tenant.data.value.status] }}
      </PBadge>
      <PButton
        v-if="active.can('tenant.manage')"
        color="neutral"
        variant="outline"
        label="Rename"
        :disabled="tenant.data.value.status !== 'ACTIVE'"
        @click="renaming = true"
      />
    </div>
    <RenameDialog v-model:open="renaming" :current-name="tenant.data.value.name" />
  </section>
</template>
