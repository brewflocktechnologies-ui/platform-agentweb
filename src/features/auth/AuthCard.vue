<script setup lang="ts">
import { PAuthCard, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api'
import { bffConfigured } from '@/api/bff'
import { safeNext } from './next'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ mode: 'login' | 'signup' }>()

const session = useSessionStore()
const router = useRouter()
const route = useRoute()
const { notify } = usePlatformToast()

// Demo values on the mock while developing. With the BFF and in a production build it starts empty, and no
// password is ever prefilled.
const demo = import.meta.env.DEV && !bffConfigured
const fullName = ref(demo ? 'Alex Morgan' : '')
const email = ref(demo ? 'alex@brewflock.ai' : '')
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
    : bffConfigured
      ? {
          title: 'Welcome Back',
          lead: 'Sign in to continue your AI workflow',
          submit: 'Log In →',
          divider: 'Or log in with',
          question: 'Accounts are created by your administrator.',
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

/** The buttons for other ways in: on the mock they log in; with the BFF only the password form does. */
function provider() {
  if (!bffConfigured) return void enter()
  notify({ title: 'Coming soon', description: 'Only e-mail and password sign-in is available.' })
}

async function enter() {
  if (busy.value) return
  busy.value = true
  try {
    await session.signIn(
      bffConfigured ? { username: email.value, password: password.value } : undefined,
    )
    await router.push(safeNext(route.query.next))
  } catch (error) {
    // The BFF's detail ("Wrong e-mail or password") is written to be shown
    notify({
      title: 'Sign-in failed',
      description: error instanceof ApiError ? error.message : 'Please try again.',
    })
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
    @provider="provider"
    @forgot="forgotPassword"
  />
</template>
