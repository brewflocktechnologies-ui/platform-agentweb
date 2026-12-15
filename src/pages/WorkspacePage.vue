<script setup lang="ts">
import {
  PAlert,
  PBreadcrumb,
  PButton,
  PEmptyState,
  PPageHeader,
  PSkeleton,
  PTabs,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ApiError } from '@/api'
import LoadError from '@/components/LoadError.vue'
import TenantGate from '@/components/TenantGate.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import MembersPanel from '@/features/orgs/MembersPanel.vue'
import UnitActions from '@/features/orgs/UnitActions.vue'
import { useOrganizationQuery, useWorkspaceQuery } from '@/queries/orgs'

const route = useRoute()
const tenant = useActiveTenant()
const id = computed(() => String(route.params.id))
const workspace = useWorkspaceQuery(id)
const organization = useOrganizationQuery(() => workspace.data.value?.organizationId ?? '')
const refusal = computed(() => {
  const e = workspace.error.value
  return e instanceof ApiError && (e.status === 404 || e.status === 403) ? e.status : null
})

const tab = ref('overview')
const canManage = computed(() => tenant.can('workspace.manage'))
const tabs = computed(() => [
  { label: 'Overview', value: 'overview' },
  ...(canManage.value ? [{ label: 'Members', value: 'members' }] : []),
])
const parentOpen = computed(() => organization.data.value?.status !== 'ARCHIVED')
</script>

<template>
  <section class="screen-page">
    <TenantGate>
      <LoadError
        v-if="workspace.isError.value && !refusal"
        message="The workspace could not be loaded."
        @retry="workspace.refetch()"
      />
      <PEmptyState
        v-else-if="refusal"
        kind="error"
        :title="refusal === 404 ? 'No such workspace' : 'You do not have access to this'"
        :description="
          refusal === 404
            ? 'It may have been removed, or the address is wrong.'
            : 'You are not a member of this workspace.'
        "
        role="alert"
      >
        <template #actions>
          <PButton
            to="/organizations"
            color="neutral"
            variant="outline"
            label="Back to organizations"
          />
        </template>
      </PEmptyState>
      <div v-else-if="workspace.isPending.value" class="table-loading" role="status">
        <span class="sr-only">Loading workspace</span>
        <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
      </div>
      <template v-else-if="workspace.data.value">
        <PBreadcrumb
          aria-label="Path to this workspace"
          :items="[
            { label: 'Organizations', to: '/organizations' },
            {
              label: organization.data.value?.name ?? 'Organization',
              to: `/organizations/${workspace.data.value.organizationId}`,
            },
            { label: workspace.data.value.name },
          ]"
        />
        <PPageHeader :title="workspace.data.value.name" description="A workspace and its members.">
          <template #actions>
            <UnitActions
              :id="workspace.data.value.id"
              unit="workspaces"
              :name="workspace.data.value.name"
              :status="workspace.data.value.status"
              :can-manage="canManage"
            />
          </template>
        </PPageHeader>
        <PAlert
          v-if="workspace.data.value.status === 'ARCHIVED'"
          class="orgs-note"
          color="neutral"
          title="Archived"
          description="Archiving is final: this workspace cannot be changed any more."
        />

        <PTabs v-model="tab" class="bf-tabs" :items="tabs">
          <template #content="{ item }">
            <MembersPanel
              v-if="item.value === 'members'"
              :id="workspace.data.value.id"
              unit="workspaces"
              :organization-id="workspace.data.value.organizationId"
              :editable="workspace.data.value.status === 'ACTIVE' && parentOpen"
              :can-manage="canManage"
            />
            <p v-else>
              This workspace belongs to
              <RouterLink :to="`/organizations/${workspace.data.value.organizationId}`">{{
                organization.data.value?.name ?? 'its organization'
              }}</RouterLink>.
            </p>
          </template>
        </PTabs>
      </template>
    </TenantGate>
  </section>
</template>
