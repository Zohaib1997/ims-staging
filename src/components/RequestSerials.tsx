import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getAllPieces, getMskuHistory, normalizeMskuHistory, setPieceCondition, type MskuHistory, type PieceRef } from '../portal/api'
import { printBarcodes } from '../portal/barcode'
import { fmtDateTime } from '../portal/dates'
import ConditionEditor, { ConditionBadge, PhotoStrip } from './ConditionEditor'
import { draftFrom, draftProblem, removedIds, type ConditionDraft } from './conditionDraft'
import SerialPicker from './SerialPicker'
import Spinner from './Spinner'

function Shell({ onClose, title, sub, children }: { onClose: () => void; title: string; sub: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Esc closes only the topmost dialog (the asset history opens over the serials list)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const open = document.querySelectorAll('[role="dialog"]')
      if (open[open.length - 1] === ref.current) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, backdropFilter: 'blur(2px)' }}>
      <div ref={ref} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ background: '#fff', borderRadius: 18, width: 460, maxWidth: '92vw', padding: 26, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
          <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>{title}</h2>
          <button onClick={onClose} aria-label="Close" style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17, flexShrink: 0 }}>×</button>
        </div>
        <p style={{ fontSize: 13, color: '#7e93a0', margin: '0 0 16px' }}>{sub}</p>
        {children}
      </div>
    </div>
  )
}

// The serials on one request, with each one's condition. The list row carries the first 50; the
// rest (and the list again after a condition changes) load from /inventory/pieces by request_id.
// Clicking a serial opens its history, where its condition can be changed.
export function RequestSerialsModal({
  ar,
  accent,
  token,
  requestId,
  reference,
  product,
  count,
  first,
  canEditCondition,
  afterFulfil,
  onClose,
}: {
  ar: boolean
  accent: string
  token: string
  requestId: number
  reference: string
  product: string
  count: number
  first: PieceRef[]
  canEditCondition: boolean
  afterFulfil?: boolean // just fulfilled with generated codes: prompt to mark the damaged ones
  onClose: () => void
}) {
  // bumped after a condition change, to load the list again
  const [nonce, setNonce] = useState(0)
  const needLoad = count > first.length || nonce > 0
  const loadKey = needLoad ? `${requestId}|${nonce}` : ''
  const [loaded, setLoaded] = useState<{ key: string; pieces: PieceRef[]; error: string } | null>(null)
  useEffect(() => {
    if (!loadKey) return
    let cancelled = false
    ;(async () => {
      const res = await getAllPieces(token, { request_id: requestId })
      if (!cancelled) setLoaded({ key: loadKey, pieces: res.pieces, error: res.error })
    })()
    return () => {
      cancelled = true
    }
  }, [loadKey, token, requestId])

  // keep the previous list on screen while it reloads
  const pieces = loaded && loaded.pieces.length ? loaded.pieces : first
  const loadingMore = !!loadKey && loaded?.key !== loadKey && count > pieces.length
  const serials = pieces.map((x) => x.serial || `#${x.id}`)
  const damaged = pieces.filter((x) => x.condition === 'damaged').length
  const [historyOf, setHistoryOf] = useState<PieceRef | null>(null)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(serials.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard blocked — the list stays selectable */
    }
  }

  const [blocked, setBlocked] = useState(false)
  const printAll = () => setBlocked(!printBarcodes(serials.map((sn) => ({ value: sn, lines: [product, reference] })), `${reference} · ${serials.length}`))
  const btn = { border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontSize: 12, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', flexShrink: 0 } as const

  return (
    <Shell
      onClose={onClose}
      title={`${ar ? 'الأرقام التسلسلية' : 'Serials'} · ${reference}`}
      sub={[product, `${count} ${ar ? 'قطعة' : count === 1 ? 'piece' : 'pieces'}`, damaged ? (ar ? `${damaged} تالف` : `${damaged} damaged`) : ''].filter(Boolean).join(' · ')}
    >
      {afterFulfil && (
        <div style={{ fontSize: 12.5, color: '#2C6BA8', background: '#EEF4FA', borderRadius: 9, padding: '9px 12px', marginBottom: 12 }}>
          {ar ? 'تم إنشاء الرموز. إن كان أي أصل تالفًا، اضغط على رمزه لتسجيل حالته.' : 'The codes were generated. If any asset is damaged, click its code to set its condition.'}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10 }}>
        <span style={{ fontSize: 12, color: '#93a6b1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {loadingMore ? (
            <>
              <Spinner size={12} />
              {ar ? `يُعرض ${pieces.length} — جارٍ تحميل البقية…` : `Showing ${pieces.length} — loading the rest…`}
            </>
          ) : loaded?.error ? (
            ar ? `يُعرض ${serials.length} فقط · ${loaded.error}` : `Showing only ${serials.length} · ${loaded.error}`
          ) : null}
        </span>
        {serials.length > 0 && (
          <span style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
            <button onClick={copy} style={btn}>
              {copied ? (ar ? 'تم النسخ' : 'Copied') : ar ? 'نسخ الكل' : 'Copy all'}
            </button>
            {/* one sticker per MSKU; waits for the full list so none is missed */}
            <button onClick={printAll} disabled={loadingMore} style={{ ...btn, cursor: loadingMore ? 'wait' : 'pointer', opacity: loadingMore ? 0.6 : 1 }}>
              {ar ? `طباعة الملصقات (${serials.length})` : `Print stickers (${serials.length})`}
            </button>
          </span>
        )}
      </div>
      {blocked && <div style={{ fontSize: 12, color: '#C23B3B', marginBottom: 8 }}>{ar ? 'اسمح بالنوافذ المنبثقة للطباعة' : 'Allow pop-ups to print'}</div>}
      <div style={{ border: '1px solid #E8EEF2', borderRadius: 10, maxHeight: 320, overflowY: 'auto', padding: '6px 6px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '2px 8px' }}>
        {pieces.length === 0 ? (
          <span style={{ fontSize: 12.5, color: '#9aabb6', padding: 6 }}>{ar ? 'لا توجد أرقام تسلسلية' : 'No serials'}</span>
        ) : (
          pieces.map((x, i) => {
            const bad = x.condition === 'damaged'
            return (
              <button
                key={`${x.id}-${i}`}
                onClick={() => setHistoryOf(x)}
                title={bad ? `${ar ? 'تالف' : 'Damaged'} · ${x.conditionNote}` : ar ? 'سجل الأصل' : 'Asset history'}
                className="rp-link"
                style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: '4px 6px', borderRadius: 6, cursor: 'pointer', textAlign: 'start', minWidth: 0 }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.serial || `#${x.id}`}</span>
                {bad && <span style={{ fontSize: 10, fontWeight: 700, color: '#C23B3B', background: '#FBEDED', borderRadius: 999, padding: '1px 6px', flexShrink: 0 }}>{ar ? 'تالف' : 'Damaged'}</span>}
              </button>
            )
          })
        )}
      </div>
      {historyOf && (
        <MskuHistoryModal
          ar={ar}
          accent={accent}
          token={token}
          pieceId={historyOf.id}
          msku={historyOf.serial}
          canEdit={canEditCondition}
          onChanged={() => setNonce((n) => n + 1)}
          onClose={() => setHistoryOf(null)}
        />
      )}
    </Shell>
  )
}

