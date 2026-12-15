import type { Agent, Api, Kpi, Notification, User } from '../types'
import agentsJson from './data/agents.json'
import kpisJson from './data/kpis.json'
import { createChatSetupMock } from '../areas/chatSetup.mock'
import { createChatSuperviseMock } from '../areas/chatSupervise.mock'
import { createChatWorkMock } from '../areas/chatWork.mock'
import { createOrgsMock } from '../areas/orgs.mock'
import { createWorkspaceContextMock } from '../areas/workspaceContext.mock'
import { createPlanMock } from '../areas/plan.mock'
import { createTeamMock } from '../areas/team.mock'
import { createMockTenants } from './tenants'
import { createWorld } from './world'
import notificationsJson from './data/notifications.json'
import userJson from './data/user.json'

export interface MockOptions {
  /** How long each call takes, in milliseconds. */
  delay?: number
  now?: () => number
}

type Stored<T> = Omit<T, 'at' | 'lastAt'> & { minutesAgo: number }

/**
 * The API, served from the JSON files. Changes live in memory until the page is reloaded; the files are
 * never written. A real backend replaces this with calls to the server.
 */
export function createMockApi({ delay = 150, now = Date.now }: MockOptions = {}): Api {
  const startedAt = now()
  const ago = (minutes: number) => startedAt - minutes * 60_000
  const copy = <T>(value: T): T => structuredClone(value)

  const user = copy(userJson) as User
  const agents = copy(agentsJson) as Agent[]
  const kpis = copy(kpisJson) as Array<Omit<Kpi, 'value'> & { value: string | null }>
  let notifications: Notification[] = (copy(notificationsJson) as Stored<Notification>[]).map(
    ({ minutesAgo, ...rest }) => ({ ...rest, at: ago(minutesAgo) }),
  )

  let sequence = 0
  const nextId = (prefix: string) => `${prefix}-${++sequence}`

  const reply = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(copy(value)), delay))

  const env = { startedAt, now, reply, nextId }
  const tenants = createMockTenants(env)
  const world = createWorld(env)

  return {
    ...tenants,
    ...createTeamMock(env, world),
    ...createOrgsMock(env, world),
    ...createPlanMock(env, world),
    ...createWorkspaceContextMock(env, world),
    ...createChatSetupMock(env, world),
    ...createChatWorkMock(env, world),
    ...createChatSuperviseMock(env, world),
    listMyTenants: () => reply(world.myTenants),
    getCurrentUser: () => reply(user),
    listAgents: () => reply(agents),
    createAgent: async ({ name, description }) => {
      const agent: Agent = {
        id: nextId('agent'),
        name,
        description,
        status: 'active',
        footnote: 'New agent · 0 queries',
      }
      agents.push(agent)
      return reply(agent)
    },
    // The first card counts the agents, so it stays right after one is created.
    listKpis: () => reply(kpis.map((k) => ({ ...k, value: k.value ?? String(agents.length) }))),
    listNotifications: () => reply(notifications),
    markAllNotificationsRead: async () => {
      notifications = notifications.map((n) => ({ ...n, unread: false }))
      return reply(undefined)
    },
    clearNotifications: async () => {
      notifications = []
      return reply(undefined)
    },
  }
}
