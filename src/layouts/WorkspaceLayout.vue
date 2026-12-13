<script setup lang="ts">
import { RouterView } from 'vue-router'
import AppSidebar from '@/features/shell/AppSidebar.vue'
import AppTopbar from '@/features/shell/AppTopbar.vue'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
</script>

<template>
  <div class="app-view workspace" :class="{ 'sidebar-collapsed': ui.sidebarCollapsed }">
    <AppSidebar :collapsed="ui.sidebarCollapsed" />
    <div class="main-area">
      <AppTopbar />
      <main id="main-content" class="pages" tabindex="-1">
        <RouterView v-slot="{ Component, route }">
          <Transition name="page" mode="out-in">
            <component :is="Component" :key="route.matched[1]?.path" />
          </Transition>
        </RouterView>
      </main>
    </div>
  </div>
</template>

<style scoped>
.workspace {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  grid-template-rows: 100%;
  background: var(--ui-bg-muted);
  transition:
    grid-template-columns 0.34s var(--bf-ease),
    background-color 0.35s var(--bf-ease);
}
.workspace.sidebar-collapsed {
  grid-template-columns: 74px minmax(0, 1fr);
}
.main-area {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.pages {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  outline: none;
}
</style>
