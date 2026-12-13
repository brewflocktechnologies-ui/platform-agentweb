import { onScopeDispose, ref } from 'vue'

/** Below this width the sidebar becomes a drawer and the inbox shows one pane at a time. */
export const NARROW = '(max-width: 979px)'

export function useIsNarrow(query = NARROW) {
  const media = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined
  const narrow = ref(media?.matches ?? false)
  if (media) {
    const update = () => (narrow.value = media.matches)
    media.addEventListener('change', update)
    onScopeDispose(() => media.removeEventListener('change', update))
  }
  return narrow
}
