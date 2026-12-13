<script setup lang="ts">
import {
  PButton,
  PChatMessage,
  PSkeleton,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { Conversation, Message } from '@/api'
import LoadError from '@/components/LoadError.vue'
import { useMessagesQuery, useSendMessage, useTakeOver } from '@/queries/inbox'
import { useSessionStore } from '@/stores/session'
import { STATE_LABEL } from './inbox'
import ReplyBox from './ReplyBox.vue'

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

const bubble = (message: Message) => ({
  id: message.id,
  role: message.author === 'customer' ? ('user' as const) : ('assistant' as const),
  side: message.author === 'customer' ? ('left' as const) : ('right' as const),
  parts: [{ type: 'text' as const, text: message.text }],
})

const scroller = useTemplateRef<HTMLDivElement>('scroller')
watch(
  () => [props.conversation.id, messages.data.value?.length],
  async () => {
    await nextTick()
    scroller.value?.scrollTo({ top: scroller.value.scrollHeight })
  },
  { immediate: true },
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
  <section class="thread" :aria-label="`Conversation with ${conversation.customer}`">
    <header class="thread-head">
      <slot name="back" />
      <div class="thread-title">
        <h2>{{ conversation.customer }}</h2>
        <p>Web chat · {{ status }}</p>
      </div>
      <PButton
        v-if="!mine && !resolved"
        class="bf-btn bf-btn-outline"
        color="neutral"
        variant="outline"
        @click="take"
      >
        Take over chat
      </PButton>
    </header>

    <div ref="scroller" class="thread-messages" tabindex="0" role="region" aria-label="Messages">
      <LoadError
        v-if="messages.isError.value"
        message="Messages could not be loaded."
        @retry="messages.refetch()"
      />
      <div v-else-if="messages.isPending.value" class="messages-loading" role="status">
        <span class="sr-only">Loading messages</span>
        <PSkeleton v-for="n in 3" :key="n" class="h-12 w-2/3" />
      </div>
      <template v-else>
        <PChatMessage
          v-for="message in messages.data.value"
          :key="message.id"
          class="bf-message"
          :class="message.author === 'customer' ? 'from-customer' : 'from-team'"
          v-bind="bubble(message)"
        >
          <template #content>
            <span class="sr-only">{{ AUTHOR[message.author] }}: </span>
            <span class="message-text">{{ message.text }}</span>
          </template>
        </PChatMessage>
      </template>
    </div>

    <div v-if="!resolved && conversation.aiHandling" class="handoff">
      <span>✦ <strong>Demo Support AI</strong> is answering this chat</span>
      <PButton class="bf-btn bf-btn-primary bf-btn-sm" @click="take">Hand to my team</PButton>
    </div>
    <div v-else-if="!resolved && mine" class="handoff">
      <span
        >✓ <strong>{{ session.user?.name }}</strong> took over this conversation</span
      >
    </div>

    <ReplyBox v-model="draft" :customer="conversation.customer" @send="send" />
  </section>
</template>

<style scoped>
.thread {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--bf-surface);
}
.thread-head {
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
  font-size: 12px;
  color: var(--ui-text-muted);
}
.thread-messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  overflow-y: auto;
  padding: 20px;
}
.thread-messages:focus-visible {
  outline-offset: -3px;
}
.messages-loading {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.bf-message {
  flex-shrink: 0;
  animation: message-in 0.25s var(--bf-ease);
}
.bf-message :deep([data-slot='container']) {
  max-width: 72%;
  padding-bottom: 0;
}
.bf-message :deep([data-slot='body']),
.bf-message :deep([data-slot='content']) {
  width: auto;
}
.bf-message.from-team :deep([data-slot='container']) {
  margin-inline-start: auto;
}
.bf-message :deep([data-slot='content']) {
  min-height: 0;
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 13.5px;
  line-height: 1.5;
  box-shadow: none;
}
.bf-message.from-customer :deep([data-slot='content']) {
  border: 1px solid var(--ui-border);
  background: var(--ui-bg);
  color: var(--ui-text);
}
.bf-message.from-team :deep([data-slot='content']) {
  background: var(--bf-primary-container);
  color: var(--bf-on-primary-container);
}
.message-text {
  white-space: pre-wrap;
}
@keyframes message-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.handoff {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 20px 12px;
  padding: 10px 14px;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-bg-muted);
  font-size: 12.5px;
}
</style>
