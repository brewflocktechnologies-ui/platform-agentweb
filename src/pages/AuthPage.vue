<script setup lang="ts">
import {
  PAuthStory,
  PBrandMark,
  PSplitAuthLayout,
  PThemeToggle,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import mascot from '@/assets/robot-mascot.webp'
import AuthCard from '@/features/auth/AuthCard.vue'

type Mode = 'login' | 'signup'

const route = useRoute()

// The route changes before this screen has faded out, so keep the last mode it had.
const mode = ref<Mode>(route.meta.mode ?? 'login')
// The two halves start sliding at once; their words change shortly after, part way across.
const shownMode = ref<Mode>(mode.value)
let swap: ReturnType<typeof setTimeout> | undefined

watch(
  () => route.meta.mode,
  (next) => {
    if (!next || next === mode.value) return
    mode.value = next
    clearTimeout(swap)
    swap = setTimeout(() => (shownMode.value = next), 150)
  },
)
onBeforeUnmount(() => clearTimeout(swap))

const story = computed(() =>
  shownMode.value === 'signup'
    ? {
        title: ['Build your AI', 'Frontline.'],
        lead: 'Launch custom AI agents, organize knowledge, and collaborate in real time.',
        stats: [
          { value: '3 AI Agents', note: 'Ready to deploy' },
          { value: 'Live Inbox', note: 'Human handoff' },
        ],
      }
    : {
        title: ['Meet your AI', 'Support Team.'],
        lead: 'Autonomous triage, live human handoff, and cited answers in one calm workspace.',
        stats: [
          { value: '1.2s Avg Reply', note: 'Autonomous AI' },
          { value: '96.8% Accuracy', note: 'Cited Sources' },
        ],
      },
)
</script>

<template>
  <PSplitAuthLayout class="app-view" :flipped="mode === 'signup'">
    <template #brand>
      <PBrandMark mark="✦" name="Brewflock · AI" variant="pill" />
    </template>
    <template #actions>
      <PThemeToggle />
    </template>
    <template #story>
      <PAuthStory :title="story.title" :lead="story.lead" :stats="story.stats">
        <template #media>
          <img class="mascot" :src="mascot" alt="Brewflock AI mascot" width="172" height="172" />
        </template>
      </PAuthStory>
    </template>
    <AuthCard :mode="shownMode" />
  </PSplitAuthLayout>
</template>

<style scoped>
.mascot {
  width: 172px;
  height: 172px;
  object-fit: contain;
}
</style>
