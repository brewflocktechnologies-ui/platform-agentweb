<script setup lang="ts">
import { PButton, PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed, onScopeDispose, ref } from 'vue'
import type { ChatSite } from '@/api'
import { embedSnippet } from './chatsetup'

const props = defineProps<{ site: ChatSite }>()
const open = defineModel<boolean>('open', { required: true })
const { notify } = usePlatformToast()
const snippet = computed(() => embedSnippet(props.site.publicKey))

// Which of the two copy buttons says "Copied" right now, for two seconds
const copied = ref<'key' | 'snippet' | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(timer))

async function copy(which: 'key' | 'snippet') {
  const [text, what] =
    which === 'key' ? [props.site.publicKey, 'Widget key'] : [snippet.value, 'Snippet']
  try {
    await navigator.clipboard.writeText(text)
    copied.value = which
    clearTimeout(timer)
    timer = setTimeout(() => (copied.value = null), 2000)
    announce(`${what} copied`)
  } catch {
    notify({ title: 'Not copied', description: 'Select the text and copy it yourself.' })
  }
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="`${site.name}: widget key`"
    description="The key names this site to the widget. It is not a secret: the allowed origins decide who may use it."
    submit-label="Done"
    @submit="open = false"
  >
    <div class="site-block">
      <div class="site-head">
        <span class="site-label">Widget key</span>
        <PButton
          color="neutral"
          variant="outline"
          :label="copied === 'key' ? '✓ Copied' : 'Copy key'"
          @click="copy('key')"
        />
      </div>
      <code class="site-code" data-testid="widget-key">{{ site.publicKey }}</code>
    </div>
    <div class="site-block">
      <div class="site-head">
        <span class="site-label">Embed snippet</span>
        <PButton
          color="neutral"
          variant="outline"
          :label="copied === 'snippet' ? '✓ Copied' : 'Copy snippet'"
          @click="copy('snippet')"
        />
      </div>
      <pre
        class="site-code site-snippet"
        role="textbox"
        aria-readonly="true"
        aria-multiline="true"
        tabindex="0"
        aria-label="Embed snippet"
        >{{ snippet }}</pre>
      <p class="site-note">
        Put this tag on the pages that may show the chat. Each page's origin must be one of the
        site's allowed origins.
      </p>
    </div>
  </PFormDialog>
</template>

<style scoped>
.site-block {
  margin-bottom: 1rem;
}
.site-head {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}
.site-label {
  font-size: 0.9em;
  font-weight: 500;
}
.site-code {
  display: block;
  margin: 0;
  padding: 0.625rem 0.75rem;
  border-radius: 0.75rem;
  background: var(--ui-bg-muted);
  font-size: 0.85em;
  /* wrap long lines: nothing scrolls sideways */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.site-note {
  margin: 0.5rem 0 0;
  color: var(--ui-text-muted);
  font-size: 0.85em;
}
</style>
