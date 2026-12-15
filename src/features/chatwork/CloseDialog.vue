<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { chatError } from '@/features/chat/chatErrors'
import { useCloseConversation } from '@/queries/chatWork'

const props = defineProps<{ workspaceId: string; conversationId: string; name: string }>()
const open = defineModel<boolean>('open', { required: true })
const close = useCloseConversation(() => props.workspaceId)
const { notify } = usePlatformToast()

function submit() {
  if (close.isPending.value) return
  close.mutate(props.conversationId, {
    onSuccess: () => {
      open.value = false
      announce(`Chat with ${props.name} closed`)
    },
    onError: (e) => notify({ title: 'Not closed', description: chatError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Close chat"
    :description="`Close the chat with ${name}? They can no longer be answered here.`"
    submit-label="Close chat"
    :busy="close.isPending.value"
    @submit="submit"
  />
</template>
