<script setup lang="ts">
import {
  PButton,
  PConversationPanel,
  PHandoffNotice,
  PReplyBox,
  announce,
  usePlatformToast,
  type PanelMessage,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { Conversation, Message } from '@/api'
import { useMessagesQuery, useSendMessage, useTakeOver } from '@/queries/inbox'
import { useSessionStore } from '@/stores/session'
import { STATE_LABEL } from './inbox'

const props = defineProps<{ conversation: Conversation }>()

const session = useSessionStore()
const { notify } = usePlatformToast()
const messages = useMessagesQuery(() => props.conversation.id)
const sendMessage = useSendMessage()
const takeOver = useTakeOver()

/** Unsent text, kept per conversation so switching does not lose it. */
const drafts = ref<Record<string, string>>({})
const draft = computed({
  get: () => drafts.value[props.conversation.id] ?? '',
  set: (text) => (drafts.value[props.conversation.id] = text),
})

const mine = computed(() => props.conversation.assigneeId === session.user?.id)
const resolved = computed(() => props.conversation.state === 'resolved')
const status = computed(() => {
  if (props.conversation.state !== 'assigned') return STATE_LABEL[props.conversation.state]
  return mine.value ? `Assigned to ${session.user?.name}` : 'Assigned'
})

const AUTHOR: Record<Message['author'], string> = {
  customer: 'Customer',
  ai: 'AI agent',
  agent: 'Support team',
}

const thread = computed<PanelMessage[]>(() =>
  (messages.data.value ?? []).map((message) => ({
    id: message.id,
    side: message.author === 'customer' ? 'start' : 'end',
    author: AUTHOR[message.author],
    text: message.text,
  })),
)

function send(text: string) {
  const conversationId = props.conversation.id
  sendMessage.mutate(
    { conversationId, text },
    {
      onSuccess: () => announce('Reply sent'),
      onError: () => {
        drafts.value[conversationId] = text
        notify({ title: 'Reply not sent', description: 'Your text is back in the box.' })
      },
    },
  )
}

function take() {
  const userId = session.user?.id
  if (!userId || takeOver.isPending.value) return
  takeOver.mutate(
    { conversationId: props.conversation.id, userId },
    {
      onSuccess: () => announce('You took over this conversation'),
      onError: () => notify({ title: 'Could not take over', description: 'Please try again.' }),
    },
  )
}
</script>

<template>
  <PConversationPanel
    :thread-id="conversation.id"
    :name="conversation.customer"
    :subtitle="`Web chat · ${status}`"
    :messages="thread"
    :state="messages.isError.value ? 'error' : messages.isPending.value ? 'loading' : 'ready'"
    @retry="messages.refetch()"
  >
    <template #back>
      <slot name="back" />
    </template>
    <template #action>
      <PButton
        v-if="!mine && !resolved"
        class="bf-btn bf-btn-outline"
        color="neutral"
        variant="outline"
        @click="take"
      >
        Take over chat
      </PButton>
    </template>
    <template #notice>
      <PHandoffNotice v-if="!resolved && conversation.aiHandling">
        ✦ <strong>Demo Support AI</strong> is answering this chat
        <template #action>
          <PButton class="bf-btn bf-btn-primary bf-btn-sm" @click="take">Hand to my team</PButton>
        </template>
      </PHandoffNotice>
      <PHandoffNotice v-else-if="!resolved && mine">
        ✓ <strong>{{ session.user?.name }}</strong> took over this conversation
      </PHandoffNotice>
    </template>
    <template #reply>
      <PReplyBox
        v-model="draft"
        :recipient="conversation.customer"
        submit-label="Send Reply →"
        @send="send"
      />
    </template>
  </PConversationPanel>
</template>
