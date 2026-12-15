<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PIdentity,
  PSkeleton,
  PTable,
  PTimestamp,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { TenantMember } from '@/api'
import LoadError from '@/components/LoadError.vue'
import PagerBar from '@/components/PagerBar.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useTeamQuery } from '@/queries/team'
import { useSessionStore } from '@/stores/session'
import ChangeRoleDialog from './ChangeRoleDialog.vue'
import RemoveMemberDialog from './RemoveMemberDialog.vue'
import { canTouch, isYou, ROLE_LABEL } from './team'

const page = ref(0)
const team = useTeamQuery(page)
const active = useActiveTenant()
const session = useSessionStore()
const { notify } = usePlatformToast()
const canManageTenant = computed(() => active.can('tenant.manage'))
const you = computed(() =>
  session.user ? { id: session.user.id, email: session.user.email } : undefined,
)

const COLUMNS = [
  { accessorKey: 'displayName', header: 'Person' },
  { accessorKey: 'role', header: 'Role' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Added' },
  { id: 'actions', header: 'Actions' },
]
const memberOf = (row: unknown) => (row as { original: TenantMember }).original
const nameOf = (m: TenantMember) => m.displayName ?? m.email ?? 'Unnamed user'

const changing = ref<TenantMember | null>(null)
const removing = ref<TenantMember | null>(null)
const closable = (target: typeof changing) =>
  computed({
    get: () => target.value !== null,
    set: (value) => {
      if (!value) target.value = null
    },
  })
const changeOpen = closable(changing)
const removeOpen = closable(removing)

function askRemove(member: TenantMember) {
  if (isYou(member, you.value)) {
    notify({
      title: 'You cannot remove yourself',
      description: 'Ask another owner or admin to remove you.',
    })
    return
  }
  removing.value = member
}
</script>

<template>
  <LoadError
    v-if="team.isError.value"
    message="The team could not be loaded."
    @retry="team.refetch()"
  />
  <div v-else-if="team.isPending.value" class="table-loading" role="status">
    <span class="sr-only">Loading the team</span>
    <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
  </div>
  <template v-else-if="team.data.value">
    <PEmptyState v-if="team.data.value.total === 0" kind="no-results" title="No members yet" />
    <template v-else>
      <PTable class="bf-table" :data="team.data.value.items" :columns="COLUMNS" caption="Team">
        <template #caption><span class="sr-only">Team</span></template>
        <template #displayName-cell="{ row }">
          <span class="team-person">
            <PIdentity :name="nameOf(memberOf(row))" :detail="memberOf(row).email ?? ''" />
            <PBadge v-if="isYou(memberOf(row), you)" class="bf-badge" label="You" />
          </span>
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
        <template #actions-cell="{ row }">
          <span v-if="canTouch(memberOf(row), canManageTenant)" class="team-actions">
            <PButton
              color="neutral"
              variant="outline"
              label="Change role"
              :aria-label="`Change role of ${nameOf(memberOf(row))}`"
              @click="changing = memberOf(row)"
            />
            <PButton
              color="error"
              variant="outline"
              label="Remove"
              :aria-label="`Remove ${nameOf(memberOf(row))}`"
              @click="askRemove(memberOf(row))"
            />
          </span>
        </template>
      </PTable>
      <PagerBar
        v-model:page="page"
        :size="team.data.value.size"
        :total="team.data.value.total"
        noun="members"
      />
    </template>
  </template>
  <ChangeRoleDialog
    v-if="changing"
    v-model:open="changeOpen"
    :member="changing"
    :can-manage-tenant="canManageTenant"
  />
  <RemoveMemberDialog v-if="removing" v-model:open="removeOpen" :member="removing" />
</template>
