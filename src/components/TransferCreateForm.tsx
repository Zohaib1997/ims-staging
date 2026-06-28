import { useEffect, useState, type CSSProperties } from 'react'
import {
  createTransfer,
  getCatalog,
  getCatalogItem,
  getLocations,
  normalizeCatalog,
  normalizeItem,
  normalizeLocations,
  type CatalogItem,
  type LocSite,
} from '../portal/api'
import { usePortal } from '../portal/usePortal'
import SearchSelect from './SearchSelect'
import Spinner from './Spinner'

const inputBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
}

interface ShelfOpt {
  id: string
  label: string
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12.5, fontWeight: 600, color: '#5b7280', margin: '0 0 8px' }}>
      <span>{children}</span>
      {hint && <span style={{ fontSize: 11.5, color: '#aab9c2' }}>{hint}</span>}
    </label>
  )
}

export default function TransferCreateForm() {
  const p = usePortal()
  const { ar, t, accent } = p
  const token = p.state.session?.token as string

  const [items, setItems] = useState<CatalogItem[]>([])
  const [warehouses, setWarehouses] = useState<LocSite[]>([])
  const [shelves, setShelves] = useState<ShelfOpt[]>([]) // flat — for the From-shelf label
  const [optsLoading, setOptsLoading] = useState(true)
  const [itemId, setItemId] = useState('')
  const [fromShelf, setFromShelf] = useState('') // the source shelf (selectable when item is in several)
  const [fromLocs, setFromLocs] = useState<{ id: string; label: string; qty: number }[]>([]) // where the item is stocked
  const [itemQty, setItemQty] = useState(0) // total on hand (fallback)
  const [fromLabelFallback, setFromLabelFallback] = useState('')
  const [toSiteId, setToSiteId] = useState('')
  const [toShelf, setToShelf] = useState('')
  const [qty, setQty] = useState('1')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // load items (with stock) and the warehouse hierarchy
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [cat, locRes] = await Promise.all([
        getCatalog(token, { page: 1, page_size: 100, search: '' }),
        getLocations(token),
      ])
      if (cancelled) return
      // only items with stock can be transferred — hide out-of-stock entirely
      const list = ((cat.ok && normalizeCatalog(cat.data)?.items) || []).filter((i) => i.qty > 0)
      setItems(list)
      setItemId(list[0]?.id ?? '')
      const locs = (locRes.ok && normalizeLocations(locRes.data)) || null
      const whs = locs?.warehouses ?? []
      const flat: ShelfOpt[] = []
      whs.forEach((s) =>
        s.zones.forEach((z) =>
          z.shelves.forEach((h) => flat.push({ id: h.id, label: `${s.name} · ${z.name} · ${h.name}` })),
        ),
      )
      setWarehouses(whs)
      setShelves(flat)
      setToSiteId(whs[0]?.id ?? '')
      setOptsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  // when the item changes, load the shelves it's stocked in (the From options) + on-hand qty
  useEffect(() => {
    if (!itemId) return
    let cancelled = false
    ;(async () => {
      const res = await getCatalogItem(token, itemId)
      if (cancelled) return
      const detail = res.ok ? normalizeItem(res.data) : null
      setItemQty(detail?.qty ?? 0)
      setFromLabelFallback(detail?.location ?? '')
      // only real shelves with stock can be a transfer source
      const fl = (detail?.stockByLocation ?? [])
        .filter((l) => l.qty > 0 && l.shelfId)
        .map((l) => ({ id: l.shelfId, label: `${l.shelf || '—'} · ${l.qty} ${t.onHand}`, qty: l.qty }))
      setFromLocs(fl)
      setFromShelf(fl[0]?.id ?? detail?.shelfId ?? '')
      setQty('1')
    })()
    return () => {
      cancelled = true
    }
  }, [itemId, token, t.onHand])

  // ---- To: site → zone · shelf cascade (excluding the From shelf) ----
  const selectedToSite = warehouses.find((w) => w.id === toSiteId)
  const toShelfOptions = (selectedToSite?.zones ?? [])
    .flatMap((z) => z.shelves.map((s) => ({ id: s.id, label: `${z.name} · ${s.name}` })))
    .filter((o) => o.id !== fromShelf)
  const pickToSite = (id: string) => {
    setToSiteId(id)
    setToShelf('') // let the user choose a zone·shelf in the new site
  }

  const fromLabel = shelves.find((s) => s.id === fromShelf)?.label || fromLabelFallback || '—'
  const multiFrom = fromLocs.length > 1
  const selectedFromLoc = fromLocs.find((l) => l.id === fromShelf)
  // quantity is capped at the chosen source shelf's stock (else the item's total)
  const maxQty = selectedFromLoc?.qty ?? itemQty
  const pickFrom = (id: string) => {
    setFromShelf(id)
    setQty('1')
  }

  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const qtyN = num(qty)
  const over = maxQty > 0 && qtyN > maxQty
  const sameShelf = !!fromShelf && fromShelf === toShelf
  const invalid = !itemId || !fromShelf || !toShelf || sameShelf || qtyN < 1 || over

  const submit = async () => {
    if (invalid || busy) return
    setBusy(true)
    setError('')
    const res = await createTransfer(token, {
      item_id: Number(itemId),
      from_shelf_id: Number(fromShelf),
      to_shelf_id: Number(toShelf),
      quantity: qtyN,
      ...(note.trim() ? { note: note.trim() } : {}),
    })
    setBusy(false)
    if (res.ok) {
      p.closeRequestModal()
      p.toast(ar ? 'تم رفع طلب النقل' : 'Transfer request raised')
      p.go('transfers')
      p.refreshData()
    } else {
      setError(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }

  return (
    <div onClick={p.closeRequestModal} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, width: 460, maxWidth: '92vw', padding: 28, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{t.newTransfer}</h2>
          <button onClick={p.closeRequestModal} style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17 }}>×</button>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '0 0 20px' }}>{t.transfersSub}</p>

        {optsLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <span key={i} className="rp-skel" style={{ height: 44, borderRadius: 10 }} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <Label>{t.selectItem}</Label>
              <SearchSelect
                ar={ar}
                value={itemId}
                onChange={setItemId}
                options={items.map((i) => ({ id: i.id, label: `${i.code ? `${i.code} · ` : ''}${i.name} · ${i.qty} ${t.onHand}` }))}
              />
            </div>

            <div>
              <Label hint={multiFrom ? (ar ? 'من أين يُنقل' : 'move from') : undefined}>{t.fromShelf}</Label>
              {multiFrom ? (
                // item is stocked in several shelves — let the user pick the source
                <SearchSelect ar={ar} value={fromShelf} onChange={pickFrom} options={fromLocs} />
              ) : (
                // single location — read-only
                <div style={{ ...inputBase, display: 'flex', alignItems: 'center', background: '#EEF2F5', color: '#5b7280', cursor: 'not-allowed', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {fromLabel}
                </div>
              )}
            </div>

            <div>
              <Label>{t.toSite}</Label>
              <SearchSelect ar={ar} value={toSiteId} onChange={pickToSite} options={warehouses.map((w) => ({ id: w.id, label: w.displayName || w.name }))} />
            </div>

            <div>
              <Label>{t.toShelf}</Label>
              <SearchSelect ar={ar} value={toShelf} onChange={setToShelf} options={toShelfOptions} />
              {sameShelf && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{ar ? 'اختر رفًّا مختلفًا.' : 'Choose a different shelf.'}</div>}
            </div>

            <div style={{ width: 160 }}>
              <Label hint={maxQty > 0 ? `${maxQty} ${t.onHand}` : undefined}>{t.quantity}</Label>
              <input type="number" min={1} max={maxQty || undefined} value={qty} onChange={(e) => setQty(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${over ? '#C23B3B' : '#E2E9EE'}` }} />
              {over && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{t.maxExceeded}</div>}
            </div>

            <div>
              <Label>{t.transferNote}</Label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.transferNotePlaceholder}
                className="rp-input"
                rows={2}
                style={{ ...inputBase, height: 'auto', padding: '10px 13px', resize: 'vertical', fontFamily: 'inherit' }}
              />
            </div>

            {error && <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: 0 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
              <button onClick={p.closeRequestModal} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>{t.cancel}</button>
              <button onClick={submit} disabled={invalid || busy} style={{ border: 'none', background: invalid || busy ? '#cfdbe2' : accent, color: invalid || busy ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, cursor: invalid || busy ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{busy && <Spinner />}{t.submitRequest}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