// Fulfil a check-out / transfer of a tracked item that was raised before tracking was turned
// on (so it names no serials): pick exactly `qty` pieces, then fulfil with them.
export function FulfilPiecesModal({
  ar,
  accent,
  token,
  reference,
  product,
  itemId,
  qty,
  shelfId,
  busy,
  error,
  onFulfil,
  onClose,
}: {
  ar: boolean
  accent: string
  token: string
  reference: string
  product: string
  itemId: string
  qty: number
  shelfId?: string // transfer: the pieces must be on its From shelf
  busy: boolean
  error: string
  onFulfil: (pieceIds: number[]) => void
  onClose: () => void
}) {
  const [ids, setIds] = useState<string[]>([])
  const ok = ids.length === qty && qty > 0
  return (
    <Shell
      onClose={onClose}
      title={`${ar ? 'تنفيذ' : 'Fulfil'} · ${reference}`}
      sub={ar ? `${product} · رُفع هذا الطلب قبل تشغيل تتبّع القطع، فاختر ${qty} قطعة بأرقامها.` : `${product} · raised before piece tracking was on, so choose the ${qty} exact ${qty === 1 ? 'piece' : 'pieces'}.`}
    >
      {itemId ? (
        <SerialPicker
          ar={ar}
          accent={accent}
          token={token}
          params={{ item_id: Number(itemId), status: 'in_storage', available: true, ...(shelfId ? { shelf_id: Number(shelfId) } : {}) }}
          value={ids}
          onChange={setIds}
          exact={qty}
        />
      ) : (
        <div style={{ fontSize: 12.5, color: '#C23B3B' }}>{ar ? 'لا يحمل هذا الطلب معرّف الصنف، فلا يمكن عرض قطعه.' : "This request doesn't carry its item id, so its pieces can't be listed."}</div>
      )}
      {error && <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: '12px 0 0' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
        <button onClick={onClose} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '10px 18px', borderRadius: 10, cursor: 'pointer' }}>{ar ? 'إلغاء' : 'Cancel'}</button>
        <button
          onClick={() => ok && !busy && onFulfil(ids.map(Number))}
          disabled={!ok || busy}
          style={{ border: 'none', background: !ok || busy ? '#cfdbe2' : accent, color: !ok || busy ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '10px 22px', borderRadius: 10, cursor: !ok || busy ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}
        >
          {busy && <Spinner />}
          {ar ? 'تنفيذ' : 'Fulfil'}
        </button>
      </div>
    </Shell>
  )
}

