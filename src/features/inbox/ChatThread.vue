<script setup lang="ts">
import {
  PAlert,
  PButton,
  PConversationPanel,
  PHandoffNotice,
  PReplyBox,
  announce,
  usePlatformToast,
  type PanelMessage,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { ChatConversation, ChatInbox } from '@/api/areas/chatTypes'
import CloseDialog from '@/features/chatwork/CloseDialog.vue'
import TransferDialog from '@/features/chatwork/TransferDialog.vue'
import { useVisible } from '@/features/chatwork/useVisible'
import { chatError } from '@/features/chat/chatErrors'
import { useMessagesQuery, useSendMessage, useSetReadCursor } from '@/queries/chatWork'
import { canSend, lastSeq } from './inbox'

const props = defineProps<{
  workspaceId: string
  conversation: ChatConversation
  inboxes: ChatInbox[]
  meId: string
}>()
const emit = defineEmits<{ gone: [] }>()

const { notify } = usePlatformToast()
const visible = useVisible()
const open = computed(() => props.conversation.lifecycle === 'OPEN')
const mine = computed(() => props.conversation.assignedAgentUserId === props.meId)
const name = computed(() => props.conversation.customer?.displayName ?? 'Customer')
const messages = useMessagesQuery(
  () => props.workspaceId,
  () => props.conversation.id,
  open,
)
const send = useSendMessage(() => props.workspaceId)
const setCursor = useSetReadCursor(() => props.workspaceId)

const thread = computed<PanelMessage[]>(() =>
  (messages.data.value ?? []).map((m) => ({
    id: m.id,
    side: m.senderType === 'CUSTOMER' ? 'start' : 'end',
    author:
      m.senderType === 'CUSTOMER'
        ? name.value
        : m.participantId === props.meId
          ? 'You'
          : 'Support team',
    text: m.body,
  })),
)

/** Unsent text, kept per conversation so switching does not lose it. */
const drafts = ref<Record<string, string>>({})
const draft = computed({
  get: () => drafts.value[props.conversation.id] ?? '',
  set: (text) => (drafts.value[props.conversation.id] = text),
})

// A send that failed keeps its id: sending it again cannot store the message twice.
const failed = ref<{ conversationId: string; text: string; clientMessageId: string }>()
const failedHere = computed(() =>
  failed.value?.conversationId === props.conversation.id ? failed.value : undefined,
)

async function submit(text: string, clientMessageId: string = crypto.randomUUID()) {
  const conversationId = props.conversation.id
  if (!canSend(text)) {
    drafts.value[conversationId] = text
    notify({
      title: 'Reply not sent',
      description: 'A reply needs some text and at most 8192 bytes.',
    })
    return
  }
  try {
    await send.mutateAsync({ conversationId, clientMessageId, body: text })
    if (failed.value?.clientMessageId === clientMessageId) failed.value = undefined
    if (drafts.value[conversationId] === text) drafts.value[conversationId] = ''
    announce('Reply sent')
  } catch (e) {
    failed.value = { conversationId, text, clientMessageId }
    if (!drafts.value[conversationId]) drafts.value[conversationId] = text
    notify({ title: 'Reply not sent', description: chatError(e, 'Your text is kept: try again.') })
  }
}
const retry = () =>
  failedHere.value && submit(failedHere.value.text, failedHere.value.clientMessageId)

// The read cursor only moves forward, and only while this thread is open and showing.
let sentCursor = 0
watch(
  () => props.conversation.id,
  () => (sentCursor = 0),
)
watch(
  [() => lastSeq(messages.data.value ?? []), visible, () => props.conversation.myLastReadSeq],
  ([seq, shown, read]) => {
    if (!shown || !mine.value || seq <= Math.max(read, sentCursor)) return
    sentCursor = seq
    setCursor.mutate({ conversationId: props.conversation.id, seq })
  },
  { immediate: true },
)

const closing = ref(false)
const transferring = ref(false)
</script>

<template>
  <PConversationPanel
    :thread-id="conversation.id"
    :name="name"
    :subtitle="`${conversation.subject ?? 'Web chat'} · ${open ? (mine ? 'Yours' : 'Open') : 'Closed'}`"
    :messages="thread"
    :state="messages.isError.value ? 'error' : messages.isPending.value ? 'loading' : 'ready'"
    @retry="messages.refetch()"
  >
    <template #back>
      <slot name="back" />
    </template>
    <template #action>
      <template v-if="open && mine">
        <PButton
          class="bf-btn bf-btn-outline"
          color="neutral"
          variant="outline"
          @click="transferring = true"
        >
          Transfer
        </PButton>
        <PButton
          class="bf-btn bf-btn-outline"
          color="neutral"
          variant="outline"
          @click="closing = true"
        >
          Close chat
        </PButton>
      </template>
    </template>
    <template #notice>
      <PHandoffNotice v-if="!open">This chat is closed.</PHandoffNotice>
      <PHandoffNotice v-else-if="!mine">This chat is not assigned to you.</PHandoffNotice>
    </template>
    <template #reply>
      <template v-if="open && mine">
        <PAlert
          v-if="failedHere"
          color="error"
          title="Your reply was not sent"
          description="Your text is still in the box."
          role="alert"
        >
          <template #actions>
            <PButton
              color="neutral"
              variant="outline"
              size="xs"
              :loading="send.isPending.value"
              @click="retry"
            >
              Retry
            </PButton>
          </template>
        </PAlert>
        <PReplyBox
          v-model="draft"
          :recipient="name"
          submit-label="Send Reply →"
          @send="(text: string) => submit(text)"
        />
      </template>
    </template>
  </PConversationPanel>
  <CloseDialog
    v-model:open="closing"
    :workspace-id="workspaceId"
    :conversation-id="conversation.id"
    :name="name"
  />
  <TransferDialog
    v-model:open="transferring"
    :workspace-id="workspaceId"
    :conversation-id="conversation.id"
    :inbox-id="conversation.inboxId"
    :inboxes="inboxes"
    :name="name"
    @transferred="emit('gone')"
  />
</template>
