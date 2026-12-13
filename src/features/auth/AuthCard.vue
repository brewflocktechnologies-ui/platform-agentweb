<script setup lang="ts">
import {
  PButton,
  PCheckbox,
  PFormField,
  PInput,
  PSeparator,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import IconLock from '@/components/icons/IconLock.vue'
import IconMail from '@/components/icons/IconMail.vue'
import IconUser from '@/components/icons/IconUser.vue'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ mode: 'login' | 'signup' }>()

const session = useSessionStore()
const router = useRouter()
const { notify } = usePlatformToast()

// Demo values while developing. A production build starts empty, and no password is ever prefilled.
const fullName = ref(import.meta.env.DEV ? 'Alex Morgan' : '')
const email = ref(import.meta.env.DEV ? 'alex@brewflock.ai' : '')
const password = ref('')
const remember = ref(true)
const busy = ref(false)

const copy = computed(() =>
  props.mode === 'signup'
    ? {
        title: 'Join Brewflock',
        lead: 'Create your workspace in under a minute',
        submit: 'Create Account →',
        divider: 'Or sign up with',
        question: 'Already have an account?',
        switchLabel: 'Log In',
        switchTo: '/login',
      }
    : {
        title: 'Welcome Back',
        lead: 'Sign in to continue your AI workflow',
        submit: 'Log In →',
        divider: 'Or log in with',
        question: "Don't have an account?",
        switchLabel: 'Sign Up',
        switchTo: '/signup',
      },
)

const PROVIDERS = ['Google', 'GitHub', 'SSO']

// The form is swapped under the reader, so move focus to the new heading.
const heading = useTemplateRef<HTMLHeadingElement>('heading')
watch(
  () => props.mode,
  async () => {
    await nextTick()
    heading.value?.focus()
  },
)

async function enter() {
  if (busy.value) return
  busy.value = true
  try {
    await session.signIn()
    await router.push('/agents')
  } catch {
    notify({ title: 'Sign-in failed', description: 'Please try again.' })
  } finally {
    busy.value = false
  }
}

function forgotPassword() {
  notify({ title: 'Coming soon', description: 'Password reset is not part of this version.' })
}
</script>

<template>
  <div class="auth-card">
    <div class="card-emblem" aria-hidden="true">✦</div>
    <div class="card-head">
      <h2 ref="heading" tabindex="-1">{{ copy.title }}</h2>
      <p>{{ copy.lead }}</p>
    </div>

    <form :key="mode" @submit.prevent="enter">
      <PFormField v-if="mode === 'signup'" class="pill-field" label="Full name">
        <PInput
          v-model="fullName"
          class="bf-input pill-input"
          name="name"
          autocomplete="name"
          placeholder="Full name"
          required
        >
          <template #leading><IconUser width="16" height="16" /></template>
        </PInput>
      </PFormField>
      <PFormField class="pill-field" label="Email or username">
        <PInput
          v-model="email"
          class="bf-input pill-input"
          type="email"
          name="email"
          autocomplete="email"
          placeholder="Email or username"
          required
        >
          <template #leading><IconMail width="16" height="16" /></template>
        </PInput>
      </PFormField>
      <PFormField class="pill-field" label="Password">
        <PInput
          v-model="password"
          class="bf-input pill-input"
          type="password"
          name="password"
          :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'"
          placeholder="Password"
          required
        >
          <template #leading><IconLock width="16" height="16" /></template>
        </PInput>
      </PFormField>

      <div v-if="mode === 'login'" class="auth-row">
        <PCheckbox v-model="remember" class="remember" size="sm" label="Remember me" />
        <PButton class="bf-link-btn" variant="link" @click="forgotPassword">
          Forgot password?
        </PButton>
      </div>

      <PButton
        class="bf-btn bf-btn-primary bf-btn-block pill-submit"
        type="submit"
        :disabled="busy"
      >
        {{ copy.submit }}
      </PButton>
    </form>

    <div class="auth-divider">
      <PSeparator class="divider-line" decorative />
      <span>{{ copy.divider }}</span>
      <PSeparator class="divider-line" decorative />
    </div>

    <div class="sso-grid">
      <PButton
        v-for="provider in PROVIDERS"
        :key="provider"
        class="bf-btn bf-btn-outline"
        color="neutral"
        variant="outline"
        :disabled="busy"
        @click="enter"
      >
        {{ provider }}
      </PButton>
    </div>

    <p class="auth-switch">
      {{ copy.question }}
      <PButton class="bf-link-btn switch-link" variant="link" :to="copy.switchTo">
        {{ copy.switchLabel }}
      </PButton>
    </p>
  </div>
</template>

<style scoped>
.auth-card {
  padding: 32px;
  border: 1px solid var(--ui-border);
  border-radius: 24px;
  background: var(--ui-bg);
  box-shadow: var(--bf-shadow-lg);
}
.card-emblem {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin: 0 auto 14px;
  border-radius: 50%;
  background: var(--ui-primary);
  color: var(--ui-text-inverted);
  font-size: 18px;
}
.card-head {
  margin-bottom: 20px;
  text-align: center;
}
.card-head h2 {
  margin-bottom: 4px;
  font-size: 24px;
  font-weight: 700;
  outline: none;
}
.card-head p {
  font-size: 13px;
  color: var(--ui-text-muted);
}

.pill-field {
  --bf-radius-control: 9999px;

  margin-bottom: 12px;
}
/* The placeholders name the fields on screen; the labels stay for screen readers. */
.pill-field :deep([data-slot='labelWrapper']) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.pill-field :deep([data-slot='container']) {
  margin-top: 0;
}
.pill-input :deep(input) {
  height: 42px;
  padding: 0 16px 0 40px;
  background-color: var(--ui-bg-muted);
  color: var(--ui-text);
  font-size: 13.5px;
  transition:
    border-color 0.2s,
    box-shadow 0.2s,
    background-color 0.2s;
}
.pill-input :deep(input:focus-visible) {
  background-color: var(--ui-bg);
}
.pill-input :deep([data-slot='leading']) {
  padding-inline-start: 14px;
  color: var(--ui-text-muted);
  pointer-events: none;
}

.auth-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}
.remember :deep(label) {
  font-size: 13px;
  font-weight: 400;
  line-height: normal;
  color: var(--ui-text-muted);
  cursor: pointer;
}

.pill-submit {
  --bf-radius-control: 9999px;
}

.auth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0;
  font-size: 12px;
  color: var(--ui-text-muted);
  white-space: nowrap;
}
.divider-line {
  flex: 1;
}

.sso-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 18px;
}

.auth-switch {
  font-size: 13px;
  text-align: center;
  color: var(--ui-text-muted);
}
.switch-link {
  margin-left: 4px;
  font-weight: 700;
  vertical-align: baseline;
}
</style>
