import { onScopeDispose, ref } from 'vue'

/** Whether this tab is showing. */
export function useVisible() {
  const visible = ref(document.visibilityState !== 'hidden')
  const update = () => (visible.value = document.visibilityState !== 'hidden')
  document.addEventListener('visibilitychange', update)
  onScopeDispose(() => document.removeEventListener('visibilitychange', update))
  return visible
}
