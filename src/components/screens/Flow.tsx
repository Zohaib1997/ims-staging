import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { MON, REQSTATUS, ROLES, type FlowKey, type RequestStatus } from '../../portal/data'
import { fulfillRequest, getAllPieces, getCatalog, getInbound, getLocations, getOutbound, getTransfers, normalizeCatalog, normalizeFlowList, normalizeLocations, piecesOf, rejectRequest, type FlowListPage, type FlowRowData, type SavedPhoto } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconCamera, IconInbound, IconOutbound, IconPencil, IconPlus, IconPrinter, IconSearch, IconSwap } from '../../portal/icons'
import InboundPhotosModal, { type PhotoTarget } from '../InboundPhotosModal'
import { inboundBarcode, openPrintWindow, printBarcode, printLabels } from '../../portal/barcode'
import InboundCreateForm, { type InboundEdit } from '../InboundCreateForm'
import Pagination from '../Pagination'
import { FulfilPiecesModal, RequestSerialsModal } from '../RequestSerials'
import { usePaged } from '../usePaged'
import Spinner from '../Spinner'

// flexible text columns (minmax(0,…) so they ellipsis instead of expanding) + fixed
// right-side columns so storage / qty / status / actions stay aligned across every row.
const GRID = 'minmax(0,0.8fr) minmax(0,1fr) minmax(0,1.6fr) minmax(0,1.3fr) 120px 64px 132px 250px'
// inbound has a wider actions column (photo · edit · print barcode · fulfil · reject)
const GRID_INBOUND = 'minmax(0,0.8fr) minmax(0,1fr) minmax(0,1.5fr) minmax(0,1.2fr) 110px 56px 132px 330px'
const PAGE_SIZE = 6
const API_PAGE_SIZE = 20

function fmtDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}

interface FlowRow {
  key: string
  id: string
  product: string
  requester: string
  detail: string
  from: string
  to: string
  date: string
  storageBg: string
  storageColor: string
  storageLabel: string
  qty: string
  statusLabel: string
  statusColor: string
  statusBg: string
  canApprove: boolean
  canFulfil: boolean
  reqId: string
  openItemId?: string
  live: boolean
  numId: string
  actionable: boolean
  portable: boolean
  rejected: boolean
  barcode: string
  photos: SavedPhoto[]
  trackPieces: boolean
  pieceCount: number
  src?: FlowRowData // live rows: the API row, for pre-filling the edit form
}

