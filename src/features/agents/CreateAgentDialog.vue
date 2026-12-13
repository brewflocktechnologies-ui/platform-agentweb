<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import { useCreateAgent } from '@/queries/agents'

const open = defineModel<boolean>('open', { required: true })

const DEFAULT_DESCRIPTION = 'Custom autonomous workspace assistant.'

const name = ref('')
const description = ref('')
const nameError = ref('')
const create = useCreateAgent()
const { notify } = usePlatformToast()

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  description.value = ''
  nameError.value = ''
})
watch(name, (value) => {
  if (value.trim()) nameError.value = ''
})

function submit() {
  if (create.isPending.value) return
  const trimmed = name.value.trim()
  if (!trimmed) {
    nameError.value = 'Enter a name for the agent.'
    return
  }
  create.mutate(
    { name: trimmed, description: description.value.trim() || DEFAULT_DESCRIPTION },
    {
      onSuccess: () => {
        open.value = false
        announce(`${trimmed} created`)
      },
      onError: () => notify({ title: 'Agent not created', description: 'Please try again.' }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Create AI Agent"
    description="Add a specialized assistant to your Brewflock workspace."
    submit-label="Create Agent"
    :busy="create.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Agent Name" :error="nameError || undefined">
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="agent-name"
        autocomplete="off"
        placeholder="e.g. Onboarding Agent"
        aria-required="true"
      />
    </PFormField>
    <PFormField class="bf-field" label="Description">
      <PInput
        v-model="description"
        class="bf-input bf-input-lg"
        name="agent-description"
        autocomplete="off"
        placeholder="Guides new users through setup..."
      />
    </PFormField>
  </PFormDialog>
</template>
