import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import { onSessionExpired } from './api'
import { bffConfigured } from './api/bff'
import WorkspaceLayout from './layouts/WorkspaceLayout.vue'
import { useSessionStore } from './stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** The top-level screen. Routes sharing one keep it mounted, so it can animate between them. */
    view?: 'auth' | 'workspace' | 'error'
    title?: string
    requiresAuth?: boolean
    /** Only for platform administrators; the server enforces it too. */
    requiresPlatformAdmin?: boolean
    mode?: 'login' | 'signup'
  }
}

const AuthPage = () => import('./pages/AuthPage.vue')

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  const router = createRouter({
    history,
    routes: [
      {
        path: '/login',
        component: AuthPage,
        meta: { view: 'auth', title: 'Log in', mode: 'login' },
      },
      {
        path: '/signup',
        component: AuthPage,
        meta: { view: 'auth', title: 'Sign up', mode: 'signup' },
      },
      {
        path: '/',
        component: WorkspaceLayout,
        meta: { view: 'workspace', requiresAuth: true },
        children: [
          { path: '', redirect: '/agents' },
          {
            path: 'agents',
            component: () => import('./pages/AgentsPage.vue'),
            meta: { title: 'AI Agents' },
          },
          {
            path: 'people',
            component: () => import('./pages/PeoplePage.vue'),
            meta: { title: 'Human Agents' },
          },
          {
            path: 'team',
            component: () => import('./pages/TeamPage.vue'),
            meta: { title: 'Team' },
          },
          {
            path: 'organizations',
            component: () => import('./pages/OrganizationsPage.vue'),
            meta: { title: 'Organizations' },
          },
          {
            path: 'organizations/:id',
            component: () => import('./pages/OrganizationPage.vue'),
            meta: { title: 'Organization' },
          },
          {
            path: 'workspaces/:id',
            component: () => import('./pages/WorkspacePage.vue'),
            meta: { title: 'Workspace' },
          },
          {
            path: 'chat/setup',
            component: () => import('./pages/ChatSetupPage.vue'),
            meta: { title: 'Chat setup' },
          },
          {
            path: 'chat/supervise',
            component: () => import('./pages/ChatSupervisePage.vue'),
            meta: { title: 'Supervise chat' },
          },
          {
            path: 'plan',
            component: () => import('./pages/PlanPage.vue'),
            meta: { title: 'Plan & support' },
          },
          {
            path: 'tenants',
            component: () => import('./pages/TenantsPage.vue'),
            meta: { title: 'Tenants', requiresPlatformAdmin: true },
          },
          {
            path: 'tenants/:id',
            component: () => import('./pages/TenantDetailPage.vue'),
            meta: { title: 'Tenant', requiresPlatformAdmin: true },
          },
          {
            path: 'inbox/:id?',
            component: () => import('./pages/InboxPage.vue'),
            meta: { title: 'Inbox' },
          },
        ],
      },
      {
        path: '/:path(.*)*',
        component: () => import('./pages/NotFoundPage.vue'),
        meta: { view: 'error', title: 'Page not found' },
      },
    ],
  })

  router.beforeEach(async (to) => {
    const session = useSessionStore()
    // With the BFF there is no sign-up (accounts are not made by this app), and a reload asks it who is signed in
    if (bffConfigured) {
      if (to.path === '/signup') return '/login'
      await session.restore()
    }
    if (to.meta.requiresAuth && !session.signedIn) {
      return bffConfigured ? { path: '/login', query: { next: to.fullPath } } : '/login'
    }
    if (to.meta.view === 'auth' && session.signedIn) return '/agents'
    if (to.meta.requiresPlatformAdmin && !session.platformAdmin) return '/agents'
    return true
  })

  // The BFF says the session ended: forget the person and show the sign-in page
  if (bffConfigured) {
    onSessionExpired(() => {
      useSessionStore().expire()
      const here = router.currentRoute.value
      if (here.meta.requiresAuth)
        void router.replace({ path: '/login', query: { next: here.fullPath } })
    })
  }

  return router
}
