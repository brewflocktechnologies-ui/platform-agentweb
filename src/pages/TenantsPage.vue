<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PLink,
  PPageHeader,
  PSearchField,
  PSelect,
  PSkeleton,
  PTable,
  PTimestamp,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { TenantStatus, TenantSummary } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import CreateTenantDialog from '@/features/tenants/CreateTenantDialog.vue'
import { STATUS_LABEL } from '@/features/tenants/tenants'
import { useTenantsQuery } from '@/queries/tenants'

const PAGE_SIZE = 20
const ALL = 'ALL'

const router = useRouter()
const search = ref('')
const typed = ref('')
const status = ref<TenantStatus | typeof ALL>(ALL)
const page = ref(0)
const creating = ref(false)

const STATUS_ITEMS = [
  { label: 'All statuses', value: ALL },
  ...(['ACTIVE', 'SUSPENDED', 'PROVISIONING'] as const).map((value) => ({
    label: STATUS_LABEL[value],
    value,
  })),
]
const COLUMNS = [
  { accessorKey: 'name', header: 'Tenant' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'plan', header: 'Plan' },
  { accessorKey: 'activeMembers', header: 'Members' },
  { accessorKey: 'createdAt', header: 'Created' },
]

const query = computed(() => ({
  q: search.value.trim() || undefined,
  status: status.value === ALL ? undefined : status.value,
  page: page.value,
  size: PAGE_SIZE,
}))
const tenants = useTenantsQuery(query)

// A new search or filter starts again at the first page.
watch([search, status], () => (page.value = 0))

const rowOf = (row: unknown) => (row as { original: TenantSummary }).original
const open = (id: string) => router.push(`/tenants/${id}`)
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Tenants"
      description="Every customer organisation on the platform: who they are, their plan and whether they are open."
    >
      <template #actions>
        <PButton class="bf-btn bf-btn-primary" @click="creating = true">+ New tenant</PButton>
      </template>
    </PPageHeader>

    <div class="tenant-filters">
      <PSearchField
        v-model="typed"
        label="Search tenants"
        placeholder="Search by name or key..."
        @search="search = $event"
      />
      <PSelect
        v-model="status"
        :items="STATUS_ITEMS"
        value-key="value"
        :aria-label="`Filter by status: ${STATUS_ITEMS.find((i) => i.value === status)?.label}`"
      />
    </div>

    <LoadError
      v-if="tenants.isError.value"
      message="Tenants could not be loaded."
      @retry="tenants.refetch()"
    />
    <div v-else-if="tenants.isPending.value" class="table-loading" role="status">
      <span class="sr-only">Loading tenants</span>
      <PSkeleton v-for="n in 4" :key="n" class="h-14 w-full" />
    </div>
    <template v-else-if="tenants.data.value">
      <PEmptyState
        v-if="tenants.data.value.total === 0"
        kind="no-results"
        :title="search || status !== ALL ? 'No tenant matches' : 'No tenants yet'"
        :description="
          search || status !== ALL
            ? 'Try a different search or status.'
            : 'Create the first tenant to get started.'
        "
      />
      <template v-else>
        <PTable
          class="bf-table"
          :data="tenants.data.value.items"
          :columns="COLUMNS"
          caption="Tenants"
        >
          <template #caption><span class="sr-only">Tenants</span></template>
          <template #name-cell="{ row }">
            <PLink :to="`/tenants/${rowOf(row).id}`" @click.prevent="open(rowOf(row).id)">
              <strong>{{ rowOf(row).name }}</strong>
            </PLink>
            <div class="cell-detail">{{ rowOf(row).tenantKey }}</div>
          </template>
          <template #status-cell="{ row }">
            <PBadge
              class="bf-badge"
              :class="{ 'bf-badge-tertiary': rowOf(row).status !== 'ACTIVE' }"
            >
              {{ STATUS_LABEL[rowOf(row).status] }}
            </PBadge>
          </template>
          <template #plan-cell="{ row }">{{ rowOf(row).plan ?? '—' }}</template>
          <template #createdAt-cell="{ row }"
            ><PTimestamp :value="rowOf(row).createdAt"
          /></template>
        </PTable>
        <PagerBar
          v-model:page="page"
          :size="tenants.data.value.size"
          :total="tenants.data.value.total"
          noun="tenants"
        />
      </template>
    </template>

    <CreateTenantDialog v-model:open="creating" @created="open" />
  </section>
</template>
