<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { TenantMember } from '@/api'
import { useRemoveMember } from '@/queries/team'
import { teamError } from './team'

const props = defineProps<{ member: TenantMember }>()
const open = defineModel<boolean>('open', { required: true })

const remove = useRemoveMember()
const { notify } = usePlatformToast()
const who = computed(() => props.member.displayName ?? props.member.email ?? 'this person')

function submit() {
  if (remove.isPending.value) return
  remove.mutate(props.member.id, {
    onSuccess: () => {
      open.value = false
      announce(`${who.value} removed`)
    },
    onError: (e) =>
      notify({ title: 'Not removed', description: teamError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Remove member"
    :description="`${who} loses access to this tenant at once. They can be added again later.`"
    submit-label="Remove"
    :busy="remove.isPending.value"
    @submit="submit"
  />
</template>
