<script setup lang="ts">
import { PButton, PSlideover } from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import IconSidebar from '@/components/icons/IconSidebar.vue'
import { useIsNarrow } from '@/composables/useIsNarrow'
import AppSidebar from '@/features/shell/AppSidebar.vue'
import AppTopbar from '@/features/shell/AppTopbar.vue'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const route = useRoute()
const narrow = useIsNarrow()

const menuOpen = ref(false)
watch([() => route.path, narrow], () => (menuOpen.value = false))
</script>

<template>
  <div class="app-view workspace" :class="{ 'sidebar-collapsed': ui.sidebarCollapsed }">
    <AppSidebar v-if="!narrow" :collapsed="ui.sidebarCollapsed" />
    <div class="main-area">
      <AppTopbar>
        <template v-if="narrow" #start>
          <PSlideover
            v-model:open="menuOpen"
            side="left"
            title="Menu"
            description="Workspace navigation and your account."
          >
            <PButton
              class="bf-icon-btn"
              color="neutral"
              variant="ghost"
              aria-label="Open menu"
              :aria-expanded="menuOpen"
            >
              <IconSidebar width="16" height="16" />
            </PButton>
            <template #content>
              <div class="bf-drawer">
                <AppSidebar :collapsed="false" drawer @navigate="menuOpen = false" />
              </div>
            </template>
          </PSlideover>
        </template>
      </AppTopbar>
      <main id="main-content" class="pages" tabindex="-1">
        <RouterView v-slot="{ Component, route: current }">
          <Transition name="page" mode="out-in">
            <component :is="Component" :key="current.matched[1]?.path" />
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
@media (max-width: 979px) {
  .workspace,
  .workspace.sidebar-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }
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
