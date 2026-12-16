<script setup lang="ts">
import { PButton, PChatThread, type ChatMessage } from '@brewflocktechnologies-ui/ui-kit'
import { useTemplateRef, watch } from 'vue'

/** The kit's thread with "Load earlier messages" above it. Other attributes go to the thread. */
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  messages: ChatMessage[]
  hasEarlier: boolean
  loadingEarlier?: boolean
  failed?: boolean
}>()
const emit = defineEmits<{ earlier: [] }>()

const root = useTemplateRef<HTMLDivElement>('root')
let asked = false
function load() {
  asked = true
  emit('earlier')
}
// Show what was just loaded: the new thread (below) starts at its end.
watch(
  () => props.messages[0]?.id,
  () => {
    if (!asked) return
    asked = false
    requestAnimationFrame(() => root.value?.querySelector('[role="log"]')?.scrollTo({ top: 0 }))
  },
  { flush: 'post' },
)
</script>

<template>
  <div ref="root" class="earlier-thread">
    <div v-if="hasEarlier" class="earlier">
      <PButton
        color="neutral"
        variant="link"
        size="xs"
        label="Load earlier messages"
        :loading="loadingEarlier"
        @click="load"
      />
      <span v-if="failed" role="alert">Earlier messages could not be loaded.</span>
    </div>
    <!-- The key: the kit takes any longer list for new messages (it announces them), so earlier ones start it anew. -->
    <PChatThread
      v-bind="$attrs"
      :key="messages[0]?.id"
      class="earlier-thread-messages"
      :messages="messages"
    />
  </div>
</template>

<style scoped>
.earlier-thread {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.earlier {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 4px;
}
.earlier-thread-messages {
  flex: 1;
  min-height: 0;
}
</style>
