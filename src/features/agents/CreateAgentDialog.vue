<script setup lang="ts">
import {
  PButton,
  PFormField,
  PInput,
  PModal,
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
  <PModal
    v-model:open="open"
    class="bf-modal"
    title="Create AI Agent"
    description="Add a specialized assistant to your Brewflock workspace."
    :close="false"
  >
    <template #body>
      <form class="agent-form" novalidate @submit.prevent="submit">
        <PFormField class="agent-field" label="Agent Name" :error="nameError || undefined">
          <PInput
            v-model="name"
            class="bf-input bf-input-lg"
            name="agent-name"
            autocomplete="off"
            placeholder="e.g. Onboarding Agent"
            aria-required="true"
          />
        </PFormField>
        <PFormField class="agent-field" label="Description">
          <PInput
            v-model="description"
            class="bf-input bf-input-lg"
            name="agent-description"
            autocomplete="off"
            placeholder="Guides new users through setup..."
          />
        </PFormField>
        <div class="agent-foot">
          <PButton
            class="bf-btn bf-btn-outline"
            color="neutral"
            variant="outline"
            @click="open = false"
          >
            Cancel
          </PButton>
          <PButton class="bf-btn bf-btn-primary" type="submit" :disabled="create.isPending.value">
            Create Agent
          </PButton>
        </div>
      </form>
    </template>
  </PModal>
</template>

<!-- Not scoped: the dialog is teleported out of this component. -->
<style>
.agent-form .agent-field {
  margin-bottom: 16px;
}
.agent-form .agent-field label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  line-height: normal;
}
/* The control's wrapper, which the kit's form field gives no data-slot. */
.agent-form .agent-field > div + div {
  margin-top: 0;
}
.agent-form [data-slot='error'] {
  margin-top: 6px;
  font-size: 12px;
}
.agent-form .agent-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}
</style>
