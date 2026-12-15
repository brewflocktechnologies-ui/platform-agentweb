<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { UnitAction, UnitKind } from '@/api'
import { useSetUnitStatus } from '@/queries/orgs'
import { actionText, NOUN, orgsError } from './orgs'

const props = defineProps<{ unit: UnitKind; id: string; name: string; action: UnitAction }>()
const open = defineModel<boolean>('open', { required: true })

const change = useSetUnitStatus()
const { notify } = usePlatformToast()
const text = computed(() => actionText(props.action, props.name))

function submit() {
  if (change.isPending.value) return
  change.mutate(
    { unit: props.unit, id: props.id, action: props.action },
    {
      onSuccess: () => {
        open.value = false
        announce(`${props.name} ${text.value.done}`)
      },
      onError: (e) =>
        notify({ title: `Not ${text.value.done}`, description: orgsError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="`${text.title} ${NOUN[unit]}`"
    :description="text.description"
    :submit-label="text.title"
    :busy="change.isPending.value"
    @submit="submit"
  />
</template>
