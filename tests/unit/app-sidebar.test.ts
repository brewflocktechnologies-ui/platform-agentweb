import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { MyTenant, TenantRole } from '@/api'
import { chatAlertCount } from '@/composables/useChatAlerts'
import AppSidebar from '@/features/shell/AppSidebar.vue'
import { useSessionStore } from '@/stores/session'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  chatAlertCount.value = 0
  setActiveTenant(null)
  vi.restoreAllMocks()
})

/** The sidebar of a person with `role` in the tenant (`null`: in none). */
async function mountSidebar(
  role: TenantRole | null,
  props: { collapsed?: boolean; drawer?: boolean } = {},
  platformAdmin = false,
) {
  const mine: MyTenant[] = role
    ? [{ tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role }]
    : []
  vi.spyOn(api, 'listMyTenants').mockResolvedValue(mine)
  const wrapper = await mountPanel(AppSidebar, { collapsed: false, ...props })
  const session = useSessionStore()
  session.platformAdmin = platformAdmin
  await flushPromises()
  return { wrapper, session }
}
type Wrapper = Awaited<ReturnType<typeof mountSidebar>>['wrapper']
const links = (wrapper: Wrapper) => wrapper.findAll('a').map((a) => a.text())

describe('AppSidebar', () => {
  it('shows the three pages everyone has, and nothing of a tenant for someone in none', async () => {
    const { wrapper } = await mountSidebar(null)
    expect(links(wrapper)).toEqual(expect.arrayContaining(['AI Agents', 'Human Agents', 'Inbox']))
    expect(wrapper.text()).not.toContain('Organizations')
    expect(wrapper.text()).not.toContain('Tenants')
  })

  it('gives a member the organizations and the plan, not the team or the chat setup', async () => {
    const { wrapper } = await mountSidebar('MEMBER')
    const text = links(wrapper).join('|')
    expect(text).toContain('Organizations')
    expect(text).toContain('Plan & support')
    expect(text).not.toContain('Team')
    expect(text).not.toContain('Chat setup')
    expect(text).not.toContain('Supervise chat')
  })

  it('gives an owner the team, the chat setup and the supervision', async () => {
    const { wrapper } = await mountSidebar('OWNER')
    const text = links(wrapper).join('|')
    for (const label of ['Team', 'Organizations', 'Chat setup', 'Supervise chat', 'Plan & support'])
      expect(text).toContain(label)
  })

  it('shows the tenants only to a platform administrator', async () => {
    const plain = await mountSidebar('OWNER')
    expect(links(plain.wrapper).join('|')).not.toContain('Tenants')
    const admin = await mountSidebar('OWNER', {}, true)
    expect(links(admin.wrapper).join('|')).toContain('Tenants')
  })

  it('puts the number of new chats on the Inbox entry, 9+ above nine', async () => {
    chatAlertCount.value = 3
    const { wrapper } = await mountSidebar('MEMBER')
    const badge = wrapper.find('[data-part="nav-badge"]')
    expect(badge.text()).toBe('3')
    expect(badge.attributes('aria-label')).toBe('3 new')
    chatAlertCount.value = 12
    await flushPromises()
    expect(wrapper.find('[data-part="nav-badge"]').text()).toBe('9+')
    expect(wrapper.find('[data-part="nav-badge"]').attributes('aria-label')).toBe('more than 9 new')
  })

  it('shows no badge when nothing is new', async () => {
    const { wrapper } = await mountSidebar('MEMBER')
    expect(wrapper.find('[data-part="nav-badge"]').exists()).toBe(false)
  })

  it('names the Inbox with its count when only icons show', async () => {
    chatAlertCount.value = 2
    const { wrapper } = await mountSidebar('MEMBER', { collapsed: true })
    expect(wrapper.html()).toContain('Inbox, 2 new')
  })

  it('marks the page the person is on, also below it', async () => {
    const { wrapper } = await mountSidebar('MEMBER')
    await wrapper.vm.$router.push('/inbox/c-1')
    await flushPromises()
    const current = wrapper.findAll('a[aria-current="page"]').map((a) => a.text())
    expect(current.join('|')).toContain('Inbox')
    expect(current.join('|')).not.toContain('AI Agents')
  })

  it('says it was used when a page is chosen', async () => {
    const { wrapper } = await mountSidebar('MEMBER', { drawer: true })
    await wrapper
      .findAll('a')
      .find((a) => a.text() === 'Inbox')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.emitted('navigate')).toBeTruthy()
  })
})
