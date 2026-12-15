<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { TenantMember, TenantRole } from '@/api'
import { useChangeMemberRole } from '@/queries/team'
import { ROLE_LABEL, roleItems, teamError } from './team'

const props = defineProps<{ member: TenantMember; canManageTenant: boolean }>()
const open = defineModel<boolean>('open', { required: true })

const role = ref<TenantRole>(props.member.role)
const change = useChangeMemberRole()
const { notify } = usePlatformToast()
const who = computed(() => props.member.displayName ?? props.member.email ?? 'this person')

watch(open, (isOpen) => {
  if (isOpen) role.value = props.member.role
})

function submit() {
  if (change.isPending.value) return
  if (role.value === props.member.role) {
    open.value = false
    return
  }
  change.mutate(
    { id: props.member.id, role: role.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`${who.value} is now ${ROLE_LABEL[role.value]}`)
      },
      onError: (e) =>
        notify({ title: 'Role not changed', description: teamError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Change role"
    :description="`What ${who} may do in this tenant.`"
    submit-label="Change role"
    :busy="change.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Role">
      <PSelect
        v-model="role"
        :items="roleItems(canManageTenant)"
        value-key="value"
        :search-input="false"
        :aria-label="`Role: ${roleItems(canManageTenant).find((i) => i.value === role)?.label ?? ''}`"
      />
    </PFormField>
  </PFormDialog>
</template>
