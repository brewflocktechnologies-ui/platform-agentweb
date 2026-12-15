<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { ChatInbox } from '@/api/areas/chatTypes'
import { chatError } from '@/features/chat/chatErrors'
import { transferTargets } from '@/features/inbox/inbox'
import { useTransferConversation } from '@/queries/chatWork'

const props = defineProps<{
  workspaceId: string
  conversationId: string
  inboxId: string
  inboxes: ChatInbox[]
  name: string
}>()
const emit = defineEmits<{ transferred: [] }>()
const open = defineModel<boolean>('open', { required: true })
const transfer = useTransferConversation(() => props.workspaceId)
const { notify } = usePlatformToast()

const items = computed(() =>
  transferTargets(props.inboxes, props.inboxId).map((i) => ({ label: i.name, value: i.id })),
)
const target = ref<string>()
watch(open, (isOpen) => {
  if (isOpen) target.value = items.value[0]?.value
})

function submit() {
  if (transfer.isPending.value || !target.value) return
  const to = items.value.find((i) => i.value === target.value)?.label ?? 'another inbox'
  transfer.mutate(
    { id: props.conversationId, toInboxId: target.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`Chat with ${props.name} moved to ${to}`)
        emit('transferred')
      },
      onError: (e) =>
        notify({ title: 'Not transferred', description: chatError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Transfer chat"
    :description="`Put the chat with ${name} back in the queue of another inbox. You no longer handle it.`"
    submit-label="Transfer"
    :busy="transfer.isPending.value"
    @submit="submit"
  >
    <p v-if="items.length === 0" role="status">There is no other active inbox in this workspace.</p>
    <PFormField v-else class="bf-field" label="Inbox">
      <PSelect
        v-model="target"
        :items="items"
        value-key="value"
        :search-input="false"
        :aria-label="`Inbox: ${items.find((i) => i.value === target)?.label ?? ''}`"
      />
    </PFormField>
  </PFormDialog>
</template>
