<script setup lang="ts">
import {
  PButton,
  PFormDialog,
  PFormField,
  PInput,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import { ApiError, type UserHit } from '@/api'
import { useCreateTenant, useUserSearchQuery } from '@/queries/tenants'
import { changeError, keyFromName, TENANT_KEY } from './tenants'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [id: string] }>()

const name = ref('')
const tenantKey = ref('')
const keyEdited = ref(false)
const ownerText = ref('')
const owner = ref<UserHit | null>(null)
const errors = ref<{ name?: string; key?: string; owner?: string }>({})
// One key per opening: pressing the button twice, or again after a lost answer, creates one tenant.
const idempotencyKey = ref(crypto.randomUUID())

const create = useCreateTenant()
const hits = useUserSearchQuery(ownerText)
const { notify } = usePlatformToast()
const showHits = computed(() => !owner.value && ownerText.value.trim().length >= 2)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  tenantKey.value = ''
  keyEdited.value = false
  ownerText.value = ''
  owner.value = null
  errors.value = {}
  idempotencyKey.value = crypto.randomUUID()
})
watch(name, (value) => {
  if (value.trim()) errors.value.name = undefined
  if (!keyEdited.value) tenantKey.value = keyFromName(value)
})
watch(tenantKey, () => (errors.value.key = undefined))

function pick(user: UserHit) {
  owner.value = user
  errors.value.owner = undefined
}

function submit() {
  if (create.isPending.value) return
  const next: typeof errors.value = {}
  if (!name.value.trim()) next.name = 'Enter a name for the tenant.'
  if (!TENANT_KEY.test(tenantKey.value)) {
    next.key = 'Use 3 to 63 lower-case letters, digits or hyphens, starting with a letter.'
  }
  if (!owner.value) next.owner = 'Choose the first owner.'
  errors.value = next
  if (next.name || next.key || !owner.value) return

  const trimmed = name.value.trim()
  create.mutate(
    {
      input: { tenantKey: tenantKey.value, name: trimmed, ownerUserId: owner.value.id },
      key: idempotencyKey.value,
    },
    {
      onSuccess: (tenant) => {
        open.value = false
        announce(`${trimmed} created`)
        emit('created', tenant.id)
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) {
          errors.value = { key: 'This key is already used by another tenant.' }
        } else {
          notify({
            title: 'Tenant not created',
            description: changeError(error, 'Please try again.'),
          })
        }
      },
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="New tenant"
    description="Create a tenant with its first owner."
    submit-label="Create tenant"
    :busy="create.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Tenant name" :error="errors.name">
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="tenant-name"
        autocomplete="off"
        placeholder="e.g. Acme Support"
        aria-required="true"
      />
    </PFormField>
    <PFormField class="bf-field" label="Tenant key" :error="errors.key">
      <PInput
        v-model="tenantKey"
        class="bf-input bf-input-lg"
        name="tenant-key"
        autocomplete="off"
        placeholder="e.g. acme-support"
        aria-required="true"
        @update:model-value="keyEdited = true"
      />
    </PFormField>
    <PFormField class="bf-field" label="First owner" :error="errors.owner">
      <p v-if="owner" class="owner-chosen">
        <strong>{{ owner.displayName ?? owner.email }}</strong>
        <span v-if="owner.displayName"> · {{ owner.email }}</span>
        <PButton color="neutral" variant="link" label="Change" @click="owner = null" />
      </p>
      <template v-else>
        <PInput
          v-model="ownerText"
          class="bf-input bf-input-lg"
          name="tenant-owner"
          type="search"
          autocomplete="off"
          placeholder="Start of the owner's e-mail"
          aria-required="true"
        />
        <ul v-if="showHits" class="owner-hits" aria-label="Matching users">
          <li v-for="hit in hits.data.value ?? []" :key="hit.id">
            <PButton
              color="neutral"
              variant="ghost"
              :label="`${hit.displayName ?? hit.email} · ${hit.email ?? ''}`"
              @click="pick(hit)"
            />
          </li>
          <li v-if="hits.isSuccess.value && !hits.data.value?.length" role="status">
            No user matches.
          </li>
        </ul>
      </template>
    </PFormField>
  </PFormDialog>
</template>
