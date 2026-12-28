import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import AuthCard from '@/features/auth/AuthCard.vue'
import { useSessionStore } from '@/stores/session'
import { mountPanel } from './dialog-helper'

afterEach(() => vi.restoreAllMocks())

type Wrapper = Awaited<ReturnType<typeof mountPanel>>
const input = (wrapper: Wrapper, name: string) =>
  wrapper.find<HTMLInputElement>(`input[name="${name}"]`)
const button = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(label))
async function submitForm(wrapper: Wrapper) {
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('AuthCard on the mock (no BFF)', () => {
  it('welcomes a person back, with the demo values and no password', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    expect(wrapper.text()).toContain('Welcome Back')
    expect(wrapper.text()).toContain("Don't have an account?")
    expect(wrapper.text()).toContain('Sign Up')
    expect(input(wrapper, 'email').element.value).toBe('alex@brewflock.ai')
    expect(input(wrapper, 'password').element.value).toBe('')
    expect(input(wrapper, 'password').attributes('autocomplete')).toBe('current-password')
    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
  })

  it('asks a new person for a name', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'signup' })
    expect(wrapper.text()).toContain('Join Brewflock')
    expect(wrapper.text()).toContain('Already have an account?')
    expect(input(wrapper, 'name').element.value).toBe('Alex Morgan')
    expect(input(wrapper, 'password').attributes('autocomplete')).toBe('new-password')
  })

  it('signs in on submit and goes to the page asked for', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi.spyOn(useSessionStore(), 'signIn').mockResolvedValue()
    await wrapper.vm.$router.push('/login?next=/inbox')
    await submitForm(wrapper)
    expect(signIn).toHaveBeenCalledWith(undefined)
    await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.path).toBe('/inbox'))
  })

  it('never goes to another site, whatever "next" says', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    vi.spyOn(useSessionStore(), 'signIn').mockResolvedValue()
    await wrapper.vm.$router.push('/login?next=//evil.test/x')
    await submitForm(wrapper)
    await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.path).toBe('/agents'))
  })

  it('stays on the page and signs in once when sign-in fails', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi
      .spyOn(useSessionStore(), 'signIn')
      .mockRejectedValue(new ApiError(401, 'Wrong e-mail or password'))
    await wrapper.vm.$router.push('/login')
    await submitForm(wrapper)
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/login')
    signIn.mockRejectedValue(new Error('boom'))
    await submitForm(wrapper)
    expect(signIn).toHaveBeenCalledTimes(2)
  })

  it('lets the other ways in sign in on the mock', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi.spyOn(useSessionStore(), 'signIn').mockResolvedValue()
    await button(wrapper, 'Google')!.trigger('click')
    await flushPromises()
    expect(signIn).toHaveBeenCalledWith(undefined)
  })

  it('says password reset is not available, without signing in', async () => {
    const wrapper = await mountPanel(AuthCard, { mode: 'login' })
    const signIn = vi.spyOn(useSessionStore(), 'signIn')
    await button(wrapper, 'Forgot')!.trigger('click')
    await flushPromises()
    expect(signIn).not.toHaveBeenCalled()
  })
})
