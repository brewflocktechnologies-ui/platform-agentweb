<script setup lang="ts">
import { PButton, PTextarea } from '@brewflocktechnologies-ui/ui-kit'

const props = defineProps<{ customer: string }>()
const emit = defineEmits<{ send: [text: string] }>()
const draft = defineModel<string>({ required: true })

function send() {
  const text = draft.value.trim()
  if (!text) return
  emit('send', text)
  draft.value = ''
}

/** Enter sends; Shift + Enter is left alone, so it starts a new line. */
function onEnter(event: KeyboardEvent) {
  // Enter also confirms a word being composed by an input method.
  if (event.isComposing) return
  event.preventDefault()
  send()
}
</script>

<template>
  <form class="composer" @submit.prevent="send">
    <PTextarea
      v-model="draft"
      class="composer-input"
      variant="none"
      name="reply"
      :rows="2"
      :aria-label="`Reply to ${props.customer}`"
      :placeholder="`Write a reply to ${props.customer}... (Enter to send)`"
      @keydown.enter.exact="onEnter"
    />
    <div class="composer-foot">
      <span class="composer-hint">Shift + Enter for new line</span>
      <PButton class="bf-btn bf-btn-primary bf-btn-md" type="submit">Send Reply →</PButton>
    </div>
  </form>
</template>

<style scoped>
.composer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0 20px 18px;
  padding: 12px;
  border: 1px solid var(--ui-border-accented);
  border-radius: 12px;
  background: var(--ui-bg);
}
.composer:focus-within {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 3px var(--bf-primary-container);
}
.composer-input {
  width: 100%;
}
.composer-input :deep(textarea) {
  display: block;
  min-height: 44px;
  padding: 0;
  color: var(--ui-text);
  font-size: 13.5px;
  line-height: normal;
  resize: none;
  outline: none;
}
.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.composer-hint {
  font-size: 12px;
  color: var(--ui-text-muted);
}
@media (max-width: 479px) {
  .composer {
    margin: 0 12px 12px;
  }
  .composer-hint {
    visibility: hidden;
  }
}
</style>
