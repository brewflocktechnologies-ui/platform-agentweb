<script setup lang="ts">
import { PButton } from '@brewflocktechnologies-ui/ui-kit'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

const router = useRouter()
const session = useSessionStore()

async function enter() {
  await session.signIn()
  await router.push('/agents')
}
</script>

<template>
  <div class="app-view grid place-items-center">
    <PButton class="bf-btn bf-btn-primary" @click="enter">Log In →</PButton>
  </div>
</template>
