<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import { useRenameTenant } from '@/queries/tenants'
import { changeError } from './tenants'

const props = defineProps<{ tenantId: string; currentName: string }>()
const open = defineModel<boolean>('open', { required: true })

const name = ref('')
const error = ref('')
const rename = useRenameTenant()
const { notify } = usePlatformToast()

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.currentName
  error.value = ''
})
watch(name, (value) => {
  if (value.trim()) error.value = ''
})

function submit() {
  if (rename.isPending.value) return
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = 'Enter a name for the tenant.'
    return
  }
  rename.mutate(
    { id: props.tenantId, name: trimmed },
    {
      onSuccess: () => {
        open.value = false
        announce(`Renamed to ${trimmed}`)
      },
      onError: (e) =>
        notify({ title: 'Not renamed', description: changeError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Rename tenant"
    submit-label="Rename"
    :busy="rename.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Tenant name" :error="error || undefined">
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="tenant-name"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
  </PFormDialog>
</template>
