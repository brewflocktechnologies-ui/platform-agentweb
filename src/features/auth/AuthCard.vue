<script setup lang="ts">
import { PAuthCard, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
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
  <PAuthCard
    v-model:name="fullName"
    v-model:email="email"
    v-model:password="password"
    v-model:remember="remember"
    mark="✦"
    :title="copy.title"
    :lead="copy.lead"
    :submit-label="copy.submit"
    :divider-label="copy.divider"
    :providers="PROVIDERS"
    :switch-prompt="copy.question"
    :switch-label="copy.switchLabel"
    :switch-to="copy.switchTo"
    :ask-name="mode === 'signup'"
    :show-options="mode === 'login'"
    :password-autocomplete="mode === 'signup' ? 'new-password' : 'current-password'"
    :busy="busy"
    @submit="enter"
    @provider="enter"
    @forgot="forgotPassword"
  />
</template>