export default function Flow({ flowKey }: { flowKey: FlowKey }) {
  const p = usePortal()
  const { state, ar, t, accent, apiAuth, permissions, unitName, storageOf, TYPE_BY_FLOW } = p
  const token = state.session?.token
  const liveFlow = apiAuth && !!token && (flowKey === 'inbound' || flowKey === 'outbound' || flowKey === 'transfers')
  const type = TYPE_BY_FLOW[flowKey]

  // ---- live inbound / outbound list ----
  const [remote, setRemote] = useState<FlowListPage | null>(null)
  const [loading, setLoading] = useState(liveFlow)
  const [apiPage, setApiPage] = useState(1)
  const [q, setQ] = useState('')
  // a failed load shows an error + Retry (never demo data); retryNonce re-runs the fetch
  const [loadError, setLoadError] = useState('')
  const [retryNonce, setRetryNonce] = useState(0)
  // consume the dashboard's one-shot status preset (e.g. "pending" from the Pending-requests card)
  const [st, setSt] = useState(() => state.flowStatusPreset ?? 'all')
  useEffect(() => {
    if (state.flowStatusPreset) p.patch({ flowStatusPreset: null })
    // run once on mount to clear the one-shot preset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!liveFlow || !token) return
    let cancelled = false
    const id = setTimeout(async () => {
      const call = flowKey === 'outbound' ? getOutbound : flowKey === 'transfers' ? getTransfers : getInbound
      const res = await call(token, { page: apiPage, page_size: API_PAGE_SIZE, status: st === 'all' ? '' : st, search: q.trim() })
      if (cancelled) return
      const norm = res.ok ? normalizeFlowList(res.data) : null
      if (norm) setRemote(norm)
      setLoadError(norm ? '' : res.error || (ar ? 'تعذّر تحميل البيانات' : 'Could not load data'))
      setLoading(false)
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
    // ar only shapes the fallback error text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveFlow, flowKey, token, apiPage, q, st, state.dataNonce, retryNonce])

  const using = liveFlow && remote !== null
  const retry = () => {
    setLoading(true)
    setLoadError('')
    setRetryNonce((n) => n + 1)
  }

  // tracks the specific in-flight action as "<numId>:<kind>" so only the clicked button spins
  const [actingId, setActingId] = useState<string | null>(null)

  // shelf name → full "City · Site · Zone · Shelf" path, to enrich the route tooltip
  const [shelfPath, setShelfPath] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!liveFlow || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getLocations(token)
      if (cancelled) return
      const loc = res.ok ? normalizeLocations(res.data) : null
      const map: Record<string, string> = {}
      for (const s of loc?.warehouses ?? [])
        for (const z of s.zones)
          for (const h of z.shelves) {
            const full = [s.city, s.name, z.name, h.name].filter(Boolean).join(' · ')
            if (h.name) map[h.name.trim().toLowerCase()] = full
          }
      setShelfPath(map)
    })()
    return () => {
      cancelled = true
    }
  }, [liveFlow, token])
  // inbound barcodes need each product's serial number; the inbound list doesn't carry it,
  // so look it up from the catalog (item code, e.g. "RP-0001") by item id, else by name
  const [serialOf, setSerialOf] = useState<{ byId: Record<string, string>; byName: Record<string, string> }>({ byId: {}, byName: {} })
  useEffect(() => {
    if (!liveFlow || !token || flowKey !== 'inbound') return
    let cancelled = false
    ;(async () => {
      const byId: Record<string, string> = {}
      const byName: Record<string, string> = {}
      const dupes = new Set<string>()
      for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
        const res = await getCatalog(token, { page, page_size: 100, search: '' })
        if (cancelled) return
        const cat = res.ok ? normalizeCatalog(res.data) : null
        if (!cat) break
        pages = cat.totalPages
        for (const i of cat.items) {
          if (!i.code || i.code === i.id) continue
          byId[i.id] = i.code
          const key = i.name.trim().toLowerCase()
          if (byName[key] && byName[key] !== i.code) dupes.add(key) // same name, different products — don't guess
          byName[key] = i.code
        }
      }
      for (const k of dupes) delete byName[k]
      setSerialOf({ byId, byName })
    })()
    return () => {
      cancelled = true
    }
  }, [liveFlow, token, flowKey, state.dataNonce])
  const serialFor = (r: FlowRowData) => r.serial || serialOf.byId[r.itemId] || serialOf.byName[r.product.trim().toLowerCase()] || ''

  const enrich = (name: string) => shelfPath[(name || '').trim().toLowerCase()] || name

  // route tooltip (fixed-position so it escapes the table's overflow clipping)
  const [tip, setTip] = useState<{ lines: string[]; x: number; y: number } | null>(null)
  const showTip = (e: MouseEvent, row: FlowRow) => {
    const from = row.from ? enrich(row.from) : ''
    const to = row.to ? enrich(row.to) : ''
    const lines = from && to ? [`${ar ? 'من' : 'From'}: ${from}`, `${ar ? 'إلى' : 'To'}: ${to}`] : to ? [to] : from ? [from] : row.detail && row.detail !== '—' ? [row.detail] : []
    if (!lines.length) return
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ lines, x: r.left, y: r.top })
  }
  // a tracked check-out / transfer raised before tracking was on names no serials: its fulfil
  // asks for them (`error` — the backend's answer to the last attempt)
  const [fulfilPick, setFulfilPick] = useState<{ row: FlowRow; error: string } | null>(null)
  const [serialsOf, setSerialsOf] = useState<FlowRow | null>(null)
  // set when the list opens right after a fulfil that generated codes (prompts to mark damaged ones)
  const [serialsAfterFulfil, setSerialsAfterFulfil] = useState(false)
  const openSerials = (row: FlowRow, afterFulfil = false) => {
    setSerialsOf(row)
    setSerialsAfterFulfil(afterFulfil)
  }
  const needsPick = (row: FlowRow) => !isInbound && row.trackPieces && row.pieceCount === 0
  const doAction = async (numId: string, kind: 'reject' | 'fulfill', row?: FlowRow, pieceIds?: number[]) => {
    if (!token || actingId) return
    if (kind === 'fulfill' && row && !pieceIds && needsPick(row)) return setFulfilPick({ row, error: '' })
    setActingId(`${numId}:${kind}`)
    const res = kind === 'reject' ? await rejectRequest(token, Number(numId)) : await fulfillRequest(token, Number(numId), pieceIds)
    setActingId(null)
    if (res.ok) {
      setFulfilPick(null)
      // a fulfilled check-in of a tracked item numbers its pieces — say which serials it got
      const made = kind === 'fulfill' && isInbound ? piecesOf(res.data) : null
      // "(GDC-CHAIR-001 … GDC-CHAIR-050)"; the response lists at most 50, so a longer run ends in "…"
      const firstSn = made?.pieces[0]?.serial ?? ''
      const lastSn = made && made.count > 1 && made.count === made.pieces.length ? made.pieces[made.pieces.length - 1].serial : ''
      const range = firstSn ? ` (${firstSn}${made && made.count > 1 ? (lastSn ? ` … ${lastSn}` : ' …') : ''})` : ''
      p.toast(
        kind === 'reject'
          ? ar ? 'تم رفض الطلب' : 'Request rejected'
          : made && made.count > 0
            ? ar ? `تم تنفيذ الطلب · ${made.count} رقمًا تسلسليًا${range}` : `Request fulfilled · ${made.count} ${made.count === 1 ? 'serial' : 'serials'}${range}`
            : ar ? 'تم تنفيذ الطلب' : 'Request fulfilled',
      )
      // codes were generated (more pieces than the check-in named): they can only be marked damaged
      // now, so open the list with a prompt to do that
      if (made && row && made.count > row.pieceCount) {
        openSerials({ ...row, pieceCount: made.count, actionable: false, src: row.src ? { ...row.src, pieces: made.pieces } : row.src }, true)
      }
      p.refreshData()
    } else if (kind === 'fulfill' && row && !isInbound && /choose the exact serials/i.test(res.error || '')) {
      // the list didn't say it was tracked, but the backend wants serials: ask for them
      setFulfilPick({ row, error: pieceIds ? res.error || '' : '' })
    } else if (pieceIds && fulfilPick) {
      setFulfilPick({ ...fulfilPick, error: res.error || (ar ? 'تعذّر الإجراء' : 'Action failed') })
    } else {
      p.toast(res.error || (ar ? 'تعذّر الإجراء' : 'Action failed'))
    }
  }
  // fulfil/reject is an approval authority — supervisors & admins only (not officers)
  const canAct = permissions.canApprove
  // check-ins can be edited by anyone who can raise them, until fulfilled/rejected
  const canEdit = flowKey === 'inbound' && (permissions.canRequest || canAct)
  const [editing, setEditing] = useState<InboundEdit | null>(null)
  const [photoTarget, setPhotoTarget] = useState<PhotoTarget | null>(null)
  const isInbound = flowKey === 'inbound'
  const hoverLabel = (label: string) => ({
    'aria-label': label,
    onMouseEnter: (e: MouseEvent) => {
      const r = e.currentTarget.getBoundingClientRect()
      setTip({ lines: [label], x: r.left, y: r.top })
    },
    onMouseLeave: () => setTip(null),
  })
  const iconBtn = (busy: boolean) => ({
    position: 'relative' as const, border: '1px solid #D7E0E6', background: '#fff', color: '#3c5666', width: 32, height: 32, borderRadius: 8,
    cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  })
  const grid = isInbound ? GRID_INBOUND : GRID
  const popupBlocked = () => p.toast(ar ? 'اسمح بالنوافذ المنبثقة للطباعة' : 'Allow pop-ups to print')
  const print = async (row: FlowRow) => {
    // items tracked piece by piece: one sticker per MSKU (the asset code itself is the barcode)
    if (row.trackPieces && token) {
      const w = openPrintWindow() // opened before the await, or the browser blocks it
      if (!w) return popupBlocked()
      const first = row.src?.pieces ?? []
      const list =
        first.length >= row.pieceCount && first.length > 0
          ? first.map((x) => x.serial)
          : (await getAllPieces(token, { request_id: Number(row.numId) })).pieces.map((x) => x.serial)
      const serials = list.filter(Boolean)
      if (serials.length) {
        printLabels(w, serials.map((sn) => ({ value: sn, lines: [row.product, row.id] })), `${row.id} · ${serials.length}`)
        return
      }
      // no codes yet (auto-generated codes are created on fulfil): say so and print the request label
      p.toast(ar ? 'تُطبع ملصقات الأصول بعد إنشاء الرموز (عند التنفيذ)' : 'Asset stickers print once the codes exist (on fulfil)')
      printLabels(w, [{ value: row.barcode, lines: [row.product, row.id] }], row.barcode)
      return
    }
    if (!printBarcode(row.barcode, [row.product, row.id])) popupBlocked()
  }

  const flowMeta: Record<FlowKey, { title: string; sub: string; createLabel: string; tint: string; color: string; icon: ReactNode; product: string; detail: string }> = {
    inbound: { title: t.inboundTitle, sub: t.inboundSub, createLabel: t.newInbound, tint: '#E3F3EB', color: '#0F7A52', icon: <IconInbound size={24} stroke="#0F7A52" />, product: t.colProductIn, detail: t.colTargetLoc },
    outbound: { title: t.outboundTitle, sub: t.outboundSub, createLabel: t.newOutbound, tint: '#FBEFD8', color: '#A9690A', icon: <IconOutbound size={24} stroke="#A9690A" />, product: t.colProductIn, detail: t.colIssueFrom },
    transfers: { title: t.transfersTitle, sub: t.transfersSub, createLabel: t.newTransfer, tint: '#E5EEF7', color: '#2C6BA8', icon: <IconSwap size={24} stroke="#2C6BA8" />, product: t.colProductIn, detail: t.colRoute },
  }
  const fm = flowMeta[flowKey]

  const storageBadge = (portableStorage: boolean) => ({
    label: portableStorage ? t.stPortable : t.stWarehouse,
    bg: portableStorage ? '#EFE8FA' : '#E9F1F6',
    color: portableStorage ? '#6A4BA8' : '#3A6480',
  })

  // ---- demo dataset ----
  let visible = state.role === 'officer' ? state.requests.filter((r) => r.role === 'officer') : state.requests
  visible = visible.filter((r) => r.type === type)
  const countBy = (s: string) => visible.filter((r) => r.status === s).length
  const demoRows: FlowRow[] = visible.map((r) => {
    const it = state.items.find((i) => i.id === r.itemId)
    const meta = REQSTATUS[r.status]
    let product = it ? (ar ? it.nameAr : it.nameEn) : r.newProduct ? (ar ? r.newProduct.nameAr : r.newProduct.nameEn) : r.itemId || ''
    if (r.type === 'store' && r.newProduct) product = `${product} · ${t.newProductBadge}`
    let detail = ''
    if (r.type === 'store') detail = unitName(r.toLoc)
    else if (r.type === 'retrieve') detail = unitName(r.fromLoc || (it ? it.loc : null))
    else if (r.type === 'transfer') detail = `${unitName(r.fromLoc)} ${t.routeArrow} ${unitName(r.toLoc)}`
    const sLoc = r.type === 'retrieve' ? r.fromLoc || (it ? it.loc : '') : r.toLoc
    const sg = storageOf(sLoc || '')
    return {
      key: r.id,
      id: r.id,
      product,
      requester: ar ? ROLES[r.role].userAr : ROLES[r.role].userEn,
      detail,
      from: r.type === 'transfer' ? unitName(r.fromLoc) : r.type === 'retrieve' ? unitName(r.fromLoc || (it ? it.loc : null)) : '',
      to: r.type === 'transfer' || r.type === 'store' ? unitName(r.toLoc) : '',
      date: r.txnDate || r.createdAt.split(',')[0],
      storageBg: sg.bg,
      storageColor: sg.color,
      storageLabel: sg.label,
      qty: String(r.qty || 1),
      statusLabel: meta[ar ? 'ar' : 'en'],
      statusColor: meta.color,
      statusBg: meta.bg,
      canApprove: permissions.canApprove && r.status === 'pending',
      canFulfil: permissions.canMove && r.status === 'approved',
      reqId: r.id,
      openItemId: r.itemId || undefined,
      live: false,
      numId: r.id,
      actionable: false,
      portable: false,
      rejected: r.status === 'rejected',
      barcode: '',
      photos: [],
      trackPieces: false,
      pieceCount: 0,
    }
  })
  const paged = usePaged(demoRows, PAGE_SIZE, `${flowKey}|${state.role}|${state.lang}`)

  // ---- live rows ----
  const liveRows: FlowRow[] = using
    ? remote!.rows.map((r) => {
        const meta = REQSTATUS[(r.statusValue as RequestStatus) in REQSTATUS ? (r.statusValue as RequestStatus) : 'pending']
        const sg = storageBadge(/portab|محمول|متنقل/i.test(r.storage))
        return {
          key: r.id || r.reference,
          id: r.reference,
          product: r.product,
          requester: r.requestedBy,
          // check-outs: where it's issued from (backend from_location — the shelf, or the portable unit's code)
          detail: (flowKey === 'outbound' ? r.from || r.detail : r.detail) || '—',
          from: r.from,
          to: r.to,
          date: fmtDate(r.date),
          storageBg: sg.bg,
          storageColor: sg.color,
          storageLabel: sg.label,
          qty: String(r.qty),
          statusLabel: r.statusLabel || meta[ar ? 'ar' : 'en'],
          statusColor: meta.color,
          statusBg: meta.bg,
          canApprove: false,
          canFulfil: false,
          reqId: r.reference,
          live: true,
          numId: r.id,
          actionable: r.statusValue === 'pending' || r.statusValue === 'approved',
          portable: /portab|محمول|متنقل/i.test(r.storage),
          rejected: r.statusValue === 'rejected',
          barcode: inboundBarcode(serialFor(r), r.product === '—' ? '' : r.product, r.qty, r.reference),
          photos: r.photos,
          trackPieces: r.trackPieces,
          pieceCount: r.pieceCount || r.pieces.length,
          src: r,
        }
      })
    : []

  const rows = using ? liveRows : paged.pageItems
  const counts = using
    ? [
        { label: t.flowTotal, value: String(remote!.counts.total), color: '#1c3a4a' },
        { label: t.flowPending, value: String(remote!.counts.pending), color: '#A9690A' },
        { label: t.flowFulfilled, value: String(remote!.counts.fulfilled), color: '#0F7A52' },
        { label: t.stepRejected, value: String(remote!.counts.rejected), color: '#C23B3B' },
      ]
    : [
        { label: t.flowTotal, value: String(visible.length), color: '#1c3a4a' },
        { label: t.flowPending, value: String(countBy('pending')), color: '#A9690A' },
        { label: t.flowFulfilled, value: String(countBy('fulfilled')), color: '#0F7A52' },
        { label: t.stepRejected, value: String(countBy('rejected')), color: '#C23B3B' },
      ]

  const statusOptions = [
    { id: 'all', label: t.catalogAll },
    { id: 'pending', label: REQSTATUS.pending[ar ? 'ar' : 'en'] },
    { id: 'fulfilled', label: REQSTATUS.fulfilled[ar ? 'ar' : 'en'] },
    { id: 'rejected', label: REQSTATUS.rejected[ar ? 'ar' : 'en'] },
  ]

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 46, height: 46, borderRadius: 12, background: fm.tint, color: fm.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {fm.icon}
          </span>
          <div>
            <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{fm.title}</h1>
            <p style={{ color: '#5E7686', fontSize: 14, margin: '4px 0 0' }}>{fm.sub}</p>
          </div>
        </div>
        {permissions.canRequest && (
          <button
            onClick={() => p.openFlowRequest(flowKey)}
            style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <IconPlus />
            {fm.createLabel}
          </button>
        )}
      </div>

      {liveFlow && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220, position: 'relative', display: 'flex', alignItems: 'center' }}>
            <IconSearch size={16} style={{ position: 'absolute', insetInlineStart: 13, pointerEvents: 'none' }} />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setApiPage(1) }}
              placeholder={t.search}
              className="rp-input"
              style={{ width: '100%', height: 42, border: '1px solid #E2E9EE', borderRadius: 10, paddingInline: '38px 14px', fontSize: 13.5, background: '#fff', color: '#112A38', outline: 'none' }}
            />
          </div>
          <select value={st} onChange={(e) => { setSt(e.target.value); setApiPage(1) }} style={{ height: 42, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 34px 0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', cursor: 'pointer', minWidth: 170 }}>
            {statusOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginBottom: 20 }}>
        {counts.map((c) => (
          <div key={c.label} style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 12, padding: '14px 16px' }}>
            {loading ? <span className="rp-skel" style={{ display: 'block', height: 23, width: '40%' }} /> : <div style={{ fontSize: 23, fontWeight: 700, color: c.color, lineHeight: 1 }}>{c.value}</div>}
            <div style={{ fontSize: 12, color: '#7e93a0', marginTop: 5 }}>{c.label}</div>
          </div>
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: isInbound ? 1100 : 1000 }}>
        <div
          style={{
            display: 'grid', gridTemplateColumns: grid, gap: 12, padding: '12px 20px', background: '#F6F9FB',
            borderBottom: '1px solid #E8EEF2', fontSize: 11, fontWeight: 700, letterSpacing: '.4px',
            textTransform: 'uppercase', color: '#8195a1',
          }}
        >
          <span>{t.colRequest}</span>
          <span>{t.colDate}</span>
          <span>{fm.product}</span>
          <span>{fm.detail}</span>
          <span>{t.colStorage}</span>
          <span style={{ textAlign: 'end' }}>{t.colReqQty}</span>
          <span>{t.colStatus}</span>
          <span />
        </div>

        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: grid, gap: 12, padding: '16px 20px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
              <span className="rp-skel" style={{ height: 12, width: '80%' }} />
              <span className="rp-skel" style={{ height: 12, width: '85%' }} />
              <span className="rp-skel" style={{ height: 12, width: '70%' }} />
              <span className="rp-skel" style={{ height: 12, width: '60%' }} />
              <span className="rp-skel" style={{ height: 18, width: 64, borderRadius: 999 }} />
              <span className="rp-skel" style={{ height: 12, width: 30, justifySelf: 'end' }} />
              <span className="rp-skel" style={{ height: 18, width: 70, borderRadius: 999 }} />
              <span />
            </div>
          ))
        ) : liveFlow && loadError && !using ? (
          // the backend didn't answer (e.g. the server is waking up) — say so, offer a retry
          <div style={{ padding: 48, textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a', marginBottom: 6 }}>{ar ? 'تعذّر تحميل البيانات' : "Couldn't load data"}</div>
            <div style={{ fontSize: 12.5, color: '#93a6b1', marginBottom: 16 }}>{loadError}</div>
            <button onClick={retry} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 13, padding: '9px 18px', borderRadius: 9, cursor: 'pointer' }}>
              {ar ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 56, textAlign: 'center', color: '#9aabb6' }}>{t.noRequests}</div>
        ) : (
          rows.map((row) => (
            <div key={row.key} style={{ display: 'grid', gridTemplateColumns: grid, gap: 12, padding: '14px 20px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#6c8392', letterSpacing: '.3px' }}>{row.id}</span>
              <span style={{ fontSize: 12.5, color: '#5b7280', whiteSpace: 'nowrap' }}>{row.date}</span>
              <div onClick={() => row.openItemId && p.openItem(row.openItemId)} style={{ minWidth: 0, cursor: row.openItemId ? 'pointer' : 'default' }}>
                <div className={row.openItemId ? 'rp-link' : undefined} style={{ fontSize: 13.5, fontWeight: 600, color: '#1c3a4a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {row.product}
                </div>
                {!isInbound && <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 2 }}>{row.requester}</div>}
                {row.pieceCount > 0 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); openSerials(row) }}
                    style={{ marginTop: 3, border: 'none', background: '#EFE8FA', color: '#6A4BA8', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, cursor: 'pointer' }}
                  >
                    {/* a pending check-in holds the codes it names (scanned / returning); generated ones come on fulfilment */}
                    {ar ? `${row.pieceCount} رقمًا تسلسليًا` : `${row.pieceCount} ${row.pieceCount === 1 ? 'serial' : 'serials'}`}
                  </button>
                )}
                {/* damaged among the pieces the row carries (the first 50) */}
                {(() => {
                  const bad = (row.src?.pieces ?? []).filter((x) => x.condition === 'damaged').length
                  return bad > 0 ? (
                    <span style={{ marginTop: 3, marginInlineStart: 5, display: 'inline-block', background: '#FBEDED', color: '#C23B3B', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999 }}>
                      {ar ? `${bad} تالف` : `${bad} damaged`}
                    </span>
                  ) : null
                })()}
                {needsPick(row) && row.actionable && (
                  <div style={{ fontSize: 11, color: '#A9690A', marginTop: 3 }}>{ar ? 'يلزم اختيار القطع عند التنفيذ' : 'Pick serials when fulfilling'}</div>
                )}
              </div>
              <span
                onMouseEnter={(e) => showTip(e, row)}
                onMouseLeave={() => setTip(null)}
                style={{ fontSize: 12.5, color: '#5b7280', display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, cursor: row.detail && row.detail !== '—' ? 'help' : 'default' }}
              >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.detail}</span>
              </span>
              <span>
                <span style={{ fontSize: 11, fontWeight: 600, padding: '4px 9px', borderRadius: 999, background: row.storageBg, color: row.storageColor, whiteSpace: 'nowrap' }}>
                  {row.storageLabel}
                </span>
              </span>
              <span style={{ textAlign: 'end', fontSize: 15, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{row.qty}</span>
              <span>
                <span style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: row.statusBg, color: row.statusColor, whiteSpace: 'nowrap' }}>
                  {row.statusLabel}
                </span>
              </span>
              {/* inbound: start actions right after the status, so a fulfilled row's lone print
                  icon sits beside its status instead of across a wide gap at the far edge */}
              <span style={{ display: 'flex', gap: 8, justifyContent: isInbound ? 'flex-start' : 'flex-end' }}>
                {row.live
                  ? (
                      <>
                        {(() => {
                          const fulfilling = actingId === `${row.numId}:fulfill`
                          const rejecting = actingId === `${row.numId}:reject`
                          const rowBusy = fulfilling || rejecting
                          return (
                            <>
                              {canEdit && row.actionable && (
                                <button
                                  {...hoverLabel(t.uploadPhotos)}
                                  onClick={() => setPhotoTarget({ requestId: Number(row.numId), reference: row.id, product: row.product, photos: row.photos })}
                                  disabled={rowBusy}
                                  style={iconBtn(rowBusy)}
                                >
                                  <IconCamera size={15} />
                                  {row.photos.length > 0 && (
                                    <span style={{ position: 'absolute', top: -6, insetInlineEnd: -6, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 999, background: '#0F7A52', color: '#fff', fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                      {row.photos.length}
                                    </span>
                                  )}
                                </button>
                              )}
                              {canEdit && row.actionable && (
                                <button
                                  {...hoverLabel(t.edit)}
                                  onClick={() => {
                                    const r = row.src
                                    setEditing({
                                      requestId: Number(row.numId), reference: row.id, product: row.product, qty: Number(row.qty) || 1,
                                      portable: row.portable, destName: row.to || row.detail, photos: row.photos,
                                      itemId: r?.itemId ?? '', categoryId: r?.categoryId ?? '', category: r?.category ?? '', color: r?.color ?? '',
                                      serial: r?.serial ?? '', lotNumber: r?.lotNumber ?? '', lotExpiry: r?.lotExpiry ?? '',
                                      shelfId: r?.shelfId ?? '', portableId: r?.portableId ?? '', locationDetails: r?.locationDetails ?? '',
                                      trackPieces: !!r?.trackPieces, pieces: r?.pieces ?? [],
                                    })
                                  }}
                                  disabled={rowBusy}
                                  style={iconBtn(rowBusy)}
                                >
                                  <IconPencil size={15} />
                                </button>
                              )}
                              {/* print the barcode label — open and fulfilled check-ins (fulfilled rows show only this) */}
                              {isInbound && !row.rejected && (
                                <button {...hoverLabel(t.printBarcode)} onClick={() => { setTip(null); print(row) }} disabled={rowBusy} style={iconBtn(rowBusy)}>
                                  <IconPrinter size={15} />
                                </button>
                              )}
                              {canAct && row.actionable && (
                              <>
                              <button onClick={() => doAction(row.numId, 'fulfill', row)} disabled={rowBusy} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 12.5, padding: '7px 14px', borderRadius: 8, cursor: rowBusy ? 'wait' : 'pointer', whiteSpace: 'nowrap', opacity: rowBusy ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {fulfilling && <Spinner size={13} />}
                                {t.fulfil}
                              </button>
                              <button onClick={() => doAction(row.numId, 'reject')} disabled={rowBusy} style={{ border: '1px solid #E8D0D0', background: '#fff', color: '#C23B3B', fontWeight: 600, fontSize: 12.5, padding: '7px 12px', borderRadius: 8, cursor: rowBusy ? 'wait' : 'pointer', opacity: rowBusy ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {rejecting && <Spinner size={13} />}
                                {t.reject}
                              </button>
                              </>
                              )}
                            </>
                          )
                        })()}
                      </>
                    )
                  : (
                    <>
                      {row.canApprove && (
                        <>
                          <button onClick={() => p.approveReq(row.reqId)} style={{ border: 'none', background: '#0F7A52', color: '#fff', fontWeight: 600, fontSize: 12.5, padding: '7px 14px', borderRadius: 8, cursor: 'pointer' }}>
                            {t.approve}
                          </button>
                          <button onClick={() => p.rejectReq(row.reqId)} style={{ border: '1px solid #E8D0D0', background: '#fff', color: '#C23B3B', fontWeight: 600, fontSize: 12.5, padding: '7px 12px', borderRadius: 8, cursor: 'pointer' }}>
                            {t.reject}
                          </button>
                        </>
                      )}
                      {row.canFulfil && (
                        <button onClick={() => p.fulfilReq(row.reqId)} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 12.5, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          {t.fulfil}
                        </button>
                      )}
                    </>
                  )}
              </span>
            </div>
          ))
        )}
        </div>
        </div>
        {loading ? null : using ? (
          <Pagination
            page={Math.max(0, remote!.page - 1)}
            pageCount={remote!.totalPages}
            total={remote!.total}
            start={(remote!.page - 1) * remote!.pageSize}
            end={(remote!.page - 1) * remote!.pageSize + remote!.rows.length}
            onPage={(pp) => setApiPage(pp + 1)}
          />
        ) : (
          <Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} start={paged.start} end={paged.end} onPage={paged.setPage} />
        )}
      </div>

      {editing && <InboundCreateForm edit={editing} onClose={() => setEditing(null)} />}
      {photoTarget && <InboundPhotosModal target={photoTarget} onClose={() => setPhotoTarget(null)} />}
      {serialsOf && token && (
        <RequestSerialsModal
          ar={ar}
          accent={accent}
          token={token}
          requestId={Number(serialsOf.numId)}
          reference={serialsOf.id}
          product={serialsOf.product}
          count={serialsOf.pieceCount}
          first={serialsOf.src?.pieces ?? []}
          canEditCondition={permissions.canRequest}
          afterFulfil={serialsAfterFulfil}
          onClose={() => setSerialsOf(null)}
        />
      )}
      {fulfilPick && token && (
        <FulfilPiecesModal
          ar={ar}
          accent={accent}
          token={token}
          reference={fulfilPick.row.id}
          product={fulfilPick.row.product}
          itemId={fulfilPick.row.src?.itemId ?? ''}
          qty={Number(fulfilPick.row.qty) || 0}
          shelfId={flowKey === 'transfers' ? fulfilPick.row.src?.fromShelfId || undefined : undefined}
          busy={actingId === `${fulfilPick.row.numId}:fulfill`}
          error={fulfilPick.error}
          onFulfil={(ids) => doAction(fulfilPick.row.numId, 'fulfill', fulfilPick.row, ids)}
          onClose={() => setFulfilPick(null)}
        />
      )}

      {tip && (
        <div
          dir={ar ? 'rtl' : 'ltr'}
          style={{
            position: 'fixed', left: tip.x, top: tip.y - 12 - tip.lines.length * 17, zIndex: 1000,
            background: '#0B2A3B', color: '#fff', fontSize: 12, fontWeight: 500, lineHeight: 1.4,
            padding: '7px 10px', borderRadius: 8, whiteSpace: 'nowrap', pointerEvents: 'none',
            boxShadow: '0 6px 18px -6px rgba(11,42,59,0.5)', maxWidth: '60vw',
          }}
        >
          {tip.lines.map((l, i) => (
            <div key={i} style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{l}</div>
          ))}
        </div>
      )}
    </div>
  )
}
