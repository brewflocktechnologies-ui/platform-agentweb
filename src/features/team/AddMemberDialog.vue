<script setup lang="ts">
import {
  PButton,
  PFormDialog,
  PFormField,
  PInput,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref, watch } from 'vue'
import type { TenantRole, UserHit } from '@/api'
import { useAddMember, useLookupUser } from '@/queries/team'
import { ROLE_LABEL, roleItems, teamError } from './team'

defineProps<{ canManageTenant: boolean }>()
const open = defineModel<boolean>('open', { required: true })

const email = ref('')
const found = ref<UserHit | null>(null)
/** null: not looked up yet; false: looked up and no one has this address. */
const searched = ref<boolean | null>(null)
const role = ref<TenantRole>('MEMBER')
const error = ref('')

const lookup = useLookupUser()
const add = useAddMember()
const { notify } = usePlatformToast()

watch(open, (isOpen) => {
  if (!isOpen) return
  email.value = ''
  found.value = null
  searched.value = null
  role.value = 'MEMBER'
  error.value = ''
})
watch(email, () => {
  found.value = null
  searched.value = null
  error.value = ''
})

function find() {
  const text = email.value.trim()
  if (!text) {
    error.value = 'Enter the whole e-mail address.'
    return
  }
  lookup.mutate(text, {
    onSuccess: (hit) => {
      found.value = hit
      searched.value = hit !== null
      error.value = ''
    },
    onError: (e) =>
      notify({ title: 'Search failed', description: teamError(e, 'Please try again.') }),
  })
}

function submit() {
  if (add.isPending.value) return
  const person = found.value
  if (!person) {
    error.value = 'Find the person by their whole e-mail address first.'
    return
  }
  add.mutate(
    { userId: person.id, role: role.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`${person.displayName ?? person.email} added as ${ROLE_LABEL[role.value]}`)
      },
      onError: (e) =>
        notify({ title: 'Not added', description: teamError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Add member"
    description="Find a person by their whole e-mail address. They must have signed in before."
    submit-label="Add member"
    :busy="add.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="E-mail address" :error="error || undefined">
      <div class="team-find">
        <PInput
          v-model="email"
          class="bf-input bf-input-lg"
          name="member-email"
          type="email"
          autocomplete="off"
          aria-required="true"
          @keydown.enter.prevent="find"
        />
        <PButton
          color="neutral"
          variant="outline"
          label="Find"
          :loading="lookup.isPending.value"
          @click="find"
        />
      </div>
    </PFormField>
    <p v-if="found" class="team-found" role="status">
      <strong>{{ found.displayName ?? found.email }}</strong>
      <span v-if="found.displayName"> · {{ found.email }}</span>
    </p>
    <p v-else-if="searched === false" class="team-found" role="status">
      No one has signed in with that address yet.
    </p>
    <PFormField class="bf-field" label="Role">
      <PSelect
        v-model="role"
        :items="roleItems(canManageTenant)"
        value-key="value"
        :search-input="false"
        :aria-label="`Role: ${roleItems(canManageTenant).find((i) => i.value === role)?.label ?? ''}`"
      />
    </PFormField>
  </PFormDialog>
</template>
