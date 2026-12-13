<script setup lang="ts">
import { PAvatar, PButton, PPopover, usePlatformToast } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

defineProps<{ collapsed: boolean }>()

const session = useSessionStore()
const router = useRouter()
const { notify } = usePlatformToast()
const open = ref(false)

const name = computed(() => session.user?.name ?? '')
const status = computed(
  () => `${session.user?.role ?? ''} · ${session.online ? 'Online' : 'Offline'}`,
)

function settings() {
  open.value = false
  notify({ title: 'Coming soon', description: 'User settings are not part of this version.' })
}

async function logOut() {
  open.value = false
  session.signOut()
  await router.push('/login')
}
</script>

<template>
  <PPopover
    v-model:open="open"
    :content="{ side: 'top', align: 'start', alignOffset: 2, sideOffset: 0 }"
  >
    <PButton
      class="profile-trigger"
      :class="{ 'is-collapsed': collapsed }"
      color="neutral"
      variant="ghost"
    >
      <!-- The button is named by the text it shows, so speech control can find it. -->
      <span class="avatar-wrap" aria-hidden="true">
        <PAvatar class="bf-avatar" :alt="name" />
        <span class="status-dot" :class="{ offline: !session.online }" />
      </span>
      <span class="profile-meta" :class="{ 'sr-only': collapsed }">
        <strong>{{ name }}</strong>
        <span>{{ status }}</span>
      </span>
      <span class="sr-only">, account menu</span>
    </PButton>

    <template #content>
      <div class="bf-popover profile-menu">
        <PButton class="pop-item" color="neutral" variant="ghost" @click="session.toggleOnline()">
          <span>{{ session.online ? "You're online" : "You're offline" }}</span>
          <span class="pop-action">{{ session.online ? 'Go offline' : 'Go online' }}</span>
        </PButton>
        <div class="pop-divider" role="separator" />
        <PButton class="pop-item" color="neutral" variant="ghost" @click="settings">
          User Settings
        </PButton>
        <PButton class="pop-item danger" color="neutral" variant="ghost" @click="logOut">
          Log out
        </PButton>
      </div>
    </template>
  </PPopover>
</template>

<style scoped>
.profile-trigger {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  width: 100%;
  margin-top: auto;
  padding: 10px;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-bg-muted);
  text-align: left;
  cursor: pointer;
}
.profile-trigger:hover {
  background: var(--ui-bg-elevated);
}
.profile-trigger.is-collapsed {
  justify-content: center;
  padding: 6px;
  border-color: transparent;
  background: transparent;
}
.avatar-wrap {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
.status-dot {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 10px;
  height: 10px;
  border: 2px solid var(--ui-bg);
  border-radius: 50%;
  background: var(--bf-online);
  transition: background 0.25s;
}
.status-dot.offline {
  background: var(--ui-border-accented);
}
.profile-meta {
  overflow: hidden;
  line-height: normal;
  white-space: nowrap;
}
.profile-meta strong {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--ui-text);
}
.profile-meta span {
  display: block;
  font-size: 11px;
  font-weight: 400;
  color: var(--ui-text-muted);
}
.profile-menu {
  width: 222px;
  padding: 6px;
}
.pop-item {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  line-height: normal;
  color: var(--ui-text);
  cursor: pointer;
}
.pop-item:hover {
  background: var(--ui-bg-muted);
}
.pop-item.danger {
  color: var(--ui-error);
}
.pop-action {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-primary);
}
.pop-divider {
  height: 1px;
  margin: 4px 0;
  background: var(--ui-border);
}
</style>
