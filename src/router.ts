import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import WorkspaceLayout from './layouts/WorkspaceLayout.vue'
import { useSessionStore } from './stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** The top-level screen. Routes sharing one keep it mounted, so it can animate between them. */
    view?: 'auth' | 'workspace' | 'error'
    title?: string
    requiresAuth?: boolean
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

  router.beforeEach((to) => {
    const session = useSessionStore()
    if (to.meta.requiresAuth && !session.signedIn) return '/login'
    if (to.meta.view === 'auth' && session.signedIn) return '/agents'
    return true
  })

  return router
}
