import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { createMockApi } from '@/api/mock'
import { chatState } from '@/api/mock/chatWorld'
import { createWorld } from '@/api/mock/world'
import { chatError } from '@/features/chat/chatErrors'
import { useTenantStore } from '@/stores/tenant'
import { useWorkspaceStore } from '@/stores/workspace'

describe('the workspace store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    setActiveTenant(null)
  })

  it('keeps the chosen workspace while the person still has it, else the first, else none', () => {
    const store = useWorkspaceStore()
    store.ensure(['a', 'b'])
    expect(store.activeId).toBe('a')
    store.select('b')
    store.ensure(['a', 'b'])
    expect(store.activeId).toBe('b')
    store.ensure(['a'])
    expect(store.activeId).toBe('a')
    store.ensure([])
    expect(store.activeId).toBeNull()
    expect(localStorage.getItem('bf-workspace')).toBeNull()
  })

  it('is forgotten when the tenant changes, because a workspace belongs to one tenant', () => {
    const tenant = useTenantStore()
    const workspace = useWorkspaceStore()
    tenant.select('t-1')
    workspace.select('w-1')
    tenant.select('t-2')
    expect(workspace.activeId).toBeNull()
  })
})

describe('workspace permissions in the mock', () => {
  it('gives an owner every chat permission and a plain member only agent work', async () => {
    const api = createMockApi({ delay: 0 })
    setActiveTenant('t-acme')
    expect((await api.getWorkspaceContext('w-1')).permissions).toEqual(
      expect.arrayContaining(['chat.configure', 'chat.agent', 'chat.supervise']),
    )
    setActiveTenant('t-hooli')
    const member = await api.getWorkspaceContext('w-1')
    expect(member.permissions).toContain('chat.agent')
    expect(member.permissions).not.toContain('chat.configure')
    setActiveTenant(null)
  })
})

describe('the shared chat state', () => {
  it('seeds a small demo per workspace and keeps it per workspace', () => {
    const env = {
      startedAt: Date.now(),
      now: Date.now,
      reply: async <T>(v: T) => v,
      nextId: (p: string) => `${p}-${Math.random()}`,
    }
    const world = createWorld(env)
    setActiveTenant('t-acme')
    const a = chatState(env, world, 'w-a')
    expect(a.inboxes.map((i) => i.code)).toEqual(['general', 'billing'])
    expect(a.conversations.map((c) => c.handlingState)).toEqual([
      'HUMAN_ACTIVE',
      'OFFERED',
      'QUEUED',
      'UNASSIGNED',
    ])
    expect(a.assignments.filter((x) => x.status === 'OFFERED')).toHaveLength(1)
    expect(chatState(env, world, 'w-a')).toBe(a)
    expect(chatState(env, world, 'w-b')).not.toBe(a)
    setActiveTenant(null)
  })
})

describe('chat refusals in words', () => {
  it('uses the code first, then the status, then the fallback', () => {
    expect(chatError(new ApiError(403, 'x', 'CHAT_NOT_ENABLED'), 'f')).toContain('not included')
    expect(chatError(new ApiError(409, 'Already taken'), 'f')).toBe('Already taken')
    expect(chatError(new ApiError(403, 'x'), 'f')).toBe('You are not allowed to do this.')
    expect(chatError(new ApiError(500, 'x'), 'fallback')).toBe('fallback')
    expect(chatError(new Error('network'), 'fallback')).toBe('fallback')
  })
})
