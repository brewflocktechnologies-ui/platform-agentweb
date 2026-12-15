<script setup lang="ts">
import { PInput, PPageHeader } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import WorkspaceGate from '@/components/WorkspaceGate.vue'
import AgentsTable from '@/features/chatsupervise/AgentsTable.vue'

const search = ref('')
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Human Agents"
      description="The people behind your AI: who picks up when a conversation needs a human. Only supervisors see this list."
    >
      <template #actions>
        <PInput
          v-model="search"
          class="bf-input search-box"
          type="search"
          name="people-search"
          autocomplete="off"
          placeholder="Search people..."
          aria-label="Search people"
        />
      </template>
    </PPageHeader>

    <WorkspaceGate v-slot="{ workspaceId }" permission="chat.supervise">
      <AgentsTable :workspace-id="workspaceId" :search="search" caption="Human agents" />
    </WorkspaceGate>
  </section>
</template>

<style scoped>
.search-box {
  width: 260px;
}
@media (max-width: 599px) {
  .search-box {
    width: 100%;
  }
}
</style>
