<script setup lang="ts">
import { PButton, PEmptyState, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import type { ChatQueueEntry } from '@/api/areas/chatTypes'
import { chatError } from '@/features/chat/chatErrors'
import { useClaimEntry } from '@/queries/chatWork'
import { shortAge } from '@/utils/format'

const props = defineProps<{ workspaceId: string; entry: ChatQueueEntry; inboxName: string }>()
const emit = defineEmits<{ claimed: [] }>()
const claim = useClaimEntry(() => props.workspaceId)
const { notify } = usePlatformToast()

function take() {
  if (claim.isPending.value) return
  claim.mutate(props.entry.id, {
    onSuccess: () => {
      announce('You took this conversation')
      emit('claimed')
    },
    onError: (e) => notify({ title: 'Not taken', description: chatError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <section class="waiting" aria-label="Waiting conversation">
    <PEmptyState
      kind="no-messages"
      :title="`${entry.customerDisplayName ?? 'A customer'} is waiting`"
      :description="`${entry.subject ?? 'No subject'} · ${inboxName} · waiting ${shortAge(entry.queuedAt)}`"
    >
      <template #actions>
        <PButton class="bf-btn bf-btn-primary" :loading="claim.isPending.value" @click="take">
          Claim this conversation
        </PButton>
      </template>
    </PEmptyState>
  </section>
</template>
