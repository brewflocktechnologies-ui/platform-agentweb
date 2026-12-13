<script setup lang="ts">
import { PThemeToggle } from '@brewflocktechnologies-ui/ui-kit'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import mascot from '@/assets/robot-mascot.png'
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
  <div class="app-view auth-shell">
    <div class="auth-blobs" aria-hidden="true">
      <div class="blob blob-1" />
      <div class="blob blob-2" />
    </div>

    <header class="auth-topbar">
      <div class="brand-pill">
        <span class="brand-dot" aria-hidden="true">✦</span>
        <span>Brewflock · AI</span>
      </div>
      <PThemeToggle />
    </header>

    <main id="main-content" class="auth-stage" :data-mode="mode">
      <div class="auth-story">
        <h1>{{ story.title[0] }}<br />{{ story.title[1] }}</h1>
        <p>{{ story.lead }}</p>
        <ul class="story-stats">
          <li v-for="stat in story.stats" :key="stat.value">
            <strong>{{ stat.value }}</strong>
            <span>{{ stat.note }}</span>
          </li>
        </ul>
        <div class="mascot-circle">
          <img :src="mascot" alt="Brewflock AI mascot" width="172" height="172" />
        </div>
      </div>

      <AuthCard class="auth-floating" :mode="shownMode" />
    </main>
  </div>
</template>

<style scoped>
.auth-shell {
  display: flex;
  overflow: hidden auto;
  padding: 28px 40px;
  background: var(--ui-bg-muted);
}
.auth-blobs {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.blob {
  position: absolute;
  border-radius: 50%;
}
.blob-1 {
  bottom: -180px;
  left: -120px;
  width: 520px;
  height: 520px;
  background: var(--bf-primary-container);
  opacity: 0.45;
}
.blob-2 {
  top: -90px;
  right: -80px;
  width: 340px;
  height: 340px;
  background: var(--bf-secondary-container);
  opacity: 0.5;
}

.auth-topbar {
  position: absolute;
  top: 22px;
  right: 28px;
  left: 28px;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.brand-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px 6px 8px;
  border: 1px solid var(--ui-border);
  border-radius: 9999px;
  background: var(--ui-bg);
  font-size: 14px;
  font-weight: 700;
}
.brand-dot {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--ui-primary);
  color: var(--ui-text-inverted);
  font-size: 12px;
}

.auth-stage {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  width: min(1040px, 100%);
  height: min(640px, calc(100vh - 56px));
  min-height: 540px;
  margin: auto;
}
.auth-story {
  position: absolute;
  top: 50%;
  left: 0;
  width: min(460px, 48%);
  transform: translateY(-50%);
  transition: left 0.68s var(--bf-ease);
}
.auth-stage[data-mode='signup'] .auth-story {
  left: calc(100% - min(460px, 48%));
}
.auth-story h1 {
  margin-bottom: 14px;
  font-size: 42px;
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.025em;
}
.auth-story p {
  margin-bottom: 22px;
  font-size: 15px;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.story-stats {
  display: flex;
  gap: 12px;
  margin-bottom: 26px;
}
.story-stats li {
  padding: 12px 18px;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-bg);
  box-shadow: var(--bf-shadow-sm);
}
.story-stats strong {
  display: block;
  margin-bottom: 2px;
  font-size: 14px;
  font-weight: 700;
  color: var(--ui-primary);
}
.story-stats span {
  font-size: 12px;
  color: var(--ui-text-muted);
}
.mascot-circle {
  display: grid;
  place-items: center;
  width: 210px;
  height: 210px;
  border: 1px solid var(--ui-border);
  border-radius: 50%;
  background: var(--ui-bg);
  box-shadow: var(--bf-shadow-md);
  animation: float-mascot 5s ease-in-out infinite;
}
.mascot-circle img {
  width: 172px;
  height: 172px;
  object-fit: contain;
}
@keyframes float-mascot {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8px);
  }
}

.auth-floating {
  position: absolute;
  top: 50%;
  left: calc(100% - min(420px, 46%));
  z-index: 4;
  width: min(420px, 46%);
  transform: translateY(-50%);
  transition: left 0.68s var(--bf-ease);
}
.auth-stage[data-mode='signup'] .auth-floating {
  left: 0;
}

/* Small screens: the card alone, centred. The story stays available to screen readers. */
@media (max-width: 979px) {
  .auth-shell {
    padding: 80px 16px 24px;
  }
  .auth-topbar {
    right: 16px;
    left: 16px;
  }
  .auth-stage {
    width: min(420px, 100%);
    height: auto;
    min-height: 0;
  }
  .auth-story {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .auth-floating,
  .auth-stage[data-mode='signup'] .auth-floating {
    position: static;
    width: 100%;
    transform: none;
  }
}
@media (max-width: 379px) {
  .auth-floating {
    padding: 24px 18px;
  }
}
</style>
