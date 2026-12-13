<script setup lang="ts">
import { PBadge, PButton, PInput } from '@brewflocktechnologies-ui/ui-kit'
import type { Conversation } from '@/api'
import type { InboxSort } from '@/stores/ui'
import { shortAge } from '@/utils/format'
import { STATE_LABEL } from './inbox'

defineProps<{
  title: string
  /** How many the chosen filter holds, whatever the search box says. */
  count: number
  conversations: Conversation[]
  selectedId?: string
  emptyText: string
}>()
const search = defineModel<string>('search', { required: true })
const sort = defineModel<InboxSort>('sort', { required: true })
</script>

<template>
  <div class="inbox-list">
    <slot name="header" />
    <div class="list-head">
      <div class="list-top">
        <h2>{{ title }} ({{ count }})</h2>
        <PButton
          class="bf-link-btn bf-link-btn-muted sort-btn"
          variant="link"
          @click="sort = sort === 'newest' ? 'oldest' : 'newest'"
        >
          {{ sort === 'newest' ? 'Newest' : 'Oldest' }} ▾
          <span class="sr-only">, change sort order</span>
        </PButton>
      </div>
      <PInput
        v-model="search"
        class="bf-input"
        type="search"
        name="customer-search"
        autocomplete="off"
        placeholder="Search customers..."
        aria-label="Search customers"
      />
    </div>

    <p v-if="!conversations.length" class="list-empty">{{ emptyText }}</p>
    <ul v-else class="conv-items" aria-label="Conversations">
      <li v-for="conversation in conversations" :key="conversation.id">
        <PButton
          class="conv-item"
          :class="{ active: conversation.id === selectedId }"
          color="neutral"
          variant="ghost"
          :to="`/inbox/${conversation.id}`"
          :aria-current="conversation.id === selectedId ? 'true' : undefined"
        >
          <span class="conv-top">
            <strong>{{ conversation.customer }}</strong>
            <span class="conv-age">{{ shortAge(conversation.lastAt) }}</span>
          </span>
          <span class="conv-preview">{{ conversation.preview }}</span>
          <PBadge
            class="bf-badge"
            :class="{
              'badge-answering': conversation.state === 'ai',
              'bf-badge-tertiary': conversation.state === 'waiting',
            }"
          >
            {{ STATE_LABEL[conversation.state] }}
          </PBadge>
        </PButton>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.inbox-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-right: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.list-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-bottom: 1px solid var(--ui-border);
}
.list-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}
.list-top h2 {
  font-size: 13px;
  font-weight: 700;
}
.sort-btn {
  font-weight: 400;
}
.conv-items {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.list-empty {
  padding: 24px 16px;
  font-size: 13px;
  text-align: center;
  color: var(--ui-text-muted);
}
.conv-item {
  display: block;
  width: 100%;
  padding: 14px 16px;
  border-bottom: 1px solid var(--ui-border);
  border-radius: 0;
  color: var(--ui-text);
  font-size: 16px;
  font-weight: 400;
  line-height: normal;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.18s;
}
.conv-item:hover {
  background: var(--ui-bg-muted);
}
.conv-item.active {
  border-left: 3px solid var(--ui-primary);
  background: var(--ui-bg-muted);
}
.conv-item:focus-visible {
  outline-offset: -3px;
}
.conv-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 13px;
}
.conv-age {
  color: var(--ui-text-muted);
}
.conv-preview {
  display: block;
  margin-bottom: 6px;
  overflow: hidden;
  font-size: 12px;
  color: var(--ui-text-muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* Sits on the text line like a word, so the row keeps the design's height. */
.conv-item .bf-badge {
  display: inline;
}
.badge-answering {
  font-size: 11px;
  font-weight: 700;
}
</style>
