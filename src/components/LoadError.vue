<script setup lang="ts">
import { PButton } from '@brewflocktechnologies-ui/ui-kit'

defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="load-error" role="alert">
    <p>{{ message }}</p>
    <PButton class="bf-link-btn" variant="link" @click="$emit('retry')">Try again</PButton>
  </div>
</template>

<style scoped>
.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px;
  font-size: 13px;
  text-align: center;
  color: var(--ui-text-muted);
}
</style>
