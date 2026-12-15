<script setup lang="ts">
import { PButton } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'

const props = defineProps<{ size: number; total: number; noun: string }>()
const page = defineModel<number>('page', { required: true })

const first = computed(() => (props.total === 0 ? 0 : page.value * props.size + 1))
const last = computed(() => Math.min(props.total, (page.value + 1) * props.size))
const hasNext = computed(() => last.value < props.total)
</script>

<template>
  <nav class="pager-bar" :aria-label="`${noun} pages`">
    <p role="status">{{ first }}–{{ last }} of {{ total }} {{ noun }}</p>
    <PButton
      color="neutral"
      variant="outline"
      label="Previous"
      :disabled="page === 0"
      @click="page -= 1"
    />
    <PButton
      color="neutral"
      variant="outline"
      label="Next"
      :disabled="!hasNext"
      @click="page += 1"
    />
  </nav>
</template>
