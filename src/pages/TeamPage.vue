<script setup lang="ts">
import { PButton, PPageHeader } from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import TenantGate from '@/components/TenantGate.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import AddMemberDialog from '@/features/team/AddMemberDialog.vue'
import TeamTable from '@/features/team/TeamTable.vue'
import TenantCard from '@/features/team/TenantCard.vue'

const active = useActiveTenant()
const adding = ref(false)
</script>

<template>
  <section class="screen-page">
    <PPageHeader title="Your team" description="The people in this tenant and what they may do.">
      <template #actions>
        <PButton
          v-if="active.can('member.manage')"
          class="bf-btn bf-btn-primary"
          label="Add member"
          @click="adding = true"
        />
      </template>
    </PPageHeader>
    <TenantGate permission="member.manage">
      <TenantCard />
      <TeamTable />
      <AddMemberDialog v-model:open="adding" :can-manage-tenant="active.can('tenant.manage')" />
    </TenantGate>
  </section>
</template>