// One asset (MSKU): where it is now, its condition and dates, and every movement, newest first
// (recorded from backend 1.0 on). `canEdit` (officer and above) offers "Change condition".
export function MskuHistoryModal({
  ar,
  accent,
  token,
  pieceId,
  msku,
  canEdit = false,
  onChanged,
  onClose,
}: {
  ar: boolean
  accent: string
  token: string
  pieceId: string
  msku: string
  canEdit?: boolean
  onChanged?: () => void
  onClose: () => void
}) {
  // bumped after a condition change, to load the history again
  const [nonce, setNonce] = useState(0)
  const key = `${pieceId}|${msku}|${nonce}`
  const [res, setRes] = useState<{ key: string; data: MskuHistory | null; error: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const r = await getMskuHistory(token, pieceId ? { piece_id: Number(pieceId) } : { msku })
      if (cancelled) return
      const data = r.ok ? normalizeMskuHistory(r.data) : null
      if (!data) console.error('[MSKU] history failed', r.status, r.error ?? r.data)
      setRes({ key, data, error: data ? '' : r.error || 'Unrecognised history data' })
    })()
    return () => {
      cancelled = true
    }
  }, [token, pieceId, msku, key])
  const h = res?.data
  const fmt = (iso: string) => fmtDateTime(iso, ar)
  const dot = (type: string, condition: string) =>
    type === 'condition'
      ? condition === 'damaged' ? '#C23B3B' : '#3F8A66'
      : ({ check_in: '#0F7A52', return: '#6A4BA8', check_out: '#A9690A', transfer: '#2C6BA8' } as Record<string, string>)[type] || '#5b7280'

  // ---- change condition ----
  const [draft, setDraft] = useState<ConditionDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [tried, setTried] = useState(false)
  // a piece on a pending check-in gets its condition from that check-in (the backend refuses here)
  const editable = canEdit && !!h && h.statusValue !== 'expected'
  const save = async () => {
    if (!draft || !h || saving) return
    setTried(true)
    if (draftProblem(draft, ar)) return
    setSaving(true)
    setSaveError('')
    const target = h.pieceId ? { piece_id: Number(h.pieceId) } : { msku: h.msku || msku }
    const r = await setPieceCondition(
      token,
      draft.condition === 'good'
        ? { ...target, condition: 'good' }
        : {
            ...target,
            condition: 'damaged',
            note: draft.note.trim(),
            ...(draft.photos.length ? { photos: draft.photos } : {}),
            ...(removedIds(draft).length ? { removed_photos: removedIds(draft) } : {}),
          },
    )
    setSaving(false)
    if (!r.ok) {
      setSaveError(r.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
      return
    }
    setDraft(null)
    setTried(false)
    setNonce((n) => n + 1)
    onChanged?.()
  }

  const cell = (label: string, value: ReactNode, wide = false) => (
    <div style={{ background: '#fff', padding: '10px 12px', ...(wide ? { gridColumn: '1 / -1' } : {}) }}>
      <div style={{ fontSize: 11, color: '#93a6b1', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a', marginTop: 3 }}>{value}</div>
    </div>
  )
  const c = h?.cond

  return (
    <Shell onClose={onClose} title={msku || `#${pieceId}`} sub={h ? [h.product, h.sku && `SKU ${h.sku}`, h.category].filter(Boolean).join(' · ') : ar ? 'سجل الأصل' : 'Asset history'}>
      {!res ? (
        [0, 1, 2].map((i) => <span key={i} className="rp-skel" style={{ display: 'block', height: 14, margin: '10px 0', width: `${75 - i * 15}%` }} />)
      ) : !h ? (
        <div style={{ fontSize: 12.5, color: '#C23B3B' }}>{(ar ? 'تعذّر تحميل السجل · ' : "Couldn't load the history · ") + res.error}</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: '#E8EEF2', border: '1px solid #E8EEF2', borderRadius: 10, overflow: 'hidden', marginBottom: 14 }}>
            {cell(ar ? 'الحالة' : 'Status', h.statusLabel || '—')}
            {cell(ar ? 'طلب مفتوح' : 'Open request', h.openRequestId ? `#${h.openRequestId}` : '—')}
            {cell(ar ? 'تاريخ الاستلام' : 'Checked in', c?.checkedInDate ? fmt(c.checkedInDate) : '—')}
            {cell(ar ? 'تاريخ التسليم' : 'Checked out', c?.checkedOutDate ? fmt(c.checkedOutDate) : '—')}
            {cell(h.statusValue === 'checked_out' ? (ar ? 'آخر موقع' : 'Last stored at') : ar ? 'الموقع' : 'Location', h.location || '—', true)}
          </div>

          {/* condition: badge, the damage note and photos; officers and above can change it */}
          <div style={{ border: `1px solid ${c?.condition === 'damaged' ? '#F0D2D2' : '#E8EEF2'}`, borderRadius: 10, padding: 12, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#3c5666' }}>
                {ar ? 'حالة الأصل' : 'Condition'}
                {c?.condition ? <ConditionBadge ar={ar} value={c.condition} label={c.conditionLabel} /> : <span style={{ fontWeight: 500, color: '#93a6b1' }}>—</span>}
              </span>
              {editable && !draft && (
                <button onClick={() => { setDraft(draftFrom(c!)); setTried(false); setSaveError('') }} style={{ border: 'none', background: 'none', color: '#2C6BA8', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 }}>
                  {ar ? 'تغيير الحالة' : 'Change condition'}
                </button>
              )}
            </div>
            {!draft && c?.condition === 'damaged' && (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {c.conditionNote && <div style={{ fontSize: 12.5, color: '#5b7280', whiteSpace: 'pre-wrap' }}>{c.conditionNote}</div>}
                <PhotoStrip photos={c.conditionPhotos} />
              </div>
            )}
            {draft && (
              <div style={{ marginTop: 10 }}>
                <ConditionEditor ar={ar} value={draft} onChange={setDraft} showProblem={tried} />
                {draft.condition === 'good' && c?.condition === 'damaged' && (
                  <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 6 }}>{ar ? 'ستُحذف ملاحظة الضرر وصوره.' : 'The damage note and photos will be cleared.'}</div>
                )}
                {saveError && <div style={{ fontSize: 12, color: '#C23B3B', marginTop: 8 }}>{saveError}</div>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                  <button onClick={() => setDraft(null)} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 12.5, padding: '7px 14px', borderRadius: 8, cursor: 'pointer' }}>{ar ? 'إلغاء' : 'Cancel'}</button>
                  <button onClick={save} disabled={saving} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 12.5, padding: '7px 16px', borderRadius: 8, cursor: saving ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {saving && <Spinner size={12} />}
                    {ar ? 'حفظ' : 'Save'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {(h.msku || msku) && (
            <button
              onClick={() => printBarcodes([{ value: h.msku || msku, lines: [h.product, h.sku && `SKU ${h.sku}`].filter(Boolean) }])}
              style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontSize: 12, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', margin: '0 0 16px' }}
            >
              {ar ? 'طباعة الملصق' : 'Print sticker'}
            </button>
          )}
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 10px' }}>{ar ? 'الحركات' : 'Movements'}</h3>
          {h.movements.length === 0 ? (
            <div style={{ fontSize: 12.5, color: '#9aabb6' }}>{ar ? 'لا توجد حركات مسجلة بعد.' : 'No movements recorded yet.'}</div>
          ) : (
            h.movements.map((m, i) => (
              <div key={i} style={{ display: 'flex', gap: 11, paddingBottom: 13 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: dot(m.type, m.condition), marginTop: 4, flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a' }}>
                    {m.typeLabel}
                    {m.type === 'condition' && m.conditionLabel && <span style={{ fontWeight: 600, color: m.condition === 'damaged' ? '#C23B3B' : '#3F8A66' }}> · {m.conditionLabel}</span>}
                    {m.reference && <span style={{ fontWeight: 500, color: '#93a6b1' }}> · {m.reference}</span>}
                  </div>
                  {(m.from || m.to) && (
                    <div style={{ fontSize: 12, color: '#5b7280', marginTop: 2 }}>
                      {m.from && m.to ? `${m.from} → ${m.to}` : m.to || m.from}
                    </div>
                  )}
                  {m.note && <div style={{ fontSize: 12, color: '#5b7280', marginTop: 2, whiteSpace: 'pre-wrap' }}>{m.note}</div>}
                  {m.photos.length > 0 && (
                    <div style={{ marginTop: 5 }}>
                      <PhotoStrip photos={m.photos} size={44} />
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 2 }}>{[fmt(m.date), m.by].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
            ))
          )}
        </>
      )}
    </Shell>
  )
}
