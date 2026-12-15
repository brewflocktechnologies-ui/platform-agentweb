<script setup lang="ts">
import {
  PAlert,
  PBreadcrumb,
  PButton,
  PEmptyState,
  PLink,
  PPageHeader,
  PSkeleton,
  PTable,
  PTabs,
  PTimestamp,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError, type Workspace } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import TenantGate from '@/components/TenantGate.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import MembersPanel from '@/features/orgs/MembersPanel.vue'
import NameDialog from '@/features/orgs/NameDialog.vue'
import StatusBadge from '@/features/orgs/StatusBadge.vue'
import UnitActions from '@/features/orgs/UnitActions.vue'
import { useOrganizationQuery, useWorkspacesQuery } from '@/queries/orgs'

const route = useRoute()
const router = useRouter()
const tenant = useActiveTenant()
const id = computed(() => String(route.params.id))
const organization = useOrganizationQuery(id)
const refusal = computed(() => {
  const e = organization.error.value
  return e instanceof ApiError && (e.status === 404 || e.status === 403) ? e.status : null
})

const tab = ref('workspaces')
const workspacePage = ref(0)
const workspaces = useWorkspacesQuery(id, workspacePage)
const creating = ref(false)

const canManage = computed(() => tenant.can('organization.manage'))
const canCreate = computed(
  () => tenant.can('workspace.manage') && organization.data.value?.status === 'ACTIVE',
)
const tabs = computed(() => [
  { label: 'Workspaces', value: 'workspaces' },
  ...(canManage.value ? [{ label: 'Members', value: 'members' }] : []),
])
const COLUMNS = [
  { accessorKey: 'name', header: 'Workspace' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Created' },
]
const rowOf = (row: unknown) => (row as { original: Workspace }).original
const openWorkspace = (workspaceId: string) => router.push(`/workspaces/${workspaceId}`)
</script>

<template>
  <section class="screen-page">
    <TenantGate>
      <LoadError
        v-if="organization.isError.value && !refusal"
        message="The organization could not be loaded."
        @retry="organization.refetch()"
      />
      <PEmptyState
        v-else-if="refusal"
        kind="error"
        :title="refusal === 404 ? 'No such organization' : 'You do not have access to this'"
        :description="
          refusal === 404
            ? 'It may have been removed, or the address is wrong.'
            : 'You are not a member of this organization.'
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
      <div v-else-if="organization.isPending.value" class="table-loading" role="status">
        <span class="sr-only">Loading organization</span>
        <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
      </div>
      <template v-else-if="organization.data.value">
        <PBreadcrumb
          aria-label="Path to this organization"
          :items="[
            { label: 'Organizations', to: '/organizations' },
            { label: organization.data.value.name },
          ]"
        />
        <PPageHeader
          :title="organization.data.value.name"
          description="An organization and its workspaces."
        >
          <template #actions>
            <UnitActions
              :id="organization.data.value.id"
              unit="organizations"
              :name="organization.data.value.name"
              :status="organization.data.value.status"
              :can-manage="canManage"
            />
          </template>
        </PPageHeader>
        <PAlert
          v-if="organization.data.value.status === 'ARCHIVED'"
          class="orgs-note"
          color="neutral"
          title="Archived"
          description="Archiving is final: this organization cannot be changed any more."
        />

        <PTabs v-model="tab" class="bf-tabs" :items="tabs">
          <template #content="{ item }">
            <template v-if="item.value === 'workspaces'">
              <div class="orgs-toolbar">
                <PButton
                  v-if="canCreate"
                  class="bf-btn bf-btn-primary"
                  label="New workspace"
                  @click="creating = true"
                />
              </div>
              <LoadError
                v-if="workspaces.isError.value"
                message="Workspaces could not be loaded."
                @retry="workspaces.refetch()"
              />
              <div v-else-if="workspaces.isPending.value" class="table-loading" role="status">
                <span class="sr-only">Loading workspaces</span>
                <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
              </div>
              <template v-else-if="workspaces.data.value">
                <PEmptyState
                  v-if="workspaces.data.value.total === 0"
                  kind="no-results"
                  title="No workspaces"
                  :description="
                    canCreate
                      ? 'Create the first workspace of this organization.'
                      : 'There is no workspace you can see here.'
                  "
                />
                <template v-else>
                  <PTable
                    class="bf-table"
                    :data="workspaces.data.value.items"
                    :columns="COLUMNS"
                    caption="Workspaces"
                  >
                    <template #caption><span class="sr-only">Workspaces</span></template>
                    <template #name-cell="{ row }">
                      <PLink
                        :to="`/workspaces/${rowOf(row).id}`"
                        @click.prevent="openWorkspace(rowOf(row).id)"
                      >
                        <strong>{{ rowOf(row).name }}</strong>
                      </PLink>
                    </template>
                    <template #status-cell="{ row }">
                      <StatusBadge :status="rowOf(row).status" />
                    </template>
                    <template #createdAt-cell="{ row }">
                      <PTimestamp :value="rowOf(row).createdAt" />
                    </template>
                  </PTable>
                  <PagerBar
                    v-model:page="workspacePage"
                    :size="workspaces.data.value.size"
                    :total="workspaces.data.value.total"
                    noun="workspaces"
                  />
                </template>
              </template>
            </template>
            <MembersPanel
              v-else
              :id="organization.data.value.id"
              unit="organizations"
              :editable="organization.data.value.status === 'ACTIVE'"
              :can-manage="canManage"
            />
          </template>
        </PTabs>

        <NameDialog
          v-model:open="creating"
          unit="workspaces"
          intent="create"
          :parent-id="organization.data.value.id"
          @created="openWorkspace"
        />
      </template>
    </TenantGate>
  </section>
</template>
