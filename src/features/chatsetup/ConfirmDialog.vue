<script setup lang="ts">
import { PFormDialog } from '@brewflocktechnologies-ui/ui-kit'

defineProps<{ title: string; description: string; submitLabel: string; busy: boolean }>()
defineEmits<{ confirm: [] }>()
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="title"
    :description="description"
    :submit-label="submitLabel"
    :busy="busy"
    @submit="$emit('confirm')"
  />
</template>
