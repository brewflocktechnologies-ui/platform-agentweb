<script setup lang="ts">
import { PBadge } from '@brewflocktechnologies-ui/ui-kit'
import type { UnitStatus } from '@/api'
import { STATUS_LABEL } from './orgs'

defineProps<{ status: UnitStatus }>()
</script>

<template>
  <PBadge class="bf-badge" :class="{ 'bf-badge-tertiary': status !== 'ACTIVE' }">
    {{ STATUS_LABEL[status] }}
  </PBadge>
</template>
