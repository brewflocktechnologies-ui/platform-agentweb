<script setup lang="ts">
import { PButton, useThemeMode } from '@brewflocktechnologies-ui/ui-kit'
import IconMoon from '@/components/icons/IconMoon.vue'
import IconSun from '@/components/icons/IconSun.vue'

const { preference, resolved } = useThemeMode()

function toggle() {
  preference.value = resolved.value === 'dark' ? 'light' : 'dark'
}
</script>

<template>
  <PButton
    class="bf-icon-btn bf-theme-btn"
    color="neutral"
    variant="ghost"
    title="Switch Light / Dark Mode"
    aria-label="Switch theme"
    :aria-pressed="resolved === 'dark'"
    @click="toggle"
  >
    <IconSun v-if="resolved === 'dark'" width="17" height="17" />
    <IconMoon v-else width="17" height="17" />
  </PButton>
</template>
