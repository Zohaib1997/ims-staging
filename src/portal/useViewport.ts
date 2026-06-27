import { useSyncExternalStore } from 'react'

// Subscribe to window resize without an effect — useSyncExternalStore keeps it
// SSR-safe and lint-clean (no setState-in-effect).
function subscribe(cb: () => void) {
  window.addEventListener('resize', cb)
  return () => window.removeEventListener('resize', cb)
}

export interface Viewport {
  width: number
  mobile: boolean // phones + small tablets — sidebar becomes a drawer
  phone: boolean // narrow phones — tighter single-column tweaks
}

export function useViewport(): Viewport {
  const width = useSyncExternalStore(
    subscribe,
    () => window.innerWidth,
    () => 1280,
  )
  return { width, mobile: width <= 900, phone: width <= 560 }
}
