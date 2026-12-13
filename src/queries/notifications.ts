import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/api'
import { queryKeys } from './keys'

export const useNotificationsQuery = () =>
  useQuery({ queryKey: queryKeys.notifications, queryFn: () => api.listNotifications() })

export function useNotificationActions() {
  const client = useQueryClient()
  const onSuccess = () => client.invalidateQueries({ queryKey: queryKeys.notifications })
  return {
    markAllRead: useMutation({ mutationFn: () => api.markAllNotificationsRead(), onSuccess }),
    clearAll: useMutation({ mutationFn: () => api.clearNotifications(), onSuccess }),
  }
}
