<script setup lang="ts">
import { PButton, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { ChatAssignment } from '@/api/areas/chatTypes'
import { chatError } from '@/features/chat/chatErrors'
import { secondsLeft, splitOffers } from '@/features/inbox/inbox'
import { useAcceptOffer, useDeclineOffer } from '@/queries/chatWork'
import { useWorkspaceStore } from '@/stores/workspace'
import { useNow } from './useNow'

const props = defineProps<{ workspaceId: string; offers: ChatAssignment[] }>()
const router = useRouter()
const { notify } = usePlatformToast()
const accept = useAcceptOffer()
const decline = useDeclineOffer()
const workspaces = useWorkspaceStore()
const now = useNow()

const split = computed(() => splitOffers(props.offers, now.value))
// An offer that ran out disappears with a note.
const notes = ref<Array<{ id: string; text: string }>>([])
function note(o: ChatAssignment) {
  if (notes.value.some((n) => n.id === o.id)) return
  const text = `The offer from ${o.customerDisplayName ?? 'a customer'} expired.`
  notes.value.push({ id: o.id, text })
  announce(text)
}
// An offer can run out in two ways: still listed with no time left, or already dropped by the list (the server
// expires it, and the next fetch can come before this page's clock ticks over). An offer that goes while it still
// had time left was answered here or elsewhere: no note.
const known = new Map<string, ChatAssignment>()
watch(
  [() => props.offers, now],
  ([offers]) => {
    for (const o of split.value.expired) note(o)
    const listed = new Set(offers.map((o) => o.id))
    for (const o of offers) known.set(o.id, o)
    for (const [id, o] of known) {
      if (listed.has(id)) continue
      known.delete(id)
      if (o.offerExpiresAt !== null && secondsLeft(o, Date.now()) === 0) note(o)
    }
  },
  { immediate: true },
)

const who = (o: ChatAssignment) => o.customerDisplayName ?? 'A customer'

function answer(o: ChatAssignment, accepted: boolean) {
  const run = accepted ? accept : decline
  if (run.isPending.value) return
  run.mutate(o, {
    onSuccess: () => {
      announce(accepted ? `You took the chat with ${who(o)}` : 'Offer declined')
      if (!accepted) return
      // The Inbox shows the selected workspace
      workspaces.select(o.workspaceId)
      void router.push(`/inbox/${o.conversationId}`)
    },
    onError: (e) =>
      notify({
        title: accepted ? 'Not accepted' : 'Not declined',
        description: chatError(e, 'Please try again.'),
      }),
  })
}
</script>

<template>
  <div v-if="split.live.length || notes.length" class="offers">
    <section
      v-for="o in split.live"
      :key="o.id"
      class="offer"
      :aria-label="`Chat offer from ${who(o)}`"
    >
      <div class="offer-text">
        <strong>New chat: {{ who(o) }}</strong>
        <span class="muted">{{ o.subject ?? 'No subject' }}</span>
        <span class="muted">Expires in {{ secondsLeft(o, now) }} s</span>
      </div>
      <div class="offer-actions">
        <PButton
          class="bf-btn bf-btn-primary bf-btn-sm"
          :aria-label="`Accept chat from ${who(o)}`"
          :loading="accept.isPending.value"
          @click="answer(o, true)"
        >
          Accept
        </PButton>
        <PButton
          class="bf-btn bf-btn-outline bf-btn-sm"
          color="neutral"
          variant="outline"
          :aria-label="`Decline chat from ${who(o)}`"
          :disabled="decline.isPending.value"
          @click="answer(o, false)"
        >
          Decline
        </PButton>
      </div>
    </section>
    <p v-for="n in notes" :key="n.id" class="muted offer-note" role="status">
      {{ n.text }}
      <PButton
        color="neutral"
        variant="link"
        size="xs"
        :aria-label="`Dismiss: ${n.text}`"
        @click="notes = notes.filter((x) => x.id !== n.id)"
      >
        Dismiss
      </PButton>
    </p>
  </div>
</template>

<style scoped>
.offers {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--ui-border);
}
.offer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border: 2px solid var(--ui-primary);
  border-radius: 10px;
  background: var(--ui-bg-elevated);
}
.offer-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.offer-actions {
  display: flex;
  gap: 8px;
}
.muted {
  color: var(--ui-text-muted);
}
.offer-note {
  margin: 0;
  font-size: 0.875rem;
}
</style>
