import type { ReactNode } from 'react'
import type { Lang } from './data'
import { PortalContext, usePortalState } from './usePortal'

export function PortalProvider({ defaultLang, children }: { defaultLang?: Lang; children: ReactNode }) {
  const api = usePortalState(defaultLang)
  return <PortalContext.Provider value={api}>{children}</PortalContext.Provider>
}
