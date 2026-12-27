import { useEffect, useState, type ReactNode } from 'react'
import { getAllPieces, getMskuHistory, normalizeMskuHistory, type MskuHistory, type PieceRef } from '../portal/api'
import { printBarcodes } from '../portal/barcode'
import SerialPicker from './SerialPicker'
import Spinner from './Spinner'

function Shell({ onClose, title, sub, children }: { onClose: () => void; title: string; sub: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, backdropFilter: 'blur(2px)' }}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ background: '#fff', borderRadius: 18, width: 460, maxWidth: '92vw', padding: 26, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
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

// The serials on one request. The list row carries the first 50; the rest load from
// /inventory/pieces by request_id.
export function RequestSerialsModal({
  ar,
  token,
  requestId,
  reference,
  product,
  count,
  first,
  onClose,
}: {
  ar: boolean
  token: string
  requestId: number
  reference: string
  product: string
  count: number
  first: PieceRef[]
  onClose: () => void
}) {
  const needMore = count > first.length
  const [more, setMore] = useState<{ serials: string[]; error: string } | null>(null)
  useEffect(() => {
    if (!needMore) return
    let cancelled = false
    ;(async () => {
      const res = await getAllPieces(token, { request_id: requestId })
      if (!cancelled) setMore({ serials: res.pieces.map((x) => x.serial), error: res.error })
    })()
    return () => {
      cancelled = true
    }
  }, [needMore, token, requestId])

  const serials = more && more.serials.length ? more.serials : first.map((x) => x.serial || `#${x.id}`)
  const loadingMore = needMore && !more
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
    <Shell onClose={onClose} title={`${ar ? 'الأرقام التسلسلية' : 'Serials'} · ${reference}`} sub={`${product} · ${count} ${ar ? 'قطعة' : count === 1 ? 'piece' : 'pieces'}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10 }}>
        <span style={{ fontSize: 12, color: '#93a6b1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {loadingMore ? (
            <>
              <Spinner size={12} />
              {ar ? `يُعرض ${first.length} — جارٍ تحميل البقية…` : `Showing ${first.length} — loading the rest…`}
            </>
          ) : more?.error ? (
            ar ? `يُعرض ${serials.length} فقط · ${more.error}` : `Showing only ${serials.length} · ${more.error}`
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
      <div style={{ border: '1px solid #E8EEF2', borderRadius: 10, maxHeight: 320, overflowY: 'auto', padding: '8px 12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '4px 12px' }}>
        {serials.length === 0 ? (
          <span style={{ fontSize: 12.5, color: '#9aabb6' }}>{ar ? 'لا توجد أرقام تسلسلية' : 'No serials'}</span>
        ) : (
          serials.map((sn, i) => (
            <span key={`${sn}-${i}`} style={{ fontSize: 12.5, fontWeight: 600, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums', padding: '3px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {sn}
            </span>
          ))
        )}
      </div>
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

// One asset (MSKU): where it is now and every movement, newest first (recorded from backend 1.0 on)
export function MskuHistoryModal({ ar, token, pieceId, msku, onClose }: { ar: boolean; token: string; pieceId: string; msku: string; onClose: () => void }) {
  const [res, setRes] = useState<{ data: MskuHistory | null; error: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const r = await getMskuHistory(token, pieceId ? { piece_id: Number(pieceId) } : { msku })
      if (cancelled) return
      const data = r.ok ? normalizeMskuHistory(r.data) : null
      if (!data) console.error('[MSKU] history failed', r.status, r.error ?? r.data)
      setRes({ data, error: data ? '' : r.error || 'Unrecognised history data' })
    })()
    return () => {
      cancelled = true
    }
  }, [token, pieceId, msku])
  const h = res?.data
  const fmt = (iso: string) => {
    if (!iso) return ''
    // dates are UTC without a zone marker
    const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
    return isNaN(d.getTime()) ? iso : d.toLocaleString(ar ? 'ar-SA' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
  const dot = (type: string) =>
    ({ check_in: '#0F7A52', return: '#6A4BA8', check_out: '#A9690A', transfer: '#2C6BA8' } as Record<string, string>)[type] || '#5b7280'

  return (
    <Shell onClose={onClose} title={msku || `#${pieceId}`} sub={h ? [h.product, h.sku && `SKU ${h.sku}`, h.category].filter(Boolean).join(' · ') : ar ? 'سجل الأصل' : 'Asset history'}>
      {!res ? (
        [0, 1, 2].map((i) => <span key={i} className="rp-skel" style={{ display: 'block', height: 14, margin: '10px 0', width: `${75 - i * 15}%` }} />)
      ) : !h ? (
        <div style={{ fontSize: 12.5, color: '#C23B3B' }}>{(ar ? 'تعذّر تحميل السجل · ' : "Couldn't load the history · ") + res.error}</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: '#E8EEF2', border: '1px solid #E8EEF2', borderRadius: 10, overflow: 'hidden', marginBottom: 16 }}>
            <div style={{ background: '#fff', padding: '10px 12px' }}>
              <div style={{ fontSize: 11, color: '#93a6b1', fontWeight: 600 }}>{ar ? 'الحالة' : 'Status'}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a', marginTop: 3 }}>{h.statusLabel || '—'}</div>
            </div>
            <div style={{ background: '#fff', padding: '10px 12px' }}>
              <div style={{ fontSize: 11, color: '#93a6b1', fontWeight: 600 }}>{ar ? 'طلب مفتوح' : 'Open request'}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a', marginTop: 3 }}>{h.openRequestId ? `#${h.openRequestId}` : '—'}</div>
            </div>
            <div style={{ background: '#fff', padding: '10px 12px', gridColumn: '1 / -1' }}>
              <div style={{ fontSize: 11, color: '#93a6b1', fontWeight: 600 }}>{h.statusValue === 'checked_out' ? (ar ? 'آخر موقع' : 'Last stored at') : ar ? 'الموقع' : 'Location'}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a', marginTop: 3 }}>{h.location || '—'}</div>
            </div>
          </div>
          {(h.msku || msku) && (
            <button
              onClick={() => printBarcodes([{ value: h.msku || msku, lines: [h.product, h.sku && `SKU ${h.sku}`].filter(Boolean) }])}
              style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontSize: 12, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', margin: '-4px 0 16px' }}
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
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: dot(m.type), marginTop: 4, flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a' }}>
                    {m.typeLabel}
                    {m.reference && <span style={{ fontWeight: 500, color: '#93a6b1' }}> · {m.reference}</span>}
                  </div>
                  {(m.from || m.to) && (
                    <div style={{ fontSize: 12, color: '#5b7280', marginTop: 2 }}>
                      {m.from && m.to ? `${m.from} → ${m.to}` : m.to || m.from}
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
