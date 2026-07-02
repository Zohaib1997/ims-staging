import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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

// stock at one shelf for one item — values of the shelf → items index
type ShelfStock = { item: CatalogItem; qty: number }

// Session-lived cache of each item's per-shelf stock (shelf id → qty), keyed by
// item id. The catalog has no working shelf filter, so we derive shelf membership
// from item details — an expensive fan-out we pay for once, not on every modal open.
const stockCache = new Map<string, { shelfId: string; qty: number }[]>()

// Run async tasks with bounded concurrency so we don't fire dozens of heavy
// (photo-laden) detail requests at once.
async function pooled<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++])
  })
  await Promise.all(workers)
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12.5, fontWeight: 600, color: '#5b7280', margin: '0 0 8px' }}>
      <span>{children}</span>
      {hint && <span style={{ fontSize: 11.5, color: '#aab9c2' }}>{hint}</span>}
    </label>
  )
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h3 style={{ fontSize: 13, fontWeight: 700, color: '#1c3a4a', textTransform: 'uppercase', letterSpacing: '.4px', margin: '4px 0 -4px' }}>{children}</h3>
}

export default function TransferCreateForm() {
  const p = usePortal()
  const { ar, t, accent } = p
  const token = p.state.session?.token as string

  const [warehouses, setWarehouses] = useState<LocSite[]>([])
  // shelf id → items stocked there (with per-shelf qty). The catalog has no working
  // shelf filter, so we build this from each warehouse item's stock_by_location.
  const [shelfIndex, setShelfIndex] = useState<Record<string, ShelfStock[]>>({})
  const [optsLoading, setOptsLoading] = useState(true) // gates the whole modal (fast — locations only)
  const [itemsLoading, setItemsLoading] = useState(true) // gates only the item dropdown (the shelf-index fan-out)
  const touched = useRef(false) // true once the user changes a location picker
  // From location cascade
  const [fromCity, setFromCity] = useState('')
  const [fromSite, setFromSite] = useState('')
  const [fromShelf, setFromShelf] = useState('')
  // To location cascade
  const [toCity, setToCity] = useState('')
  const [toSite, setToSite] = useState('')
  const [toShelf, setToShelf] = useState('')
  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('1')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // warehouse hierarchy + shelf → items index. The location cascades only need the
  // (fast) locations call, so we open the modal on that and build the item index —
  // an item-detail fan-out with no working shelf filter — in the background.
  useEffect(() => {
    let cancelled = false
    // first shelf in the hierarchy, optionally excluding one / requiring stock
    const firstShelf = (whs: LocSite[], opts?: { exclude?: string; index?: Record<string, ShelfStock[]> }) => {
      for (const s of whs)
        for (const z of s.zones)
          for (const h of z.shelves) {
            if (opts?.exclude && h.id === opts.exclude) continue
            if (opts?.index && !opts.index[h.id]?.length) continue
            return { city: s.city, siteId: s.id, shelfId: h.id }
          }
      return null
    }
    ;(async () => {
      const [locRes, catRes] = await Promise.all([
        getLocations(token),
        getCatalog(token, { page: 1, page_size: 500, search: '', storage: 'warehouse' }),
      ])
      if (cancelled) return
      const locs = locRes.ok ? normalizeLocations(locRes.data) : null
      const whs = locs?.warehouses ?? []
      // only items with stock can be a transfer source — skip zero-on-hand entirely
      const list = ((catRes.ok && normalizeCatalog(catRes.data)?.items) || []).filter((i) => i.qty > 0)

      // --- open the modal now, with the cascade defaulted from the hierarchy ---
      const df = firstShelf(whs)
      const dt = firstShelf(whs, { exclude: df?.shelfId })
      setWarehouses(whs)
      setFromCity(df?.city ?? whs[0]?.city ?? '')
      setFromSite(df?.siteId ?? whs[0]?.id ?? '')
      setFromShelf(df?.shelfId ?? '')
      setToCity(dt?.city ?? whs[0]?.city ?? '')
      setToSite(dt?.siteId ?? whs[0]?.id ?? '')
      setToShelf(dt?.shelfId ?? '')
      setOptsLoading(false)

      // --- background: fetch uncached item details (throttled) and build the index ---
      const missing = list.filter((it) => !stockCache.has(it.id))
      await pooled(missing, 6, async (it) => {
        const r = await getCatalogItem(token, it.id)
        const d = r.ok ? normalizeItem(r.data) : null
        stockCache.set(
          it.id,
          (d?.stockByLocation ?? []).filter((l) => l.shelfId && l.qty > 0).map((l) => ({ shelfId: l.shelfId, qty: l.qty })),
        )
      })
      if (cancelled) return
      const index: Record<string, ShelfStock[]> = {}
      for (const it of list)
        for (const l of stockCache.get(it.id) ?? []) (index[l.shelfId] ||= []).push({ item: it, qty: l.qty })
      setShelfIndex(index)
      // snap From to the first stocked shelf, unless the user already picked a location
      if (!touched.current) {
        const stocked = firstShelf(whs, { index })
        if (stocked) {
          setFromCity(stocked.city)
          setFromSite(stocked.siteId)
          setFromShelf(stocked.shelfId)
        }
      }
      setItemsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  // first shelf of a site that has stock (for the From cascade), or any shelf (for To)
  const firstShelfOf = (siteId: string, opts?: { stockedOnly?: boolean; exclude?: string }) => {
    const s = warehouses.find((w) => w.id === siteId)
    for (const z of s?.zones ?? [])
      for (const h of z.shelves) {
        if (opts?.exclude && h.id === opts.exclude) continue
        if (opts?.stockedOnly && !(shelfIndex[h.id]?.length)) continue
        return h.id
      }
    return ''
  }

  const cities = [...new Set(warehouses.map((w) => w.city).filter(Boolean))]

  // ---- From cascade: only shelves that hold stock are valid sources ----
  const fromSites = warehouses.filter((w) => w.city === fromCity)
  const fromSiteObj = warehouses.find((w) => w.id === fromSite)
  const fromShelfOptions = (fromSiteObj?.zones ?? [])
    .flatMap((z) => z.shelves.map((h) => ({ id: h.id, label: `${z.name} · ${h.name}` })))
    .filter((o) => (shelfIndex[o.id]?.length ?? 0) > 0)
  const pickFromCity = (city: string) => {
    touched.current = true
    const s = warehouses.find((w) => w.city === city)
    const sid = s?.id ?? ''
    setFromCity(city)
    setFromSite(sid)
    setFromShelf(firstShelfOf(sid, { stockedOnly: true }))
  }
  const pickFromSite = (id: string) => {
    touched.current = true
    setFromSite(id)
    setFromShelf(firstShelfOf(id, { stockedOnly: true }))
  }
  const pickFromShelf = (id: string) => {
    touched.current = true
    setFromShelf(id)
  }

  // ---- To cascade: any shelf can receive (just not the From shelf) ----
  const toSites = warehouses.filter((w) => w.city === toCity)
  const toSiteObj = warehouses.find((w) => w.id === toSite)
  const toShelfOptions = (toSiteObj?.zones ?? [])
    .flatMap((z) => z.shelves.map((h) => ({ id: h.id, label: `${z.name} · ${h.name}` })))
    .filter((o) => o.id !== fromShelf)
  const pickToCity = (city: string) => {
    const s = warehouses.find((w) => w.city === city)
    const sid = s?.id ?? ''
    setToCity(city)
    setToSite(sid)
    setToShelf(firstShelfOf(sid, { exclude: fromShelf }))
  }
  const pickToSite = (id: string) => {
    setToSite(id)
    setToShelf(firstShelfOf(id, { exclude: fromShelf }))
  }

  // ---- items available at the chosen From shelf ----
  const shelfItems = useMemo(() => shelfIndex[fromShelf] ?? [], [shelfIndex, fromShelf])
  // keep a valid item selection as the From shelf changes
  useEffect(() => {
    setItemId((prev) => (shelfItems.some((e) => e.item.id === prev) ? prev : shelfItems[0]?.item.id ?? ''))
  }, [shelfItems])

  const selectedEntry = shelfItems.find((e) => e.item.id === itemId)
  const selected = selectedEntry?.item
  const maxQty = selectedEntry?.qty ?? 0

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
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="rp-skel" style={{ height: 44, borderRadius: 10 }} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <SectionHeading>{ar ? 'الموقع المصدر' : 'From location'}</SectionHeading>
            <div>
              <Label hint={ar ? 'من أين يُنقل' : 'move from'}>{t.city}</Label>
              <SearchSelect ar={ar} value={fromCity} onChange={pickFromCity} options={cities.map((c) => ({ id: c, label: c }))} />
            </div>
            <div>
              <Label>{t.site}</Label>
              <SearchSelect ar={ar} value={fromSite} onChange={pickFromSite} options={fromSites.map((w) => ({ id: w.id, label: w.name }))} />
            </div>
            <div>
              <Label>{`${t.zone} · ${t.shelf}`}</Label>
              <SearchSelect ar={ar} value={fromShelf} onChange={pickFromShelf} disabled={itemsLoading} placeholder={itemsLoading ? (ar ? 'جارٍ التحميل…' : 'Loading…') : fromShelfOptions.length === 0 ? (ar ? 'لا مخزون في هذا الموقع' : 'No stock at this site') : '—'} options={fromShelfOptions} />
            </div>

            <SectionHeading>{ar ? 'الموقع الوجهة' : 'To location'}</SectionHeading>
            <div>
              <Label hint={ar ? 'إلى أين' : 'move to'}>{t.city}</Label>
              <SearchSelect ar={ar} value={toCity} onChange={pickToCity} options={cities.map((c) => ({ id: c, label: c }))} />
            </div>
            <div>
              <Label>{t.site}</Label>
              <SearchSelect ar={ar} value={toSite} onChange={pickToSite} options={toSites.map((w) => ({ id: w.id, label: w.name }))} />
            </div>
            <div>
              <Label>{`${t.zone} · ${t.shelf}`}</Label>
              <SearchSelect ar={ar} value={toShelf} onChange={setToShelf} options={toShelfOptions} />
              {sameShelf && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{ar ? 'اختر رفًّا مختلفًا.' : 'Choose a different shelf.'}</div>}
            </div>

            <div>
              <Label>{t.selectItem}</Label>
              <SearchSelect
                ar={ar}
                value={itemId}
                onChange={setItemId}
                disabled={itemsLoading}
                placeholder={itemsLoading ? (ar ? 'جارٍ تحميل الأصناف…' : 'Loading items…') : shelfItems.length === 0 ? t.noItemsHere : '—'}
                options={shelfItems.map((e) => ({ id: e.item.id, label: `${e.item.code ? `${e.item.code} · ` : ''}${e.item.name} · ${e.qty} ${t.onHand}` }))}
              />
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
