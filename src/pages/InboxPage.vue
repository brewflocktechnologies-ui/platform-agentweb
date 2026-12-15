<script setup lang="ts">
import WorkspaceGate from '@/components/WorkspaceGate.vue'
import InboxWork from '@/features/inbox/InboxWork.vue'
</script>

<template>
  <div class="screen-page inbox-page">
    <WorkspaceGate v-slot="{ workspaceId }" permission="chat.agent">
      <InboxWork :workspace-id="workspaceId" />
    </WorkspaceGate>
  </div>
</template>

<style scoped>
.inbox-page {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}
</style>
