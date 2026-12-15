<script setup lang="ts">
import {
  PButton,
  PEmptyState,
  PLink,
  PPageHeader,
  PSkeleton,
  PTable,
  PTabs,
  PTimestamp,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Organization, Workspace } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import TenantGate from '@/components/TenantGate.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import NameDialog from '@/features/orgs/NameDialog.vue'
import StatusBadge from '@/features/orgs/StatusBadge.vue'
import { useMyWorkspacesQuery, useOrganizationsQuery } from '@/queries/orgs'

const router = useRouter()
const tenant = useActiveTenant()
const tab = ref('organizations')
const TABS = [
  { label: 'Organizations', value: 'organizations' },
  { label: 'My workspaces', value: 'mine' },
]
const orgPage = ref(0)
const minePage = ref(0)
const organizations = useOrganizationsQuery(orgPage)
const mine = useMyWorkspacesQuery(minePage)
const creating = ref(false)

const COLUMNS = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Created' },
]
const orgOf = (row: unknown) => (row as { original: Organization }).original
const workspaceOf = (row: unknown) => (row as { original: Workspace }).original
const open = (id: string) => router.push(`/organizations/${id}`)
</script>

<template>
  <section class="screen-page">
    <PPageHeader title="Organizations" description="Organizations and workspaces of this tenant.">
      <template #actions>
        <PButton
          v-if="tenant.can('organization.manage')"
          class="bf-btn bf-btn-primary"
          @click="creating = true"
          >+ New organization</PButton
        >
      </template>
    </PPageHeader>
    <TenantGate>
      <PTabs v-model="tab" class="bf-tabs" :items="TABS">
        <template #content="{ item }">
          <template v-if="item.value === 'organizations'">
            <LoadError
              v-if="organizations.isError.value"
              message="Organizations could not be loaded."
              @retry="organizations.refetch()"
            />
            <div v-else-if="organizations.isPending.value" class="table-loading" role="status">
              <span class="sr-only">Loading organizations</span>
              <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
            </div>
            <template v-else-if="organizations.data.value">
              <PEmptyState
                v-if="organizations.data.value.total === 0"
                kind="no-results"
                :title="
                  tenant.can('organization.manage')
                    ? 'No organizations yet'
                    : 'You are not in any organization'
                "
                :description="
                  tenant.can('organization.manage')
                    ? 'Create the first organization to get started.'
                    : 'Ask an administrator to add you.'
                "
              />
              <template v-else>
                <PTable
                  class="bf-table"
                  :data="organizations.data.value.items"
                  :columns="COLUMNS"
                  caption="Organizations"
                >
                  <template #caption><span class="sr-only">Organizations</span></template>
                  <template #name-cell="{ row }">
                    <PLink
                      :to="`/organizations/${orgOf(row).id}`"
                      @click.prevent="open(orgOf(row).id)"
                    >
                      <strong>{{ orgOf(row).name }}</strong>
                    </PLink>
                  </template>
                  <template #status-cell="{ row }">
                    <StatusBadge :status="orgOf(row).status" />
                  </template>
                  <template #createdAt-cell="{ row }">
                    <PTimestamp :value="orgOf(row).createdAt" />
                  </template>
                </PTable>
                <PagerBar
                  v-model:page="orgPage"
                  :size="organizations.data.value.size"
                  :total="organizations.data.value.total"
                  noun="organizations"
                />
              </template>
            </template>
          </template>

          <template v-else>
            <LoadError
              v-if="mine.isError.value"
              message="Your workspaces could not be loaded."
              @retry="mine.refetch()"
            />
            <div v-else-if="mine.isPending.value" class="table-loading" role="status">
              <span class="sr-only">Loading your workspaces</span>
              <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
            </div>
            <template v-else-if="mine.data.value">
              <PEmptyState
                v-if="mine.data.value.total === 0"
                kind="no-results"
                title="You are not in any workspace"
                description="Ask an administrator to add you to one."
              />
              <template v-else>
                <PTable
                  class="bf-table"
                  :data="mine.data.value.items"
                  :columns="COLUMNS"
                  caption="My workspaces"
                >
                  <template #caption><span class="sr-only">My workspaces</span></template>
                  <template #name-cell="{ row }">
                    <PLink
                      :to="`/workspaces/${workspaceOf(row).id}`"
                      @click.prevent="router.push(`/workspaces/${workspaceOf(row).id}`)"
                    >
                      <strong>{{ workspaceOf(row).name }}</strong>
                    </PLink>
                  </template>
                  <template #status-cell="{ row }">
                    <StatusBadge :status="workspaceOf(row).status" />
                  </template>
                  <template #createdAt-cell="{ row }">
                    <PTimestamp :value="workspaceOf(row).createdAt" />
                  </template>
                </PTable>
                <PagerBar
                  v-model:page="minePage"
                  :size="mine.data.value.size"
                  :total="mine.data.value.total"
                  noun="workspaces"
                />
              </template>
            </template>
          </template>
        </template>
      </PTabs>
    </TenantGate>

    <NameDialog v-model:open="creating" unit="organizations" intent="create" @created="open" />
  </section>
</template>
