import { useEffect, useState } from 'react'
import { MON, REQSTATUS, STATUS, type ItemStatus, type RequestStatus } from '../../portal/data'
import { getCatalogItem, normalizeItem, type ItemDetail as ItemDetailData } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconCatalog, IconClock, IconPinSmall, IconTrash } from '../../portal/icons'

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}
function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getDate()} ${MON[d.getMonth()]}, ${hh}:${mm}`
}
const ACT_DOT: Record<string, [string, string]> = {
  inbound: ['#0F7A52', '#E3F3EB'],
  outbound: ['#A9690A', '#FBEFD8'],
  transfer: ['#2C6BA8', '#E5EEF7'],
  writeoff: ['#C23B3B', '#F8E5E5'],
}

// Full "City · Site · Zone · Shelf" path for a stock-by-location entry.
function locPath(l: { full: string; city: string; site: string; zone: string; shelf: string }): string {
  const full = (l.full || '').trim()
  if (full) return full.replace(/\s*\/\s*/g, ' · ')
  return [l.city, l.site, l.zone, l.shelf].filter(Boolean).join(' · ') || l.shelf || '—'
}

// Map a backend activity status (e.g. "inbound_requested", "outbound_completed")
// onto our request-status palette so requested / approved / completed / rejected
// each get a distinct colour + label.
function actStatusKey(status: string): RequestStatus | null {
  const s = (status || '').toLowerCase()
  if (s.includes('reject') || s.includes('cancel') || s.includes('refus')) return 'rejected'
  if (s.includes('complet') || s.includes('fulfil') || s.includes('done')) return 'fulfilled'
  if (s.includes('approv')) return 'approved'
  if (s.includes('request') || s.includes('pending')) return 'pending'
  return null
}

function PhotoGallery({ photos, tileBg, tileColor }: { photos: string[]; tileBg: string; tileColor: string }) {
  const [idx, setIdx] = useState(0)
  if (photos.length === 0) {
    return (
      <div style={{ background: tileBg, color: tileColor, borderRadius: 16, height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #E8EEF2' }}>
        <IconCatalog size={84} width={1.2} />
      </div>
    )
  }
  const i = Math.min(idx, photos.length - 1)
  const go = (n: number) => setIdx((n + photos.length) % photos.length)
  const arrow = (dir: 'start' | 'end', onClick: () => void, glyph: string) => (
    <button
      onClick={onClick}
      style={{ position: 'absolute', [dir === 'start' ? 'insetInlineStart' : 'insetInlineEnd']: 8, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'rgba(11,42,59,0.55)', color: '#fff', cursor: 'pointer', fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      {glyph}
    </button>
  )
  return (
    <div>
      <div style={{ position: 'relative', height: 280, borderRadius: 16, border: '1px solid #E8EEF2', backgroundImage: `url(${photos[i]})`, backgroundSize: 'cover', backgroundPosition: 'center', overflow: 'hidden' }}>
        {photos.length > 1 && (
          <>
            {arrow('start', () => go(i - 1), '‹')}
            {arrow('end', () => go(i + 1), '›')}
            <div style={{ position: 'absolute', bottom: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6 }}>
              {photos.map((_, j) => (
                <span key={j} onClick={() => setIdx(j)} style={{ width: 7, height: 7, borderRadius: '50%', background: j === i ? '#fff' : 'rgba(255,255,255,0.5)', cursor: 'pointer' }} />
              ))}
            </div>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div style={{ display: 'flex', gap: 9, marginTop: 12, flexWrap: 'wrap' }}>
          {photos.map((src, j) => (
            <div key={j} onClick={() => setIdx(j)} style={{ width: 64, height: 64, borderRadius: 10, border: `2px solid ${j === i ? '#00AEEF' : '#E8EEF2'}`, backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center', cursor: 'pointer' }} />
          ))}
        </div>
      )}
    </div>
  )
}

interface View {
  code: string
  name: string
  category: string
  desc: string
  statusLabel: string
  statusColor: string
  statusBg: string
  qty: string
  uom: string
  assetType: string
  location: string
  custodian: string
  last: string
  portable: boolean
  photos: string[]
  expiry?: string
  stockByLocation: { place: string; qty: number }[]
  lots: { code: string; qty: string; received: string; expiry: string; badge: { label: string; color: string; bg: string } }[]
  activity: { text: string; by: string; time: string; dot: string; ring: string; badge: { label: string; color: string; bg: string } | null }[]
}

export default function ItemDetail() {
  const p = usePortal()
  const { state, ar, t, apiAuth, statusOf, catLabel, locFull, tileBgOf, tileColorOf, dotFor, permissions } = p
  const token = state.session?.token
  const remoteMode = state.itemRemote && apiAuth && !!token
  const backChevron = ar ? '›' : '‹'

  const [remote, setRemote] = useState<ItemDetailData | null>(null)
  const [loading, setLoading] = useState(remoteMode)
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    if (!remoteMode || !state.selectedItemId || !token) return
    let cancelled = false
    setLoading(true)
    setLoadError('')
    setRemote(null)
    ;(async () => {
      const res = await getCatalogItem(token, state.selectedItemId as string)
      if (cancelled) return
      const detail = res.ok ? normalizeItem(res.data) : null
      if (!res.ok) console.error('[ItemDetail] catalog/item failed', res.status, res.error)
      else if (!detail) console.error('[ItemDetail] catalog/item returned an unrecognised payload', res.data)
      setRemote(detail)
      setLoadError(res.ok ? (detail ? '' : 'Unrecognised item data') : res.error || `HTTP ${res.status}`)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [remoteMode, state.selectedItemId, token])

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiryState = (iso: string | null) => {
    if (!iso) return { label: '', color: '#7e93a0', bg: '#F1F5F7' }
    const norm = iso.length <= 10 ? `${iso}T00:00:00` : iso
    const days = Math.round((new Date(norm).getTime() - today.getTime()) / 86400000)
    if (isNaN(days)) return { label: '', color: '#7e93a0', bg: '#F1F5F7' }
    if (days < 0) return { label: t.expired, color: '#C23B3B', bg: '#F8E5E5' }
    if (days <= 45) return { label: t.expiringSoon, color: '#A9690A', bg: '#FBEFD8' }
    return { label: t.ok, color: '#0F7A52', bg: '#E3F3EB' }
  }
  const statusStyle = (val: string) =>
    STATUS[val as ItemStatus] ? { color: STATUS[val as ItemStatus].color, bg: STATUS[val as ItemStatus].bg } : { color: '#5b7280', bg: '#EEF3F6' }
  const actTypeLabel = (type: string) =>
    ({ inbound: ar ? 'استلام' : 'Check-in', outbound: ar ? 'إخراج' : 'Check-out', transfer: ar ? 'نقل' : 'Transfer', writeoff: ar ? 'إتلاف' : 'Write-off' }[type] || type || '—')

  // ---- build the view from remote or demo ----
  let view: View | null = null
  let category = ''
  const localItem = remoteMode ? undefined : state.items.find((i) => i.id === state.selectedItemId) || state.items[0]
  if (remoteMode && remote) {
    const ss = statusStyle(remote.statusValue)
    category = remote.category
    view = {
      code: remote.code || remote.id,
      name: remote.name,
      category: remote.category,
      desc: remote.description,
      statusLabel: remote.statusLabel,
      statusColor: ss.color,
      statusBg: ss.bg,
      qty: String(remote.qty),
      uom: remote.uom,
      assetType: remote.assetType,
      location: remote.location || '—',
      custodian: remote.custodian || '—',
      last: fmtDate(remote.lastMovement),
      portable: /portab|محمول/i.test(remote.storage),
      photos: remote.photos,
      stockByLocation: remote.stockByLocation
        .filter((l) => l.qty > 0)
        .map((l) => ({ place: locPath(l), qty: l.qty })),
      lots: remote.lots.map((b) => {
        const es = expiryState(b.expiry || null)
        return { code: b.code || '—', qty: String(b.qty), received: fmtDate(b.received), expiry: fmtDate(b.expiry), badge: es }
      }),
      activity: remote.activity.map((a) => {
        const rk = actStatusKey(a.status)
        const meta = rk ? REQSTATUS[rk] : null
        // colour the dot by status when known, else fall back to the in/out type colour
        const d = meta ? [meta.color, meta.bg] : ACT_DOT[a.type] || ['#5b7280', '#EEF3F6']
        return {
          text: `${actTypeLabel(a.type)}${a.qty ? ` ×${a.qty}` : ''}`,
          by: '',
          time: fmtDateTime(a.date),
          dot: d[0],
          ring: d[1],
          badge: meta ? { label: ar ? meta.ar : meta.en, color: meta.color, bg: meta.bg } : null,
        }
      }),
    }
  } else if (localItem) {
    const itm = localItem
    const st = statusOf(itm.status)
    category = itm.cat
    view = {
      code: itm.id,
      name: ar ? itm.nameAr : itm.nameEn,
      category: catLabel(itm.cat),
      desc: ar ? itm.descAr : itm.descEn,
      statusLabel: st.label,
      statusColor: st.color,
      statusBg: st.bg,
      qty: String(itm.qty != null ? itm.qty : 1),
      uom: itm.lot ? (ar ? 'وحدة' : 'units') : ar ? 'أصل واحد' : 'single asset',
      assetType: itm.lot ? t.lot : t.trackedAsset,
      location: locFull(itm.loc),
      custodian: ar ? itm.custAr : itm.custEn,
      last: itm.last,
      portable: false,
      stockByLocation: [],
      photos: itm.images || [],
      expiry: itm.expiry || undefined,
      lots: (itm.batches || [])
        .slice()
        .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'))
        .map((b) => {
          const es = expiryState(b.expiry)
          return { code: b.code, qty: String(b.qty), received: b.received, expiry: fmtDate(b.expiry), badge: es }
        }),
      activity: state.audit
        .filter((a) => a.itemId === itm.id)
        .map((a) => {
          const d = dotFor(a.kind)
          return { text: ar ? a.ar : a.en, by: a.actor, time: a.time, dot: d[0], ring: d[1], badge: null }
        }),
    }
  }

  const infoCell = (label: string, value: string) => (
    <div style={{ background: '#fff', padding: '14px 16px' }}>
      <div style={{ fontSize: 11.5, color: '#93a6b1', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a', marginTop: 4 }}>{value}</div>
    </div>
  )
  const LOTS_GRID = '1.2fr 0.8fr 1fr 1fr 1fr'

  const backBtn = (
    <button
      onClick={() => p.go('catalog')}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', color: '#5E7686', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', marginBottom: 16, padding: 0 }}
    >
      <span style={{ fontSize: 16 }}>{backChevron}</span>
      {t.backToCatalog}
    </button>
  )

  if (loading) {
    const bar = (w: string, h = 13) => <span className="rp-skel" style={{ height: h, width: w, display: 'block' }} />
    return (
      <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
        {backBtn}
        <div style={{ display: 'grid', gridTemplateColumns: p.mobile ? '1fr' : '340px 1fr', gap: 24, alignItems: 'start' }}>
          <div className="rp-skel" style={{ height: 280, borderRadius: 16 }} />
          <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {bar('40%', 11)}
            {bar('70%', 24)}
            {bar('100%')}
            {bar('85%')}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 6 }}>
              {bar('60%')}
              {bar('60%')}
              {bar('70%')}
              {bar('50%')}
            </div>
          </div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, marginTop: 24, display: 'flex', flexDirection: 'column', gap: 13 }}>
          {bar('30%', 15)}
          {bar('80%')}
          {bar('65%')}
        </div>
      </div>
    )
  }

  if (!view) {
    return (
      <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
        {backBtn}
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: '36px 22px', textAlign: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#1c3a4a' }}>{ar ? 'تعذر تحميل هذا العنصر' : "Couldn't load this item"}</div>
          {loadError && <div style={{ fontSize: 13, color: '#93a6b1', marginTop: 8 }}>{loadError}</div>}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      {backBtn}

      <div style={{ display: 'grid', gridTemplateColumns: p.mobile ? '1fr' : '340px 1fr', gap: 24, alignItems: 'start' }}>
        <PhotoGallery photos={view.photos} tileBg={tileBgOf(category)} tileColor={tileColorOf(category)} />


        <div>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12.5, color: '#93a6b1', fontWeight: 600, letterSpacing: '.3px' }}>
                {view.code} · {view.category || '—'}
              </div>
              <h1 style={{ fontSize: 26, fontWeight: 700, margin: '6px 0 0' }}>{view.name}</h1>
            </div>
            {view.statusLabel && (
              <span style={{ fontSize: 12.5, fontWeight: 600, padding: '6px 13px', borderRadius: 999, background: view.statusBg, color: view.statusColor, whiteSpace: 'nowrap' }}>
                {view.statusLabel}
              </span>
            )}
          </div>
          {view.desc && <p style={{ color: '#4f6675', fontSize: 14, lineHeight: 1.65, margin: '16px 0 20px' }}>{view.desc}</p>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: '#E8EEF2', border: '1px solid #E8EEF2', borderRadius: 12, overflow: 'hidden', margin: `${view.desc ? 0 : 16}px 0 20px` }}>
            <div style={{ background: '#F4FBFE', padding: '14px 16px' }}>
              <div style={{ fontSize: 11.5, color: '#6c8392', fontWeight: 600 }}>{t.qtyOnHand}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 22, fontWeight: 700, color: p.accentDark, lineHeight: 1 }}>{view.qty}</span>
                <span style={{ fontSize: 12.5, color: '#7e93a0' }}>{view.uom}</span>
              </div>
            </div>
            {infoCell(t.assetType, view.assetType || '—')}
            {infoCell(t.location, view.location)}
            {infoCell(t.custodian, view.custodian)}
            {infoCell(t.colStorage, view.portable ? t.stPortable : t.stWarehouse)}
            {infoCell(t.lastMovement, view.last)}
          </div>

          {view.expiry && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '11px 14px', background: '#FBF7EC', border: '1px solid #EFE3C4', borderRadius: 10, marginBottom: 20 }}>
              <span style={{ width: 30, height: 30, borderRadius: 8, background: '#F4E4BF', color: '#A9690A', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <IconClock />
              </span>
              <div>
                <div style={{ fontSize: 11.5, color: '#93824f', fontWeight: 600 }}>{t.expiryDate}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#7a6326' }}>{fmtDate(view.expiry)}</div>
              </div>
            </div>
          )}

          {permissions.canWriteOff && !remoteMode && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                onClick={() => p.openWriteOff(state.selectedItemId as string)}
                style={{ border: '1px solid #E8D0D0', background: '#fff', color: '#C23B3B', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}
              >
                <IconTrash />
                {t.writeOff}
              </button>
            </div>
          )}
        </div>
      </div>

      {view.stockByLocation.length > 1 && (
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, marginTop: 24 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px' }}>{t.stockByLocation}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {view.stockByLocation.map((l, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '11px 14px', background: '#F8FAFB', border: '1px solid #EDF1F4', borderRadius: 9 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <IconPinSmall style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1c3a4a', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.place}</span>
                </span>
                <span style={{ flexShrink: 0 }}>
                  <span style={{ fontSize: 16, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{l.qty}</span>
                  <span style={{ fontSize: 11.5, color: '#93a6b1', marginInlineStart: 5 }}>{view.uom}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {view.lots.length > 0 && (
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, marginTop: 24 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{t.lotsTitle}</h3>
            <span style={{ fontSize: 12, color: '#93a6b1' }}>{t.lotsNote}</span>
          </div>
          <div style={{ border: '1px solid #EDF1F4', borderRadius: 11, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 520 }}>
            <div style={{ display: 'grid', gridTemplateColumns: LOTS_GRID, gap: 12, padding: '10px 16px', background: '#F6F9FB', borderBottom: '1px solid #EDF1F4', fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: '#8195a1' }}>
              <span>{t.colLot}</span>
              <span>{t.colQty}</span>
              <span>{t.colReceived}</span>
              <span>{t.expiryDate}</span>
              <span />
            </div>
            {view.lots.map((b, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: LOTS_GRID, gap: 12, padding: '12px 16px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#6c8392', letterSpacing: '.3px' }}>{b.code}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{b.qty}</span>
                <span style={{ fontSize: 12.5, color: '#5b7280' }}>{b.received}</span>
                <span style={{ fontSize: 12.5, color: '#1c3a4a', fontWeight: 600 }}>{b.expiry}</span>
                <span style={{ textAlign: 'end' }}>
                  {b.badge.label && <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: b.badge.bg, color: b.badge.color }}>{b.badge.label}</span>}
                </span>
              </div>
            ))}
            </div>
            </div>
          </div>
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, marginTop: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px' }}>{t.itemActivity}</h3>
        {view.activity.length === 0 ? (
          <div style={{ padding: '14px 0', color: '#9aabb6', fontSize: 13 }}>{t.noActivity}</div>
        ) : (
          view.activity.map((a, i) => (
            <div key={i} style={{ display: 'flex', gap: 13, paddingBottom: 15 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span style={{ width: 11, height: 11, borderRadius: '50%', background: a.dot, border: `2.5px solid ${a.ring}` }} />
                <span style={{ width: 2, flex: 1, background: '#EAF0F3', marginTop: 2 }} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13.5, color: '#1c3a4a', lineHeight: 1.45 }}>{a.text}</span>
                  {a.badge && (
                    <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: a.badge.bg, color: a.badge.color }}>
                      {a.badge.label}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: '#93a6b1', marginTop: 3 }}>{[a.by, a.time].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
