<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PIdentity,
  PSelect,
  PSkeleton,
  PTable,
  PTimestamp,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { UnitKind, UnitMember } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import { useChangeUnitMemberRole, useUnitMembersQuery } from '@/queries/orgs'
import AddMemberDialog from './AddMemberDialog.vue'
import { isUnitRole, orgsError, ROLE_ITEMS, ROLE_LABEL } from './orgs'
import RemoveMemberDialog from './RemoveMemberDialog.vue'

const props = defineProps<{
  unit: UnitKind
  id: string
  organizationId?: string
  /** Archived and suspended units take no new members or role changes (removing is always possible). */
  editable: boolean
  canManage: boolean
}>()

const page = ref(0)
const members = useUnitMembersQuery(
  props.unit,
  () => props.id,
  page,
  () => props.canManage,
)
const adding = ref(false)
const removing = ref<UnitMember | null>(null)
const removeOpen = computed({
  get: () => removing.value !== null,
  set: (value) => {
    if (!value) removing.value = null
  },
})
const present = computed(
  () =>
    new Set(
      (members.data.value?.items ?? []).filter((m) => m.status === 'ACTIVE').map((m) => m.userId),
    ),
)
const changeRole = useChangeUnitMemberRole()
const { notify } = usePlatformToast()

const COLUMNS = [
  { accessorKey: 'displayName', header: 'Member' },
  { accessorKey: 'role', header: 'Role' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Added' },
  { accessorKey: 'actions', header: 'Actions' },
]
const rowOf = (row: unknown) => (row as { original: UnitMember }).original
const nameOf = (m: UnitMember) => m.displayName ?? m.email ?? 'Unnamed user'

function setRole(member: UnitMember, value: unknown) {
  if (!isUnitRole(value) || value === member.role) return
  changeRole.mutate(
    { unit: props.unit, id: props.id, membershipId: member.id, role: value },
    {
      onError: (e) =>
        notify({ title: 'Role not changed', description: orgsError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <div class="orgs-toolbar">
    <PButton
      v-if="editable"
      class="bf-btn bf-btn-primary"
      label="Add member"
      @click="adding = true"
    />
  </div>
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
      title="No members yet"
      description="Add the first person."
    />
    <template v-else>
      <PTable
        class="bf-table"
        :data="members.data.value.items"
        :columns="COLUMNS"
        caption="Members"
      >
        <template #caption><span class="sr-only">Members</span></template>
        <template #displayName-cell="{ row }">
          <PIdentity :name="nameOf(rowOf(row))" :detail="rowOf(row).email ?? ''" />
        </template>
        <template #role-cell="{ row }">
          <PSelect
            v-if="editable && rowOf(row).status === 'ACTIVE'"
            :model-value="rowOf(row).role"
            :items="ROLE_ITEMS"
            value-key="value"
            :search-input="false"
            :aria-label="`Role of ${nameOf(rowOf(row))}: ${ROLE_LABEL[rowOf(row).role]}`"
            @update:model-value="setRole(rowOf(row), $event)"
          />
          <template v-else>{{ ROLE_LABEL[rowOf(row).role] }}</template>
        </template>
        <template #status-cell="{ row }">
          <PBadge class="bf-badge" :class="{ 'bf-badge-tertiary': rowOf(row).status !== 'ACTIVE' }">
            {{ rowOf(row).status === 'ACTIVE' ? 'Active' : 'Removed' }}
          </PBadge>
        </template>
        <template #createdAt-cell="{ row }"><PTimestamp :value="rowOf(row).createdAt" /></template>
        <template #actions-cell="{ row }">
          <PButton
            v-if="rowOf(row).status === 'ACTIVE'"
            color="error"
            variant="ghost"
            :label="`Remove ${nameOf(rowOf(row))}`"
            @click="removing = rowOf(row)"
          />
        </template>
      </PTable>
      <PagerBar
        v-model:page="page"
        :size="members.data.value.size"
        :total="members.data.value.total"
        noun="members"
      />
    </template>
  </template>

  <AddMemberDialog
    :id="id"
    v-model:open="adding"
    :unit="unit"
    :organization-id="organizationId"
    :present="present"
  />
  <RemoveMemberDialog
    v-if="removing"
    :id="id"
    v-model:open="removeOpen"
    :unit="unit"
    :member="removing"
  />
</template>
