import { useEffect, useState } from 'react'
import { MON, REQSTATUS, STATUS, type ItemStatus, type RequestStatus } from '../../portal/data'
import { getCatalogItem, getPieces, normalizePieces, normalizeItem, type ConditionValue, type ItemDetail as ItemDetailData, type PiecesPage, type PieceStatus } from '../../portal/api'
import { fmtDay } from '../../portal/dates'
import { ConditionBadge } from '../ConditionEditor'
import Pagination from '../Pagination'
import { MskuHistoryModal } from '../RequestSerials'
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

function PhotoLightbox({ photos, index, onIndex, onClose }: { photos: string[]; index: number; onIndex: (n: number) => void; onClose: () => void }) {
  const many = photos.length > 1
  const go = (n: number) => onIndex((n + photos.length) % photos.length)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (many && e.key === 'ArrowLeft') go(index - 1)
      else if (many && e.key === 'ArrowRight') go(index + 1)
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  })

  const ctrl = { border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const
  const arrow = (side: 'left' | 'right', onClick: () => void, glyph: string) => (
    <button
      aria-label={side === 'left' ? 'Previous photo' : 'Next photo'}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      style={{ ...ctrl, position: 'absolute', [side]: 20, top: '50%', transform: 'translateY(-50%)', width: 48, height: 48, fontSize: 26 }}
    >
      {glyph}
    </button>
  )

  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(6,20,29,0.92)', display: 'flex', flexDirection: 'column', animation: 'rpFadeUp .2s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', color: '#fff', direction: 'ltr' }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, opacity: 0.85 }}>{many ? `${index + 1} / ${photos.length}` : ''}</span>
        <button aria-label="Close" onClick={onClose} style={{ ...ctrl, width: 40, height: 40, fontSize: 22 }}>
          ×
        </button>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 84px', direction: 'ltr' }}>
        <img
          src={photos[index]}
          alt=""
          onClick={(e) => e.stopPropagation()}
          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8, boxShadow: '0 12px 40px rgba(0,0,0,0.45)' }}
        />
        {many && arrow('left', () => go(index - 1), '‹')}
        {many && arrow('right', () => go(index + 1), '›')}
      </div>
      {many && (
        <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 9, justifyContent: 'center', padding: '16px 20px 22px', overflowX: 'auto' }}>
          {photos.map((src, j) => (
            <div
              key={j}
              onClick={() => onIndex(j)}
              style={{ width: 56, height: 56, flexShrink: 0, borderRadius: 8, border: `2px solid ${j === index ? '#00AEEF' : 'rgba(255,255,255,0.25)'}`, backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center', cursor: 'pointer', opacity: j === index ? 1 : 0.7 }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function PhotoGallery({ photos, tileBg, tileColor }: { photos: string[]; tileBg: string; tileColor: string }) {
  const [idx, setIdx] = useState(0)
  const [full, setFull] = useState(false)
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
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      style={{ position: 'absolute', [dir === 'start' ? 'insetInlineStart' : 'insetInlineEnd']: 8, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'rgba(11,42,59,0.55)', color: '#fff', cursor: 'pointer', fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      {glyph}
    </button>
  )
  return (
    <div>
      <div
        onClick={() => setFull(true)}
        title="View full screen"
        style={{ position: 'relative', height: 280, borderRadius: 16, border: '1px solid #E8EEF2', backgroundImage: `url(${photos[i]})`, backgroundSize: 'cover', backgroundPosition: 'center', overflow: 'hidden', cursor: 'zoom-in' }}
      >
        <button
          aria-label="View full screen"
          onClick={(e) => {
            e.stopPropagation()
            setFull(true)
          }}
          style={{ position: 'absolute', top: 10, insetInlineEnd: 10, width: 32, height: 32, borderRadius: 8, border: 'none', background: 'rgba(11,42,59,0.55)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
          </svg>
        </button>
        {photos.length > 1 && (
          <>
            {arrow('start', () => go(i - 1), '‹')}
            {arrow('end', () => go(i + 1), '›')}
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', bottom: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6 }}>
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
      {full && <PhotoLightbox photos={photos} index={i} onIndex={setIdx} onClose={() => setFull(false)} />}
    </div>
  )
}

const SERIALS_PAGE = 25

// The numbered pieces of a piece-tracked item: searchable, filterable by status and condition,
// paged by the server. A serial opens its history, where officers and above can change its condition.
function ItemSerials({
  ar,
  accent,
  token,
  itemId,
  counts,
  canEdit,
  onChanged,
}: {
  ar: boolean
  accent: string
  token: string
  itemId: string
  counts: ItemDetailData['mskuCounts']
  canEdit: boolean
  onChanged: () => void
}) {
  const [status, setStatus] = useState<'' | PieceStatus>('')
  const [cond, setCond] = useState<'' | ConditionValue>('')
  const [historyOf, setHistoryOf] = useState<{ id: string; msku: string } | null>(null)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [nonce, setNonce] = useState(0) // bumped after a condition change, to reload the page
  const key = `${itemId}|${status}|${cond}|${q.trim()}|${page}|${nonce}`
  const [fetched, setFetched] = useState<{ key: string; data: PiecesPage | null; error: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    const [id, st, cd, search, pg] = key.split('|')
    const timer = setTimeout(async () => {
      const res = await getPieces(token, {
        item_id: Number(id),
        ...(st ? { status: st as PieceStatus } : {}),
        ...(cd ? { condition: cd as ConditionValue } : {}),
        search,
        page: Number(pg),
        page_size: SERIALS_PAGE,
      })
      if (cancelled) return
      const data = res.ok ? normalizePieces(res.data) : null
      if (!data) console.error('[ItemDetail] inventory/pieces failed', res.status, res.error ?? res.data)
      setFetched({ key, data, error: data ? '' : res.error || 'Unrecognised serial data' })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [token, key])
  // keep the last page on screen while the next loads
  const shown = fetched?.data ?? null
  const loading = !fetched || fetched.key !== key
  const GRID = 'minmax(0,1.1fr) 110px 110px minmax(0,1.4fr) 104px 104px 96px'
  const n = (k: keyof NonNullable<typeof counts>) => (counts ? ` · ${counts[k]}` : '')
  const tabs: { id: typeof status; label: string }[] = [
    { id: '', label: ar ? 'الكل' : 'All' },
    { id: 'in_storage', label: (ar ? 'في المخزن' : 'In storage') + n('inStorage') },
    { id: 'checked_out', label: (ar ? 'مُسلَّمة' : 'Checked out') + n('checkedOut') },
    // codes on a pending check-in, held until it's fulfilled
    ...(counts?.expected ? [{ id: 'expected' as const, label: (ar ? 'متوقع وصوله' : 'Expected') + n('expected') }] : []),
  ]
  const damagedCount = counts?.damaged ?? 0
  const badge = (v: string) =>
    v === 'checked_out' ? { bg: '#FBEFD8', color: '#A9690A' } : v === 'expected' ? { bg: '#E5EEF7', color: '#2C6BA8' } : { bg: '#E3F3EB', color: '#0F7A52' }

  return (
    <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22, marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
          {ar ? 'الأرقام التسلسلية' : 'Serials'}
          {shown && <span style={{ fontWeight: 600, color: '#93a6b1', fontSize: 13 }}> · {shown.total}</span>}
        </h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4, background: '#F1F5F7', borderRadius: 9, padding: 3 }}>
            {tabs.map((tb) => (
              <button
                key={tb.id || 'all'}
                onClick={() => { setStatus(tb.id); setPage(1) }}
                style={{ border: 'none', background: status === tb.id ? '#fff' : 'transparent', boxShadow: status === tb.id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: status === tb.id ? '#1c3a4a' : '#6c8392', fontSize: 12, fontWeight: 600, padding: '6px 11px', borderRadius: 7, cursor: 'pointer' }}
              >
                {tb.label}
              </button>
            ))}
          </div>
          <select
            value={cond}
            onChange={(e) => { setCond(e.target.value as typeof cond); setPage(1) }}
            aria-label={ar ? 'حالة الأصل' : 'Condition'}
            style={{ height: 34, border: `1px solid ${cond === 'damaged' ? '#E8B4B4' : '#E2E9EE'}`, borderRadius: 8, padding: '0 8px', fontSize: 12.5, color: cond === 'damaged' ? '#C23B3B' : '#1c3a4a', background: '#fff', outline: 'none' }}
          >
            <option value="">{ar ? 'كل الحالات' : 'Any condition'}</option>
            <option value="good">{ar ? 'جيد' : 'Good'}</option>
            <option value="damaged">{(ar ? 'تالف' : 'Damaged') + (counts ? ` · ${damagedCount}` : '')}</option>
          </select>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1) }}
            placeholder={ar ? 'ابحث برقم تسلسلي…' : 'Search serial…'}
            style={{ height: 34, border: '1px solid #E2E9EE', borderRadius: 8, padding: '0 11px', fontSize: 12.5, outline: 'none', width: 170 }}
          />
        </div>
      </div>
      <div style={{ border: '1px solid #EDF1F4', borderRadius: 11, overflow: 'hidden', opacity: loading && shown ? 0.6 : 1, transition: 'opacity .15s' }}>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 860 }}>
            <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, padding: '10px 16px', background: '#F6F9FB', borderBottom: '1px solid #EDF1F4', fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: '#8195a1' }}>
              <span>{ar ? 'الرقم التسلسلي' : 'Serial'}</span>
              <span>{ar ? 'الحالة' : 'Status'}</span>
              <span>{ar ? 'حالة الأصل' : 'Condition'}</span>
              <span>{ar ? 'الموقع' : 'Location'}</span>
              <span>{ar ? 'تاريخ الاستلام' : 'Checked in'}</span>
              <span>{ar ? 'تاريخ التسليم' : 'Checked out'}</span>
              <span>{ar ? 'طلب مفتوح' : 'Open request'}</span>
            </div>
            {!shown && loading ? (
              [0, 1, 2].map((i) => (
                <div key={i} style={{ padding: '13px 16px', borderBottom: '1px solid #F2F5F7' }}>
                  <span className="rp-skel" style={{ display: 'block', height: 12, width: `${60 - i * 10}%` }} />
                </div>
              ))
            ) : !shown ? (
              <div style={{ padding: '18px 16px', fontSize: 12.5, color: '#C23B3B' }}>{(ar ? 'تعذّر تحميل الأرقام التسلسلية · ' : "Couldn't load serials · ") + (fetched?.error ?? '')}</div>
            ) : shown.pieces.length === 0 ? (
              <div style={{ padding: '18px 16px', fontSize: 12.5, color: '#9aabb6' }}>{ar ? 'لا توجد قطع' : 'No pieces'}</div>
            ) : (
              shown.pieces.map((x) => {
                const b = badge(x.statusValue)
                return (
                  <div key={x.id} style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, padding: '11px 16px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
                    <button
                      onClick={() => setHistoryOf({ id: x.id, msku: x.serial })}
                      title={ar ? 'سجل الأصل' : 'Asset history'}
                      className="rp-link"
                      style={{ border: 'none', background: 'none', padding: 0, textAlign: 'start', cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {x.serial}
                    </button>
                    <span>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: b.bg, color: b.color, whiteSpace: 'nowrap' }}>{x.statusLabel || '—'}</span>
                    </span>
                    {/* the damage note shows on hover; the history has the note and photos */}
                    <span title={x.condition === 'damaged' ? x.conditionNote : undefined} style={{ cursor: x.condition === 'damaged' ? 'pointer' : 'default' }} onClick={() => x.condition === 'damaged' && setHistoryOf({ id: x.id, msku: x.serial })}>
                      {x.condition ? <ConditionBadge ar={ar} value={x.condition} label={x.conditionLabel} photos={x.conditionPhotos.length} /> : <span style={{ fontSize: 12.5, color: '#93a6b1' }}>—</span>}
                    </span>
                    {/* a checked-out piece shows where it was last stored */}
                    <span title={x.location} style={{ fontSize: 12.5, color: x.statusValue === 'checked_out' ? '#93a6b1' : '#5b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {x.location || '—'}
                    </span>
                    <span title={x.checkedInDate} style={{ fontSize: 12.5, color: '#5b7280', whiteSpace: 'nowrap' }}>{x.checkedInDate ? fmtDay(x.checkedInDate, ar) : '—'}</span>
                    <span title={x.checkedOutDate} style={{ fontSize: 12.5, color: x.checkedOutDate ? '#A9690A' : '#93a6b1', whiteSpace: 'nowrap' }}>{x.checkedOutDate ? fmtDay(x.checkedOutDate, ar) : '—'}</span>
                    <span style={{ fontSize: 12.5, color: '#5b7280' }}>{x.openRequestId ? `#${x.openRequestId}` : '—'}</span>
                  </div>
                )
              })
            )}
          </div>
        </div>
        {shown && shown.totalPages > 1 && (
          <Pagination
            page={shown.page - 1}
            pageCount={shown.totalPages}
            total={shown.total}
            start={(shown.page - 1) * shown.pageSize}
            end={(shown.page - 1) * shown.pageSize + shown.pieces.length}
            onPage={(pp) => setPage(pp + 1)}
          />
        )}
      </div>
      {historyOf && (
        <MskuHistoryModal
          ar={ar}
          accent={accent}
          token={token}
          pieceId={historyOf.id}
          msku={historyOf.msku}
          canEdit={canEdit}
          onChanged={() => {
            setNonce((n) => n + 1)
            onChanged() // the damaged count lives on the item
          }}
          onClose={() => setHistoryOf(null)}
        />
      )}
    </div>
  )
}

interface View {
  sku: string
  trackPieces: boolean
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

  // the result of the last live fetch, tagged with the item it belongs to, so a
  // stale result is never shown while a different item is loading
  const [fetched, setFetched] = useState<{ id: string; detail: ItemDetailData | null; error: string } | null>(null)
  const [reload, setReload] = useState(0) // bumped to load the item again (e.g. its damaged count)
  useEffect(() => {
    const id = state.selectedItemId
    if (!remoteMode || !id || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getCatalogItem(token, id)
      if (cancelled) return
      const detail = res.ok ? normalizeItem(res.data) : null
      if (!res.ok) console.error('[ItemDetail] catalog/item failed', res.status, res.error)
      else if (!detail) console.error('[ItemDetail] catalog/item returned an unrecognised payload', res.data)
      setFetched({ id, detail, error: res.ok ? (detail ? '' : 'Unrecognised item data') : res.error || `HTTP ${res.status}` })
    })()
    return () => {
      cancelled = true
    }
  }, [remoteMode, state.selectedItemId, token, reload])
  const current = fetched && fetched.id === state.selectedItemId ? fetched : null
  const loading = remoteMode && !!state.selectedItemId && !current
  const remote = current?.detail ?? null
  const loadError = current?.error ?? ''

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
    ({ inbound: ar ? 'استلام' : 'Check-in', outbound: ar ? 'تسليم' : 'Check-out', transfer: ar ? 'نقل' : 'Transfer', writeoff: ar ? 'إتلاف' : 'Write-off' }[type] || type || '—')

  // ---- build the view from remote or demo ----
  let view: View | null = null
  let category = ''
  const localItem = remoteMode ? undefined : state.items.find((i) => i.id === state.selectedItemId) || state.items[0]
  if (remoteMode && remote) {
    const ss = statusStyle(remote.statusValue)
    category = remote.category
    view = {
      sku: remote.sku,
      trackPieces: remote.trackPieces,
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
      portable: /portab|محمول|متنقل/i.test(remote.storage),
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
      sku: '',
      trackPieces: false,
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
                {view.sku && view.sku !== view.code && <> · SKU {view.sku}</>}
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

      {view.trackPieces && remoteMode && token && state.selectedItemId && (
        <ItemSerials
          key={state.selectedItemId}
          ar={ar}
          accent={p.accent}
          token={token}
          itemId={state.selectedItemId}
          counts={remote?.mskuCounts ?? null}
          canEdit={permissions.canRequest}
          onChanged={() => setReload((n) => n + 1)}
        />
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
