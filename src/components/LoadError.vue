<script setup lang="ts">
import { PButton, PEmptyState } from '@brewflocktechnologies-ui/ui-kit'

defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <PEmptyState kind="error" :title="message" role="alert">
    <template #actions>
      <PButton color="neutral" variant="outline" label="Try again" @click="$emit('retry')" />
    </template>
  </PEmptyState>
</template>
