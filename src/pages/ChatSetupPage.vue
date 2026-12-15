<script setup lang="ts">
import { PPageHeader, PTabs } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import WorkspaceGate from '@/components/WorkspaceGate.vue'
import AgentsPanel from '@/features/chatsetup/AgentsPanel.vue'
import InboxesPanel from '@/features/chatsetup/InboxesPanel.vue'
import SitesPanel from '@/features/chatsetup/SitesPanel.vue'

const tab = ref('inboxes')
const TABS = [
  { label: 'Inboxes', value: 'inboxes' },
  { label: 'Widget sites', value: 'sites' },
  { label: 'Agents', value: 'agents' },
]
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Chat setup"
      description="Inboxes, widget sites and agents of a workspace."
    />
    <WorkspaceGate v-slot="{ workspaceId }" permission="chat.configure">
      <PTabs v-model="tab" class="bf-tabs" :items="TABS">
        <template #content="{ item }">
          <InboxesPanel v-if="item.value === 'inboxes'" :workspace-id="workspaceId" />
          <SitesPanel v-else-if="item.value === 'sites'" :workspace-id="workspaceId" />
          <AgentsPanel v-else :workspace-id="workspaceId" />
        </template>
      </PTabs>
    </WorkspaceGate>
  </section>
</template>
