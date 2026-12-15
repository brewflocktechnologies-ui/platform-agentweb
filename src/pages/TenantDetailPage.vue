<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PIdentity,
  PPageHeader,
  PSkeleton,
  PTable,
  PTabs,
  PTimestamp,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { AuditEntry, TenantMember } from '@/api'
import { ApiError } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import ChangeStatusDialog from '@/features/tenants/ChangeStatusDialog.vue'
import TenantPlanPanel from '@/features/plan/TenantPlanPanel.vue'
import RenameTenantDialog from '@/features/tenants/RenameTenantDialog.vue'
import { actionLabel, ROLE_LABEL, STATUS_LABEL } from '@/features/tenants/tenants'
import { useTenantAuditQuery, useTenantMembersQuery, useTenantQuery } from '@/queries/tenants'

const route = useRoute()
const id = computed(() => String(route.params.id))
const tenant = useTenantQuery(id)

const tab = ref('members')
const TABS = [
  { label: 'Members', value: 'members' },
  { label: 'Audit trail', value: 'audit' },
  { label: 'Plan', value: 'plan' },
]
const memberPage = ref(0)
const auditPage = ref(0)
const members = useTenantMembersQuery(id, memberPage)
const audit = useTenantAuditQuery(id, auditPage)

const renaming = ref(false)
const changing = ref<'suspend' | 'activate' | null>(null)
const statusOpen = computed({
  get: () => changing.value !== null,
  set: (value) => {
    if (!value) changing.value = null
  },
})

const notFound = computed(
  () => tenant.error.value instanceof ApiError && tenant.error.value.status === 404,
)

