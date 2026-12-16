<script setup lang="ts">
import { PBadge, PButton, type ChatMessage } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { ChatConversation, ChatInbox } from '@/api'
import EarlierThread from '@/components/EarlierThread.vue'
import { useEarlierSupervisedMessages, useSupervisedMessagesQuery } from '@/queries/chatSupervise'
import CloseDialog from './CloseDialog.vue'
import { canAct, CLOSE_REASON, inboxName, personName, stateLabel, type NameBook } from './supervise'
import TransferDialog from './TransferDialog.vue'

const props = defineProps<{
  workspaceId: string
  conversation: ChatConversation
  inboxes: ChatInbox[] | undefined
  names: NameBook | undefined
}>()
defineEmits<{ back: [] }>()

const history = useSupervisedMessagesQuery(
  () => props.workspaceId,
  () => props.conversation.id,
)
const earlier = useEarlierSupervisedMessages(() => props.workspaceId)
// Seqs start at 1, so a first message past it has earlier ones (until the server says there are none).
const firstSeq = computed(() => history.data.value?.items[0]?.seq ?? 0)
const hasEarlier = computed(() => firstSeq.value > 1 && earlier.data.value?.hasMore !== false)
const loadEarlier = () =>
  earlier.mutate({ conversationId: props.conversation.id, beforeSeq: firstSeq.value })
const closing = ref(false)
const moving = ref(false)
const customer = computed(() => props.conversation.customer?.displayName ?? 'Customer')
const thread = computed<ChatMessage[]>(() =>
  (history.data.value?.items ?? []).map((m) => ({
    id: m.id,
    author: m.senderType === 'CUSTOMER' ? 'customer' : 'agent',
    name: m.senderType === 'CUSTOMER' ? customer.value : personName(m.participantId, props.names),
    text: m.body,
    at: m.createdAt,
  })),
)
const state = computed(() =>
  history.isError.value
    ? 'error'
    : history.isPending.value
      ? 'loading'
      : thread.value.length === 0
        ? 'empty'
        : 'ready',
)
</script>

<template>
  <section class="supervise-thread" :aria-label="`Conversation with ${customer}`">
    <header class="supervise-thread-head">
      <div>
        <h2 class="supervise-thread-title">{{ conversation.subject ?? 'No subject' }}</h2>
        <p class="supervise-thread-meta">
          {{ customer }} · {{ inboxName(conversation.inboxId, inboxes) }} ·
          <PBadge class="bf-badge" :label="stateLabel(conversation, names)" />
          <template v-if="conversation.closeReason">
            · {{ CLOSE_REASON[conversation.closeReason] }}
          </template>
        </p>
        <p class="sr-only">You are reading this conversation. You cannot reply from here.</p>
      </div>
      <div class="supervise-thread-actions">
        <PButton color="neutral" variant="outline" label="Back to list" @click="$emit('back')" />
        <PButton
          v-if="canAct(conversation)"
          color="neutral"
          variant="outline"
          label="Move to inbox"
          @click="moving = true"
        />
        <PButton
          v-if="canAct(conversation)"
          color="error"
          variant="outline"
          label="Close conversation"
          @click="closing = true"
        />
      </div>
    </header>
    <EarlierThread
      :key="conversation.id"
      :messages="thread"
      :state="state"
      :label="`Messages with ${customer}`"
      :has-earlier="hasEarlier"
      :loading-earlier="earlier.isPending.value"
      :failed="earlier.isError.value"
      @earlier="loadEarlier"
      @retry="history.refetch()"
    />
    <CloseDialog v-if="closing" v-model:open="closing" :workspace-id :conversation />
    <TransferDialog
      v-if="moving"
      v-model:open="moving"
      :workspace-id
      :conversation
      :inboxes="inboxes ?? []"
    />
  </section>
</template>

<style scoped>
.supervise-thread {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.supervise-thread-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
}
.supervise-thread-title {
  font-size: 1.125rem;
  font-weight: 600;
}
.supervise-thread-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.supervise-thread-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
