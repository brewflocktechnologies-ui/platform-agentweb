<script setup lang="ts">
import { mountAnnouncer, usePageAnnouncer } from '@brewflocktechnologies-ui/ui-kit'
import { nextTick, onMounted, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'

const route = useRoute()
const { announcePage } = usePageAnnouncer({ titleSuffix: ' · Brewflock' })

onMounted(mountAnnouncer)

// Only a change of page is announced: picking another conversation must not move the focus.
watch(
  () => route.meta.title,
  async (title) => {
    if (!title) return
    await nextTick()
    announcePage(title)
  },
)
</script>

<template>
  <RouterView v-slot="{ Component, route: current }">
    <Transition name="view">
      <component :is="Component" :key="current.meta.view" />
    </Transition>
  </RouterView>
</template>
