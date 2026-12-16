<script setup lang="ts">
import {
  PAlert,
  PButton,
  PHandoffNotice,
  PReplyBox,
  announce,
  usePlatformToast,
  type ChatMessage as ThreadMessage,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { ChatConversation, ChatInbox } from '@/api/areas/chatTypes'
import EarlierThread from '@/components/EarlierThread.vue'
import CloseDialog from '@/features/chatwork/CloseDialog.vue'
import TransferDialog from '@/features/chatwork/TransferDialog.vue'
import { useVisible } from '@/features/chatwork/useVisible'
import { chatError } from '@/features/chat/chatErrors'
import { useReceived } from '@/composables/useDeliveredCursor'
import {
  useEarlierMessages,
  useMessagesQuery,
  useSendMessage,
  useSendTyping,
  useSetReadCursor,
} from '@/queries/chatWork'
import { useCustomerTyping } from '@/realtime/typing'
import { createTypingSender } from '@/utils/receipts'
import { canSend, highestCustomerSeq, lastSeq, receiptStatus } from './inbox'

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
const earlier = useEarlierMessages(() => props.workspaceId)
// Seqs start at 1, so a first message past it has earlier ones (until the server says there are none).
const firstSeq = computed(() => messages.data.value?.[0]?.seq ?? 0)
const hasEarlier = computed(() => firstSeq.value > 1 && earlier.data.value?.hasMore !== false)
const loadEarlier = () =>
  earlier.mutate({ conversationId: props.conversation.id, beforeSeq: firstSeq.value })
const setCursor = useSetReadCursor(() => props.workspaceId)

// Ticks only on the caller's own messages, from the customer's cursors in the conversation.
const thread = computed<ThreadMessage[]>(() =>
  (messages.data.value ?? []).map((m) => {
    if (m.senderType === 'CUSTOMER') {
      return { id: m.id, author: 'customer', name: name.value, text: m.body, at: m.createdAt }
    }
    const own = m.participantId === props.meId
    return {
      id: m.id,
      author: 'agent',
      name: own ? 'You' : 'Support team',
      text: m.body,
      at: m.createdAt,
      status: own ? receiptStatus(m.seq, props.conversation) : undefined,
    }
  }),
)

// The customer is typing: shown in the thread while the event is fresh (it expires by itself, see realtime/typing).
const customerTyping = useCustomerTyping(() => props.conversation.id)
const showTyping = computed(() => customerTyping.value && open.value && mine.value)

// The agent's own typing, from the composer's input: true every 2 s at most, false when sent or after 4 s idle.
const sendTypingTo = useSendTyping(() => props.workspaceId)
const typingSender = createTypingSender((typing) => sendTypingTo(props.conversation.id, typing))
onScopeDispose(typingSender.stop)

// The dashboard has these messages: tell the server (once per value, never lower; see useDeliveredCursor).
const received = useReceived(() => props.workspaceId)
watch(
  () => highestCustomerSeq(messages.data.value ?? []),
  (seq) => seq > 0 && received(props.conversation.id, seq),
  { immediate: true },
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

watch(draft, (text, before) => {
  if (!open.value || !mine.value) return
  if (!text.trim()) typingSender.stop()
  else if (text !== before) typingSender.input()
})

async function submit(text: string, clientMessageId: string = crypto.randomUUID()) {
  const conversationId = props.conversation.id
  typingSender.stop()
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
  <section
    class="thread-panel"
    data-part="conversation-panel"
    :aria-label="`Conversation with ${name}`"
  >
    <header class="thread-header">
      <slot name="back" />
      <div class="thread-title">
        <h2>{{ name }}</h2>
        <p>
          {{
            `${conversation.subject ?? 'Web chat'} · ${open ? (mine ? 'Yours' : 'Open') : 'Closed'}`
          }}
        </p>
      </div>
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
    </header>
    <div class="thread-body">
      <EarlierThread
        :key="conversation.id"
        :messages="thread"
        :state="messages.isError.value ? 'error' : messages.isPending.value ? 'loading' : 'ready'"
        :typing="showTyping ? name : false"
        label="Messages"
        :has-earlier="hasEarlier"
        :loading-earlier="earlier.isPending.value"
        :failed="earlier.isError.value"
        @earlier="loadEarlier"
        @retry="messages.refetch()"
      />
    </div>
    <PHandoffNotice v-if="!open">This chat is closed.</PHandoffNotice>
    <PHandoffNotice v-else-if="!mine">This chat is not assigned to you.</PHandoffNotice>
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
  </section>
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

<style scoped>
.thread-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.thread-header {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 67px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.thread-title {
  flex: 1;
  min-width: 0;
}
.thread-title h2 {
  font-size: 16px;
  font-weight: 700;
}
.thread-title p {
  color: var(--ui-text-muted);
  font-size: 12px;
}
.thread-body {
  flex: 1;
  min-height: 0;
}
</style>
