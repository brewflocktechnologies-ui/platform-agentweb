<script setup lang="ts">
import { PButton, PFormDialog, announce, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import type { ChatSite } from '@/api'
import { embedSnippet } from './chatsetup'

const props = defineProps<{ site: ChatSite }>()
const open = defineModel<boolean>('open', { required: true })
const { notify } = usePlatformToast()
const snippet = computed(() => embedSnippet(props.site.publicKey))

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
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
    <p class="site-key">
      <code data-testid="widget-key">{{ site.publicKey }}</code>
      <PButton
        color="neutral"
        variant="outline"
        label="Copy key"
        @click="copy(site.publicKey, 'Widget key')"
      />
    </p>
    <p class="site-note">
      Put this tag on the pages that may show the chat. Each page's origin must be one of the site's
      allowed origins. The widget and API addresses come from this app's settings (see
      .env.example).
    </p>
    <pre class="site-snippet" tabindex="0" aria-label="Embed snippet">{{ snippet }}</pre>
    <PButton
      color="neutral"
      variant="outline"
      label="Copy snippet"
      @click="copy(snippet, 'Snippet')"
    />
  </PFormDialog>
</template>

<style scoped>
.site-key {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  margin: 0 0 0.75rem;
}
.site-note {
  margin: 0 0 0.5rem;
  color: var(--ui-text-muted);
  font-size: 0.85em;
}
.site-snippet {
  margin: 0 0 0.75rem;
  padding: 0.75rem;
  overflow-x: auto;
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  font-size: 0.8em;
}
</style>
