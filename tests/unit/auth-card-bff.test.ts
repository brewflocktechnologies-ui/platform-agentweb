import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AuthCard from '@/features/auth/AuthCard.vue'
import { useSessionStore } from '@/stores/session'
import { mountPanel } from './dialog-helper'

// The BFF is configured from the environment when the module loads, so this file runs with it switched on.
vi.mock('@/api/bff', async (original) => ({
  ...(await original<typeof import('@/api/bff')>()),
  bffConfigured: true,
}))

afterEach(() => vi.restoreAllMocks())

type Wrapper = Awaited<ReturnType<typeof mountPanel>>
const button = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(label))

describe('AuthCard with the BFF', () => {
  it('starts empty and says accounts come from an administrator', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    expect(wrapper.find<HTMLInputElement>('input[name="email"]').element.value).toBe('')
    expect(wrapper.find<HTMLInputElement>('input[name="password"]').element.value).toBe('')
    expect(wrapper.text()).toContain('Accounts are created by your administrator.')
  })

  it('signs in with what was typed', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi.spyOn(useSessionStore(), 'signIn').mockResolvedValue()
    await wrapper.find('input[name="email"]').setValue('sam@x.test')
    await wrapper.find('input[name="password"]').setValue('secret-1')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(signIn).toHaveBeenCalledWith({ username: 'sam@x.test', password: 'secret-1' })
  })

  it('does not sign in through the other ways, which are not available yet', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi.spyOn(useSessionStore(), 'signIn')
    await button(wrapper, 'GitHub')!.trigger('click')
    await flushPromises()
    expect(signIn).not.toHaveBeenCalled()
  })
})
