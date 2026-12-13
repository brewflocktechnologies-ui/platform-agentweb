<script setup lang="ts">
import { PErrorPage } from '@brewflocktechnologies-ui/ui-kit'
</script>

<template>
  <main id="main-content" class="app-view flex" tabindex="-1">
    <PErrorPage :status="404" to="/agents" />
  </main>
</template>
