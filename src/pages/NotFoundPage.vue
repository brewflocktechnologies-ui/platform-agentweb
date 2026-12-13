<script setup lang="ts">
import { PErrorPage } from '@brewflocktechnologies-ui/ui-kit'
</script>

<template>
  <!-- The error page brings its own main landmark. -->
  <div class="app-view flex">
    <PErrorPage :status="404" to="/agents" />
  </div>
</template>
