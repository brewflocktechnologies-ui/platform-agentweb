import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { useTenantStore } from '@/stores/tenant'

export const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

/**
 * Runs `hook` inside a mounted component (a hook needs an app with the query plugin) and hands back what it
 * returned, the client it used and the wrapper (to unmount it).
 */
export function run<T>(hook: () => T, client = newClient()) {
  let result!: T
  const wrapper = mount(
    defineComponent({
      setup() {
        result = hook()
        return () => null
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } },
  )
  return { result, client, wrapper }
}

/** A fresh store with `tenantId` chosen (or none). The hooks stay off until the mock's tenant list has loaded. */
export function signedInto(tenantId: string | null) {
  setActivePinia(createPinia())
  useTenantStore().select(tenantId)
}

/** Lets pending promises and timers settle when a test needs to see that nothing happened. */
export const idle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
