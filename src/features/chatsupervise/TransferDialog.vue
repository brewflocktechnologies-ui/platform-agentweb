<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { ChatConversation, ChatInbox } from '@/api'
import { useSuperviseTransfer } from '@/queries/chatSupervise'
import { chatError } from '../chat/chatErrors'
import { transferTargets } from './supervise'

const props = defineProps<{
  workspaceId: string
  conversation: ChatConversation
  inboxes: ChatInbox[]
}>()
const open = defineModel<boolean>('open', { required: true })

const transfer = useSuperviseTransfer(() => props.workspaceId)
const { notify } = usePlatformToast()
const items = computed(() =>
  transferTargets(props.conversation, props.inboxes).map((i) => ({ label: i.name, value: i.id })),
)
const target = ref<string | undefined>(items.value[0]?.value)
const label = computed(() => items.value.find((i) => i.value === target.value)?.label ?? 'none')

function submit() {
  if (transfer.isPending.value || !target.value) return
  transfer.mutate(
    { id: props.conversation.id, toInboxId: target.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`Moved to ${label.value} and queued`)
      },
      onError: (e) =>
        notify({ title: 'Not moved', description: chatError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Move to another inbox"
    description="The conversation leaves its agent and waits in the queue of the inbox you choose."
    submit-label="Move"
    :busy="transfer.isPending.value"
    @submit="submit"
  >
    <p v-if="items.length === 0" role="status">No other active inbox is available.</p>
    <PFormField v-else class="bf-field" label="Inbox">
      <PSelect
        v-model="target"
        :items="items"
        value-key="value"
        :search-input="false"
        :aria-label="`Inbox: ${label}`"
      />
    </PFormField>
  </PFormDialog>
</template>
