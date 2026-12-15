<script setup lang="ts">
import { PAgentStatusMenu, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import type { ChatAgent } from '@/api/areas/chatTypes'
import { chatError } from '@/features/chat/chatErrors'
import { presenceOf, statusOf, type PresenceShown } from '@/features/inbox/inbox'
import { useSetMyStatus } from '@/queries/chatWork'

const props = defineProps<{ workspaceId: string; agent: ChatAgent }>()
const set = useSetMyStatus(() => props.workspaceId)
const { notify } = usePlatformToast()

function change(presence: PresenceShown) {
  if (set.isPending.value) return
  set.mutate(statusOf(presence), {
    onSuccess: () => announce(`Your status is ${presence}`),
    onError: (e) =>
      notify({ title: 'Status not changed', description: chatError(e, 'Please try again.') }),
  })
}
</script>

<template>
  <div class="agent-status">
    <PAgentStatusMenu :model-value="presenceOf(agent.status)" @update:model-value="change" />
    <span class="muted">
      {{ agent.activeCount }} of {{ agent.maxConcurrent }} conversations<template
        v-if="agent.status !== 'AVAILABLE'"
      >
        · you get no offers and cannot claim while not online</template
      >
    </span>
  </div>
</template>

<style scoped>
.agent-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.muted {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
</style>
