<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import type { UnitKind, UnitMember } from '@/api'
import { useRemoveUnitMember } from '@/queries/orgs'
import { orgsError } from './orgs'

const props = defineProps<{ unit: UnitKind; id: string; member: UnitMember }>()
const open = defineModel<boolean>('open', { required: true })

const remove = useRemoveUnitMember()
const { notify } = usePlatformToast()
const who = () => props.member.displayName ?? props.member.email ?? 'This person'

function submit() {
  if (remove.isPending.value) return
  remove.mutate(
    { unit: props.unit, id: props.id, membershipId: props.member.id },
    {
      onSuccess: () => {
        open.value = false
        announce(`${who()} removed`)
      },
      onError: (e) =>
        notify({ title: 'Not removed', description: orgsError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Remove member"
    :description="
      unit === 'organizations'
        ? `${who()} loses access to this organization and to all its workspaces. They stay in the tenant.`
        : `${who()} loses access to this workspace. They stay in the organization.`
    "
    submit-label="Remove"
    :busy="remove.isPending.value"
    @submit="submit"
  />
</template>
