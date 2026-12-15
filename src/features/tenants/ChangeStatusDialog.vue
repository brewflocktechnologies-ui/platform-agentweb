<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useActivateTenant, useSuspendTenant } from '@/queries/tenants'
import { changeError } from './tenants'

const props = defineProps<{
  tenantId: string
  tenantName: string
  action: 'suspend' | 'activate'
}>()
const open = defineModel<boolean>('open', { required: true })

const suspend = useSuspendTenant()
const activate = useActivateTenant()
const { notify } = usePlatformToast()
const change = computed(() => (props.action === 'suspend' ? suspend : activate))

const text = computed(() =>
  props.action === 'suspend'
    ? {
        title: 'Suspend tenant',
        description: `${props.tenantName} is closed at once: its members lose access until it is activated again.`,
        submit: 'Suspend',
        done: 'suspended',
      }
    : {
        title: 'Activate tenant',
        description: `${props.tenantName} opens again for its members.`,
        submit: 'Activate',
        done: 'activated',
      },
)

function submit() {
  if (change.value.isPending.value) return
  change.value.mutate(props.tenantId, {
    onSuccess: () => {
      open.value = false
      announce(`${props.tenantName} ${text.value.done}`)
    },
    onError: (e) =>
      notify({ title: `Not ${text.value.done}`, description: changeError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="text.title"
    :description="text.description"
    :submit-label="text.submit"
    :busy="change.isPending.value"
    @submit="submit"
  />
</template>