const MEMBER_COLUMNS = [
  { accessorKey: 'displayName', header: 'Member' },
  { accessorKey: 'role', header: 'Role' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Added' },
]
const AUDIT_COLUMNS = [
  { accessorKey: 'action', header: 'What happened' },
  { accessorKey: 'actorUserId', header: 'By' },
  { accessorKey: 'createdAt', header: 'When' },
]
const memberOf = (row: unknown) => (row as { original: TenantMember }).original
const entryOf = (row: unknown) => (row as { original: AuditEntry }).original
</script>

<template>
  <section class="screen-page">
    <LoadError
      v-if="tenant.isError.value && !notFound"
      message="The tenant could not be loaded."
      @retry="tenant.refetch()"
    />
    <PEmptyState
      v-else-if="notFound"
      kind="error"
      title="No such tenant"
      description="It may have been removed, or the address is wrong."
      role="alert"
    >
      <template #actions>
        <PButton to="/tenants" color="neutral" variant="outline" label="Back to tenants" />
      </template>
    </PEmptyState>
    <div v-else-if="tenant.isPending.value" class="table-loading" role="status">
      <span class="sr-only">Loading tenant</span>
      <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
    </div>
    <template v-else-if="tenant.data.value">
      <PPageHeader
        :title="tenant.data.value.name"
        :description="`Key ${tenant.data.value.tenantKey}`"
      >
        <template #actions>
          <PBadge
            class="bf-badge"
            :class="{ 'bf-badge-tertiary': tenant.data.value.status !== 'ACTIVE' }"
          >
            {{ STATUS_LABEL[tenant.data.value.status] }}
          </PBadge>
          <PButton
            color="neutral"
            variant="outline"
            label="Rename"
            :disabled="tenant.data.value.status !== 'ACTIVE'"
            @click="renaming = true"
          />
          <PButton
            v-if="tenant.data.value.status === 'ACTIVE'"
            class="bf-btn"
            color="error"
            variant="outline"
            label="Suspend"
            @click="changing = 'suspend'"
          />
          <PButton
            v-else-if="tenant.data.value.status === 'SUSPENDED'"
            class="bf-btn bf-btn-primary"
            label="Activate"
            @click="changing = 'activate'"
          />
        </template>
      </PPageHeader>

      <PTabs v-model="tab" class="bf-tabs" :items="TABS">
        <template #content="{ item }">
          <template v-if="item.value === 'members'">
            <LoadError
              v-if="members.isError.value"
              message="Members could not be loaded."
              @retry="members.refetch()"
            />
            <div v-else-if="members.isPending.value" class="table-loading" role="status">
              <span class="sr-only">Loading members</span>
              <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
            </div>
            <template v-else-if="members.data.value">
              <PEmptyState
                v-if="members.data.value.total === 0"
                kind="no-results"
                title="No members"
              />
              <template v-else>
                <PTable
                  class="bf-table"
                  :data="members.data.value.items"
                  :columns="MEMBER_COLUMNS"
                  caption="Members"
                >
                  <template #caption><span class="sr-only">Members</span></template>
                  <template #displayName-cell="{ row }">
                    <PIdentity
                      :name="memberOf(row).displayName ?? memberOf(row).email ?? 'Unnamed user'"
                      :detail="memberOf(row).email ?? ''"
                    />
                  </template>
                  <template #role-cell="{ row }">{{ ROLE_LABEL[memberOf(row).role] }}</template>
                  <template #status-cell="{ row }">
                    <PBadge
                      class="bf-badge"
                      :class="{ 'bf-badge-tertiary': memberOf(row).status !== 'ACTIVE' }"
                    >
                      {{
                        memberOf(row).status === 'ACTIVE'
                          ? 'Active'
                          : memberOf(row).status === 'INVITED'
                            ? 'Invited'
                            : 'Removed'
                      }}
                    </PBadge>
                  </template>
                  <template #createdAt-cell="{ row }">
                    <PTimestamp :value="memberOf(row).createdAt" />
                  </template>
                </PTable>
                <PagerBar
                  v-model:page="memberPage"
                  :size="members.data.value.size"
                  :total="members.data.value.total"
                  noun="members"
                />
              </template>
            </template>
          </template>

          <TenantPlanPanel
            v-else-if="item.value === 'plan'"
            :tenant-id="tenant.data.value!.id"
            :tenant-name="tenant.data.value!.name"
          />

          <template v-else>
            <LoadError
              v-if="audit.isError.value"
              message="The audit trail could not be loaded."
              @retry="audit.refetch()"
            />
            <div v-else-if="audit.isPending.value" class="table-loading" role="status">
              <span class="sr-only">Loading audit trail</span>
              <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
            </div>
            <template v-else-if="audit.data.value">
              <PEmptyState
                v-if="audit.data.value.total === 0"
                kind="no-results"
                title="Nothing recorded yet"
              />
              <template v-else>
                <PTable
                  class="bf-table"
                  :data="audit.data.value.items"
                  :columns="AUDIT_COLUMNS"
                  caption="Audit trail"
                >
                  <template #caption><span class="sr-only">Audit trail</span></template>
                  <template #action-cell="{ row }">{{ actionLabel(entryOf(row).action) }}</template>
                  <template #actorUserId-cell="{ row }">
                    <code>{{ entryOf(row).actorUserId?.slice(0, 8) ?? 'system' }}</code>
                  </template>
                  <template #createdAt-cell="{ row }">
                    <PTimestamp :value="entryOf(row).createdAt" />
                  </template>
                </PTable>
                <PagerBar
                  v-model:page="auditPage"
                  :size="audit.data.value.size"
                  :total="audit.data.value.total"
                  noun="events"
                />
              </template>
            </template>
          </template>
        </template>
      </PTabs>

      <RenameTenantDialog
        v-model:open="renaming"
        :tenant-id="tenant.data.value.id"
        :current-name="tenant.data.value.name"
      />
      <ChangeStatusDialog
        v-if="changing"
        v-model:open="statusOpen"
        :tenant-id="tenant.data.value.id"
        :tenant-name="tenant.data.value.name"
        :action="changing"
      />
    </template>
  </section>
</template>
