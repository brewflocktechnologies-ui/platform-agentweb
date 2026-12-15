<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import { ApiError, type ChatInbox } from '@/api'
import { codeProblem, nameProblem } from '@/api/areas/chatSetup'
import { setupError } from './chatsetup'
import { useCreateInbox, useUpdateInbox } from '@/queries/chatSetup'

/** Creates an inbox, or renames the one given (its code cannot change). */
const props = defineProps<{ workspaceId: string; inbox?: ChatInbox }>()
const open = defineModel<boolean>('open', { required: true })

const code = ref('')
const name = ref('')
const codeError = ref('')
const nameError = ref('')
const create = useCreateInbox(() => props.workspaceId)
const update = useUpdateInbox(() => props.workspaceId)
const { notify } = usePlatformToast()

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    code.value = props.inbox?.code ?? ''
    name.value = props.inbox?.name ?? ''
    codeError.value = nameError.value = ''
  },
  { immediate: true },
) // mounted already open when editing, so it must also run once now
watch(code, () => (codeError.value = ''))
watch(name, () => (nameError.value = ''))

function submit() {
  if (create.isPending.value || update.isPending.value) return
  codeError.value = props.inbox ? '' : (codeProblem(code.value) ?? '')
  nameError.value = nameProblem(name.value) ?? ''
  if (codeError.value || nameError.value) return
  const done = (message: string) => ({
    onSuccess: () => {
      open.value = false
      announce(message)
    },
    onError: (e: unknown) => {
      const words = setupError(e)
      // A taken code belongs beside the code field.
      if (e instanceof ApiError && e.code === 'CHAT_INBOX_CODE_TAKEN') codeError.value = words
      else notify({ title: 'Not saved', description: words })
    },
  })
  if (props.inbox)
    update.mutate(
      { id: props.inbox.id, patch: { name: name.value.trim() } },
      done(`Inbox renamed to ${name.value.trim()}`),
    )
  else
    create.mutate(
      { code: code.value, name: name.value.trim() },
      done(`Inbox ${name.value.trim()} created`),
    )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="inbox ? 'Rename inbox' : 'New inbox'"
    :description="
      inbox
        ? 'The code stays the same.'
        : 'An inbox is a queue conversations wait in until an agent takes them.'
    "
    :submit-label="inbox ? 'Rename' : 'Create inbox'"
    :busy="create.isPending.value || update.isPending.value"
    @submit="submit"
  >
    <PFormField
      v-if="!inbox"
      class="bf-field"
      label="Code"
      help="2 to 40 lower-case letters, digits or hyphens, for example billing. It cannot be changed later."
      :error="codeError || undefined"
    >
      <PInput
        v-model="code"
        class="bf-input bf-input-lg"
        name="inbox-code"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
    <PFormField class="bf-field" label="Name" :error="nameError || undefined">
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="inbox-name"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
  </PFormDialog>
</template>
