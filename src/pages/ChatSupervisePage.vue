<script setup lang="ts">
import { PPageHeader, PTabs } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import WorkspaceGate from '@/components/WorkspaceGate.vue'
import { useChatContext } from '@/composables/useChatContext'
import AgentsTable from '@/features/chatsupervise/AgentsTable.vue'
import SuperviseConversations from '@/features/chatsupervise/SuperviseConversations.vue'
import { useRealtime } from '@/realtime/useRealtime'

// Live updates for both tabs. A supervisor who is not an agent gets `queue.changed` only; a 404 leaves polling.
const chat = useChatContext()
useRealtime(() => chat.chatEnabled.value === true && chat.can('chat.supervise'))

const tab = ref('conversations')
const TABS = [
  { label: 'Conversations', value: 'conversations' },
  { label: 'Agents', value: 'agents' },
]
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Supervise chat"
      description="All conversations of a workspace and how its agents are doing."
    />
    <WorkspaceGate v-slot="{ workspaceId }" permission="chat.supervise">
      <PTabs v-model="tab" class="bf-tabs" :items="TABS">
        <template #content="{ item }">
          <SuperviseConversations
            v-if="item.value === 'conversations'"
            :workspace-id="workspaceId"
          />
          <AgentsTable v-else :workspace-id="workspaceId" caption="Agents and their load" />
        </template>
      </PTabs>
    </WorkspaceGate>
  </section>
</template>
