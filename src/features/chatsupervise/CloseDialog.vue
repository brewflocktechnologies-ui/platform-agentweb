<script setup lang="ts">
import { PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import type { ChatConversation } from '@/api'
import { useSuperviseClose } from '@/queries/chatSupervise'
import { chatError } from '../chat/chatErrors'

const props = defineProps<{ workspaceId: string; conversation: ChatConversation }>()
const open = defineModel<boolean>('open', { required: true })

const close = useSuperviseClose(() => props.workspaceId)
const { notify } = usePlatformToast()

function submit() {
  if (close.isPending.value) return
  close.mutate(props.conversation.id, {
    onSuccess: () => {
      open.value = false
      announce('Conversation closed')
    },
    onError: (e) => notify({ title: 'Not closed', description: chatError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Close conversation"
    description="The customer and the agent can no longer write in it. This cannot be undone."
    submit-label="Close conversation"
    :busy="close.isPending.value"
    @submit="submit"
  />
</template>
