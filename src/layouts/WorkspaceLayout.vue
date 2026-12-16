<script setup lang="ts">
import { PNavDrawer, PWorkspaceLayout } from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useChatAlerts } from '@/composables/useChatAlerts'
import { useTenantStore } from '@/stores/tenant'
import { RouterView, useRoute } from 'vue-router'
import { useIsNarrow } from '@/composables/useIsNarrow'
import AppSidebar from '@/features/shell/AppSidebar.vue'
import AppTopbar from '@/features/shell/AppTopbar.vue'
import OfferCards from '@/features/chatwork/OfferCards.vue'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const route = useRoute()
const narrow = useIsNarrow()

// Keep the chosen tenant if the person still belongs to it, else the first one
const tenants = useActiveTenant()
const tenantStore = useTenantStore()
watch(
  () => tenants.tenants.value,
  (list) => list.length > 0 && tenantStore.ensure(list.map((t) => t.tenantId)),
  { immediate: true },
)

// Heartbeat, offers, Inbox bubble, tab title and chime for every page, mounted once here
const { workspaceId: chatWorkspaceId, offers } = useChatAlerts()

const menuOpen = ref(false)
watch([() => route.path, narrow], () => (menuOpen.value = false))
</script>

<template>
  <PWorkspaceLayout class="app-view" :collapsed="ui.sidebarCollapsed">
    <template v-if="!narrow" #sidebar>
      <AppSidebar :collapsed="ui.sidebarCollapsed" />
    </template>
    <template #topbar>
      <AppTopbar>
        <template v-if="narrow" #start>
          <PNavDrawer
            v-model:open="menuOpen"
            title="Menu"
            description="Workspace navigation and your account."
          >
            <AppSidebar :collapsed="false" drawer @navigate="menuOpen = false" />
          </PNavDrawer>
        </template>
      </AppTopbar>
      <!-- Under the top bar, not in the page: an offer must be seen wherever the agent is. -->
      <OfferCards
        v-if="chatWorkspaceId"
        :key="chatWorkspaceId"
        :workspace-id="chatWorkspaceId"
        :offers="offers"
      />
    </template>
    <RouterView v-slot="{ Component, route: current }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="current.matched[1]?.path" />
      </Transition>
    </RouterView>
  </PWorkspaceLayout>
</template>
