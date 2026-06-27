import { useEffect, useState, type ReactNode } from 'react'
import { CATCOLOR, MON, REQSTATUS } from '../../portal/data'
import { getDashboard, type DashboardData } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconBox, IconBuilding, IconClock, IconCube, IconPortable, IconStore, IconWarning } from '../../portal/icons'

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}
function fmtDateTime(iso?: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getDate()} ${MON[d.getMonth()]}, ${hh}:${mm}`
}

const ACTIVITY_DOT: Record<string, [string, string]> = {
  fulfilled: ['#0F7A52', '#E3F3EB'],
  approved: ['#2C6BA8', '#E5EEF7'],
  rejected: ['#C23B3B', '#F8E5E5'],
  pending: ['#A9690A', '#FBEFD8'],
}

export default function Dashboard() {
  const p = usePortal()
  const { state, ar, t, accent, accentDark, mobile, apiAuth, isPortable, catLabel, dotFor, typeLabel, reqDisplayName, permissions } = p
  const token = state.session?.token

  // ---- live dashboard from the backend (falls back to demo data) ----
  const [remote, setRemote] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(apiAuth && !!token)
  useEffect(() => {
    if (!apiAuth || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getDashboard(token)
      if (cancelled) return
      if (res.ok && res.data) setRemote(res.data)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [apiAuth, token])

  const sum = remote?.summary
  const portableCount = Object.keys(p.portable).length
  const pendingCount = state.requests.filter((r) => r.status === 'pending').length
  const warehouseItems = state.items.filter((i) => !isPortable(i.loc)).length
  const portableItems = state.items.filter((i) => isPortable(i.loc)).length

  const toCatalog = (storageFilter: string) => () => {
    p.patch({ storageFilter, locFilter: 'all', query: '' })
    p.go('catalog')
  }
  const firstPendingFlow = () => {
    const has = (type: string) => state.requests.some((r) => r.type === type && r.status === 'pending')
    return has('store') ? 'inbound' : has('retrieve') ? 'outbound' : has('transfer') ? 'transfers' : 'outbound'
  }

  const stats: { label: string; value: string; note: string; tint: string; color: string; icon: ReactNode; onClick: () => void }[] = [
    { label: t.statTotalInventory, value: String(sum?.total_inventory ?? state.items.length), note: t.inScope, tint: '#E9F6FC', color: accentDark, icon: <IconBox stroke={accentDark} />, onClick: toCatalog('all') },
    { label: t.statWarehouseInv, value: String(sum?.warehouse_inventory ?? warehouseItems), note: t.fixedStorage, tint: '#E3F3EB', color: '#0F7A52', icon: <IconStore stroke="#0F7A52" />, onClick: toCatalog('warehouse') },
    { label: t.statPortableInv, value: String(sum?.portable_inventory ?? portableItems), note: t.insideUnits, tint: '#EFE8FA', color: '#6A4BA8', icon: <IconPortable size={16} stroke="#6A4BA8" width={2} />, onClick: toCatalog('portable') },
    { label: t.statWarehouses, value: String(sum?.number_of_warehouses ?? p.sites.length), note: t.sitesNote, tint: '#EAF0FB', color: '#3C5FB0', icon: <IconBuilding size={16} stroke="#3C5FB0" />, onClick: () => p.go('locations') },
    { label: t.statPortableUnits, value: String(sum?.number_of_portable_storage ?? portableCount), note: t.rentedNote, tint: '#F2ECF6', color: '#7A4B9A', icon: <IconCube stroke="#7A4B9A" />, onClick: () => p.go('locations') },
    { label: t.statPending, value: String(sum?.pending_requests ?? pendingCount), note: t.awaitingAction, tint: '#F8E5E5', color: '#C23B3B', icon: <IconClock stroke="#C23B3B" />, onClick: () => { p.patch({ flowStatusPreset: 'pending' }); p.go(firstPendingFlow()) } },
  ]

  // attention queue
  type QItem = { code: string; title: string; meta: string; tint: string; color: string; badge: string; badgeBg: string; badgeColor: string; showAction: boolean; actionLabel: string; action: () => void }
  let attentionQueue: QItem[]
  let attentionTitle: string
  if (remote) {
    attentionTitle = permissions.canApprove ? t.awaitingApproval : permissions.canMove ? t.readyToFulfil : ar ? 'عملياتي' : 'Operations'
    attentionQueue = (remote.ready_to_fulfil || []).map((q) => {
      const meta = REQSTATUS[(q.status as keyof typeof REQSTATUS) in REQSTATUS ? (q.status as keyof typeof REQSTATUS) : 'pending']
      return {
        code: q.request_id ? `#${q.request_id}` : '—',
        title: q.item_name || q.description || '—',
        meta: [q.type, fmtDateTime(q.date)].filter(Boolean).join(' · '),
        tint: '#E5EEF7', color: '#2C6BA8', badge: q.status ? meta[ar ? 'ar' : 'en'] : '', badgeBg: meta.bg, badgeColor: meta.color,
        showAction: false, actionLabel: '', action: () => {},
      }
    })
  } else if (permissions.canApprove) {
    attentionTitle = t.awaitingApproval
    attentionQueue = state.requests.filter((r) => r.status === 'pending').map((r) => ({
      code: r.id.replace('REQ-', '#'), title: reqDisplayName(r), meta: `${typeLabel(r.type)} · ${r.createdAt}`,
      tint: '#FBEFD8', color: '#A9690A', badge: REQSTATUS.pending[ar ? 'ar' : 'en'], badgeBg: REQSTATUS.pending.bg, badgeColor: REQSTATUS.pending.color,
      showAction: true, actionLabel: t.approve, action: () => p.approveReq(r.id),
    }))
  } else if (permissions.canMove) {
    attentionTitle = t.readyToFulfil
    attentionQueue = state.requests.filter((r) => r.status === 'approved').map((r) => ({
      code: r.id.replace('REQ-', '#'), title: reqDisplayName(r), meta: `${typeLabel(r.type)} · ${r.createdAt}`,
      tint: '#E5EEF7', color: '#2C6BA8', badge: REQSTATUS.approved[ar ? 'ar' : 'en'], badgeBg: REQSTATUS.approved.bg, badgeColor: REQSTATUS.approved.color,
      showAction: true, actionLabel: t.fulfil, action: () => p.fulfilReq(r.id),
    }))
  } else {
    attentionTitle = ar ? 'عملياتي' : 'Operations'
    attentionQueue = state.requests.slice(0, 4).map((r) => {
      const meta = REQSTATUS[r.status]
      return {
        code: r.id.replace('REQ-', '#'), title: reqDisplayName(r), meta: `${typeLabel(r.type)} · ${r.createdAt}`,
        tint: '#EEF3F6', color: '#5b7280', badge: meta[ar ? 'ar' : 'en'], badgeBg: meta.bg, badgeColor: meta.color,
        showAction: false, actionLabel: '', action: () => {},
      }
    })
  }

  // recent activity
  const recentActivity = remote
    ? (remote.recent_activity || []).map((a) => {
        const d = ACTIVITY_DOT[a.status || ''] || ['#5b7280', '#EEF3F6']
        return { text: a.description || a.item_name || '—', by: a.type || '', time: fmtDateTime(a.date), dot: d[0], ring: d[1] }
      })
    : state.audit.slice(0, 6).map((a) => {
        const d = dotFor(a.kind)
        return { text: ar ? a.ar : a.en, by: a.actor, time: a.time, dot: d[0], ring: d[1] }
      })

  // ---- charts ----
  const palette = ['#2C6BA8', '#0F7A52', '#A9690A', '#7A4B9A', '#3C5FB0', '#C2683A']
  const catBars = remote
    ? remote.inventory_by_category.map((c, i) => {
        const key = c.category.replace(/\s+/g, ' ').trim()
        return { label: ar ? catLabel(key) : key, value: c.count, color: CATCOLOR[key] || palette[i % palette.length] }
      })
    : Object.entries(
        state.items.reduce<Record<string, number>>((acc, i) => {
          acc[i.cat] = (acc[i.cat] || 0) + 1
          return acc
        }, {}),
      )
        .map(([cat, n]) => ({ label: catLabel(cat), value: n, color: CATCOLOR[cat] || '#5b7280' }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
  const catMax = Math.max(1, ...catBars.map((b) => b.value))

  const rbs = remote?.requests_by_status
  const statusBars = [
    { label: REQSTATUS.pending[ar ? 'ar' : 'en'], value: rbs ? rbs.pending_approval : state.requests.filter((r) => r.status === 'pending').length, color: REQSTATUS.pending.color },
    { label: REQSTATUS.approved[ar ? 'ar' : 'en'], value: rbs ? rbs.approved : state.requests.filter((r) => r.status === 'approved').length, color: REQSTATUS.approved.color },
    { label: REQSTATUS.fulfilled[ar ? 'ar' : 'en'], value: rbs ? rbs.fulfilled : state.requests.filter((r) => r.status === 'fulfilled').length, color: REQSTATUS.fulfilled.color },
    { label: REQSTATUS.rejected[ar ? 'ar' : 'en'], value: rbs ? rbs.rejected : state.requests.filter((r) => r.status === 'rejected').length, color: REQSTATUS.rejected.color },
  ]
  const statusMax = Math.max(1, ...statusBars.map((b) => b.value))

  const storageSegments = [
    { label: t.stWarehouse, value: remote ? remote.storage_split.warehouse : warehouseItems, color: '#0F7A52' },
    { label: t.stPortable, value: remote ? remote.storage_split.portable : portableItems, color: '#6A4BA8' },
  ]

  // expiring-soon F&B lots (demo only — no backend field yet)
  const today0 = new Date()
  today0.setHours(0, 0, 0, 0)
  const expRows = remote
    ? []
    : state.items
        .flatMap((i) =>
          (i.batches || [])
            .filter((b) => b.expiry && b.qty > 0)
            .map((b) => {
              const days = Math.round((new Date(`${b.expiry}T00:00:00`).getTime() - today0.getTime()) / 86400000)
              return { itemId: i.id, name: ar ? i.nameAr : i.nameEn, code: b.code, qty: String(b.qty), expiry: fmtDate(b.expiry), days }
            }),
        )
        .filter((r) => r.days <= 60)
        .sort((a, b) => a.days - b.days)
        .slice(0, 6)
        .map((r) => {
          const meta = r.days < 0 ? { label: t.expired, color: '#C23B3B', bg: '#F8E5E5' } : { label: t.expiringSoon, color: '#A9690A', bg: '#FBEFD8' }
          return { ...r, badge: meta.label, badgeColor: meta.color, badgeBg: meta.bg }
        })

  const EXP_GRID = '2fr 1fr 0.7fr 1fr 1fr'
  const cardStyle = { background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: '20px 22px' } as const

  const greeting = (
    <div style={{ marginBottom: 22 }}>
      <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{(ar ? 'مرحبًا، ' : 'Welcome, ') + p.meName.split(' ')[0]}</h1>
      <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>
        {ar ? 'إليك ما يجري عبر عهدة البروتوكول اليوم.' : "Here's what's happening across protocol custody today."}
      </p>
    </div>
  )

  if (loading) {
    const bar = (w: string, h = 12) => <span className="rp-skel" style={{ height: h, width: w, display: 'block' }} />
    return (
      <div style={{ maxWidth: 1180, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
        {greeting}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 14, marginBottom: 18 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ ...cardStyle, padding: '18px 19px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                {bar('55%', 11)}
                <span className="rp-skel" style={{ width: 30, height: 30, borderRadius: 8 }} />
              </div>
              <span className="rp-skel" style={{ height: 26, width: '45%' }} />
              {bar('50%', 10)}
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18, marginBottom: 18 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {bar('40%', 14)}
              {bar('100%')}
              {bar('85%')}
              {bar('70%')}
              {bar('55%')}
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr' : '1.35fr 1fr', gap: 18 }}>
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {bar('35%', 14)}
              {bar('100%', 38)}
              {bar('100%', 38)}
              {bar('100%', 38)}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      {greeting}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 14, marginBottom: 18 }}>
        {stats.map((s) => (
          <div key={s.label} className="rp-stat" onClick={s.onClick} style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: '18px 19px', cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12.5, color: '#6c8392', fontWeight: 500 }}>{s.label}</span>
              <span style={{ width: 30, height: 30, borderRadius: 8, background: s.tint, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{s.icon}</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 10, lineHeight: 1 }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#93a6b1', marginTop: 6 }}>{s.note}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18, marginBottom: 18 }}>
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 16px' }}>{t.chartByCategory}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {catBars.length === 0 ? (
              <div style={{ fontSize: 13, color: '#9aabb6' }}>—</div>
            ) : (
              catBars.map((b) => (
                <div key={b.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#5b7280', marginBottom: 4 }}>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '70%' }}>{b.label}</span>
                    <span style={{ fontWeight: 700, color: '#1c3a4a' }}>{b.value}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: '#EEF3F6', overflow: 'hidden' }}>
                    <div style={{ width: `${(b.value / catMax) * 100}%`, height: '100%', background: b.color, borderRadius: 999 }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 16px' }}>{t.chartStorageSplit}</h3>
          <Donut segments={storageSegments} />
        </div>

        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 16px' }}>{t.chartByStatus}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {statusBars.map((b) => (
              <div key={b.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#5b7280', marginBottom: 4 }}>
                  <span>{b.label}</span>
                  <span style={{ fontWeight: 700, color: '#1c3a4a' }}>{b.value}</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: '#EEF3F6', overflow: 'hidden' }}>
                  <div style={{ width: `${(b.value / statusMax) * 100}%`, height: '100%', background: b.color, borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr' : '1.35fr 1fr', gap: 18 }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{attentionTitle}</h3>
            <span onClick={() => p.go('outbound')} style={{ fontSize: 12, color: accentDark, fontWeight: 600, cursor: 'pointer' }}>
              {t.viewAll}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {attentionQueue.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: '#9aabb6', fontSize: 13 }}>{t.allClear}</div>
            ) : (
              attentionQueue.map((q, i) => (
                <div key={`${q.code}-${i}`} className="rp-attention" style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '13px 14px', border: '1px solid #EDF1F4', borderRadius: 11 }}>
                  <span style={{ width: 38, height: 38, borderRadius: 9, background: q.tint, color: q.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flexShrink: 0 }}>
                    {q.code}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: '#1c3a4a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{q.title}</div>
                    <div style={{ fontSize: 12, color: '#7e93a0', marginTop: 2 }}>{q.meta}</div>
                  </div>
                  {q.badge && <span style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: q.badgeBg, color: q.badgeColor }}>{q.badge}</span>}
                  {q.showAction && (
                    <button onClick={q.action} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 600, fontSize: 12.5, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      {q.actionLabel}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div style={cardStyle}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px' }}>{t.recentActivity}</h3>
          <div style={{ position: 'relative' }}>
            {recentActivity.length === 0 ? (
              <div style={{ fontSize: 13, color: '#9aabb6' }}>—</div>
            ) : (
              recentActivity.map((a, i) => (
                <div key={i} style={{ display: 'flex', gap: 13, paddingBottom: 16, position: 'relative' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <span style={{ width: 11, height: 11, borderRadius: '50%', background: a.dot, border: `2.5px solid ${a.ring}`, zIndex: 1 }} />
                    <span style={{ width: 2, flex: 1, background: '#EAF0F3', marginTop: 2 }} />
                  </div>
                  <div style={{ paddingBottom: 2 }}>
                    <div style={{ fontSize: 13, color: '#1c3a4a', lineHeight: 1.45 }}>{a.text}</div>
                    <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 3 }}>{[a.by, a.time].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {expRows.length > 0 && (
        <div style={{ ...cardStyle, marginTop: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 9 }}>
              <span style={{ width: 26, height: 26, borderRadius: 7, background: '#FBEFD8', color: '#A9690A', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <IconWarning />
              </span>
              {t.expiringTitle}
            </h3>
            <span
              onClick={() => {
                p.patch({ query: 'Food & Beverages', storageFilter: 'all', locFilter: 'all' })
                p.go('catalog')
              }}
              style={{ fontSize: 12.5, color: accentDark, fontWeight: 600, cursor: 'pointer' }}
            >
              {t.viewAll}
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 560 }}>
              <div style={{ display: 'grid', gridTemplateColumns: EXP_GRID, gap: 12, padding: '9px 14px', background: '#F6F9FB', borderRadius: 9, fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: '#8195a1', marginBottom: 4 }}>
                <span>{t.colItem}</span>
                <span>{t.colLot}</span>
                <span>{t.colQty}</span>
                <span>{t.expiryDate}</span>
                <span />
              </div>
              {expRows.map((e, i) => (
                <div key={i} className="rp-row" onClick={() => p.openItem(e.itemId)} style={{ display: 'grid', gridTemplateColumns: EXP_GRID, gap: 12, padding: '12px 14px', borderBottom: '1px solid #F2F5F7', alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1c3a4a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.name}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#6c8392', letterSpacing: '.3px' }}>{e.code}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{e.qty}</span>
                  <span style={{ fontSize: 12.5, color: '#1c3a4a', fontWeight: 600 }}>{e.expiry}</span>
                  <span style={{ textAlign: 'end' }}>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: e.badgeBg, color: e.badgeColor, whiteSpace: 'nowrap' }}>{e.badge}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Donut({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  const r = 42
  const c = 2 * Math.PI * r
  const arcs: { label: string; color: string; len: number; offset: number }[] = []
  segments.reduce((acc, s) => {
    const len = (s.value / total) * c
    arcs.push({ label: s.label, color: s.color, len, offset: acc })
    return acc + len
  }, 0)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg width={110} height={110} viewBox="0 0 110 110">
        <g transform="rotate(-90 55 55)">
          <circle cx={55} cy={55} r={r} fill="none" stroke="#EEF3F6" strokeWidth={14} />
          {arcs.map((s) => (
            <circle
              key={s.label}
              cx={55}
              cy={55}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={14}
              strokeDasharray={`${s.len} ${c - s.len}`}
              strokeDashoffset={-s.offset}
            />
          ))}
        </g>
        <text x={55} y={51} textAnchor="middle" fontSize={22} fontWeight={700} fill="#1c3a4a">{total}</text>
        <text x={55} y={68} textAnchor="middle" fontSize={9} fill="#93a6b1">items</text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {segments.map((s) => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <span style={{ width: 11, height: 11, borderRadius: 3, background: s.color }} />
            <span style={{ color: '#5b7280' }}>{s.label}</span>
            <span style={{ fontWeight: 700, color: '#1c3a4a' }}>{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
