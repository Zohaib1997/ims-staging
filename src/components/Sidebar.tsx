import { useEffect, useState, type ReactNode } from 'react'
import { usePortal } from '../portal/usePortal'
import { getInbound, getOutbound, getTransfers, normalizeFlowList } from '../portal/api'
import type { FlowKey, Screen } from '../portal/data'
import {
  IconAudit,
  IconCatalog,
  IconDashboard,
  IconInbound,
  IconLocations,
  IconOutbound,
  IconReports,
  IconSystem,
  IconTag,
  IconTransfers,
} from '../portal/icons'

interface NavDef {
  key: keyof ReturnType<typeof usePortal>['navAllowed']
  screen: Screen
  label: string
  icon: ReactNode
  flow?: FlowKey
}

interface SidebarProps {
  mobile?: boolean
  open?: boolean
  onClose?: () => void
}

export default function Sidebar({ mobile = false, open = false, onClose }: SidebarProps) {
  const p = usePortal()
  const { state, ar, t, accent, apiAuth, navAllowed, flowActionCount, go } = p
  const r = p.ROLES[state.role]
  const token = state.session?.token

  // live pending counts for the flow badges (refetched whenever data changes)
  const [livePending, setLivePending] = useState<Partial<Record<FlowKey, number>>>({})
  useEffect(() => {
    if (!apiAuth || !token) return
    let cancelled = false
    ;(async () => {
      const [inb, outb, tr] = await Promise.all([
        getInbound(token, { page: 1, page_size: 1 }),
        getOutbound(token, { page: 1, page_size: 1 }),
        getTransfers(token, { page: 1, page_size: 1 }),
      ])
      if (cancelled) return
      setLivePending({
        inbound: inb.ok ? normalizeFlowList(inb.data)?.counts.pending : undefined,
        outbound: outb.ok ? normalizeFlowList(outb.data)?.counts.pending : undefined,
        transfers: tr.ok ? normalizeFlowList(tr.data)?.counts.pending : undefined,
      })
    })()
    return () => {
      cancelled = true
    }
  }, [apiAuth, token, state.dataNonce])

  const navTop: NavDef[] = [
    { key: 'dashboard', screen: 'dashboard', label: t.navDashboard, icon: <IconDashboard /> },
    { key: 'catalog', screen: 'catalog', label: t.navCatalog, icon: <IconCatalog /> },
    { key: 'categories', screen: 'categories', label: t.navCategories, icon: <IconTag /> },
    { key: 'inbound', screen: 'inbound', label: t.navInbound, icon: <IconInbound />, flow: 'inbound' },
    { key: 'outbound', screen: 'outbound', label: t.navOutbound, icon: <IconOutbound />, flow: 'outbound' },
    { key: 'transfers', screen: 'transfers', label: t.navTransfers, icon: <IconTransfers />, flow: 'transfers' },
  ]
  const navBottom: NavDef[] = [
    { key: 'locations', screen: 'locations', label: t.navLocations, icon: <IconLocations /> },
    { key: 'audit', screen: 'audit', label: t.navAudit, icon: <IconAudit /> },
    { key: 'reports', screen: 'reports', label: t.navReports, icon: <IconReports /> },
    { key: 'system', screen: 'system', label: t.navSystem, icon: <IconSystem /> },
  ]

  const isActive = (screen: Screen) =>
    state.screen === screen || (screen === 'catalog' && state.screen === 'item')

  const renderNav = (def: NavDef) => {
    if (!navAllowed[def.key]) return null
    const active = isActive(def.screen)
    const live = def.flow ? livePending[def.flow] : undefined
    const badge = def.flow ? (live != null ? live : flowActionCount(def.flow)) : 0
    return (
      <a
        key={def.key}
        className="rp-nav"
        onClick={() => {
          go(def.screen)
          onClose?.()
        }}
        style={{
          display: 'flex', alignItems: 'center', gap: 12, padding: '11px 13px', borderRadius: 10,
          fontSize: 14, cursor: 'pointer', textDecoration: 'none',
          fontWeight: active ? 600 : 500,
          color: active ? '#fff' : '#9DB4C2',
          background: active ? 'rgba(0,174,239,0.18)' : 'transparent',
        }}
      >
        {def.icon}
        <span>{def.label}</span>
        {badge > 0 && (
          <span
            style={{
              marginInlineStart: 'auto', background: accent, color: '#042331', fontSize: 11,
              fontWeight: 700, minWidth: 20, height: 20, padding: '0 6px', borderRadius: 999,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {badge}
          </span>
        )}
      </a>
    )
  }

  const hidden = ar ? 'translateX(100%)' : 'translateX(-100%)'
  const asideStyle: React.CSSProperties = mobile
    ? {
        position: 'fixed', top: 0, bottom: 0, insetInlineStart: 0, width: 'min(264px, 82vw)',
        background: '#0B2A3B', color: '#fff', display: 'flex', flexDirection: 'column',
        padding: '20px 14px', zIndex: 300, overflowY: 'auto',
        boxShadow: open ? '0 24px 60px -12px rgba(0,0,0,0.5)' : 'none',
        transform: open ? 'translateX(0)' : hidden,
        transition: 'transform .24s ease',
      }
    : { width: 256, flexShrink: 0, background: '#0B2A3B', color: '#fff', display: 'flex', flexDirection: 'column', padding: '20px 14px' }

  return (
    <aside style={asideStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '6px 8px 20px' }}>
        <div
          style={{
            width: 38, height: 38, borderRadius: 10, background: accent, display: 'flex',
            alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18,
            color: '#042331', flexShrink: 0,
          }}
        >
          W
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.2 }}>
            {ar ? 'البروتوكول الملكي' : 'Royal Protocol'}
          </div>
          <div style={{ fontSize: 11, color: '#7fa3b5' }}>{t.appSub}</div>
        </div>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 6 }}>
        {navTop.map(renderNav)}
        <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '10px 8px' }} />
        {navBottom.map(renderNav)}
      </nav>

      <div
        style={{
          marginTop: 'auto', padding: '14px 12px', background: 'rgba(255,255,255,0.05)', borderRadius: 12,
        }}
      >
        <div style={{ fontSize: 11, color: '#7fa3b5', marginBottom: 4 }}>{t.signedInAs}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 32, height: 32, borderRadius: 8, background: r.tint, color: r.color,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12,
            }}
          >
            {r.initials}
          </span>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}
            >
              {p.meName}
            </div>
            <div style={{ fontSize: 11, color: '#8fb6c9' }}>{ar ? r.ar : r.en}</div>
          </div>
        </div>
      </div>
    </aside>
  )
}
