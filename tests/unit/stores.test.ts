import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { queryClient } from '@/queries/client'
import { queryKeys } from '@/queries/keys'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'
import { initials, shortAge } from '@/utils/format'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('session store', () => {
  it('signs in, remembers it and signs out', async () => {
    const session = useSessionStore()
    expect(session.signedIn).toBe(false)
    await session.signIn()
    await nextTick()
    expect(session.user?.name).toBe('Alex Morgan')
    setActivePinia(createPinia())
    expect(useSessionStore().signedIn).toBe(true)
    useSessionStore().signOut()
    expect(useSessionStore().signedIn).toBe(false)
  })

  it('forgets the server data when signing out', async () => {
    const session = useSessionStore()
    await session.signIn()
    queryClient.setQueryData(queryKeys.messages('c1'), [{ id: 'm1' }])
    session.signOut()
    expect(queryClient.getQueryData(queryKeys.messages('c1'))).toBeUndefined()
  })

  it('toggles online', () => {
    const session = useSessionStore()
    session.toggleOnline()
    expect(session.online).toBe(false)
  })

  it('ignores broken stored data', () => {
    localStorage.setItem('bf-session', '{')
    expect(useSessionStore().signedIn).toBe(false)
  })
})

describe('ui store', () => {
  it('remembers the collapsed sidebar', async () => {
    useUiStore().sidebarCollapsed = true
    await nextTick()
    setActivePinia(createPinia())
    expect(useUiStore().sidebarCollapsed).toBe(true)
  })
})

describe('format', () => {
  it('writes ages and initials', () => {
    const now = 10 * 86_400_000
    expect([0, 2, 60, 180, 2880].map((m) => shortAge(now - m * 60_000, now))).toEqual([
      'now',
      '2m',
      '1h',
      '3h',
      '2d',
    ])
    expect(initials('Alex Morgan')).toBe('AM')
  })
})
