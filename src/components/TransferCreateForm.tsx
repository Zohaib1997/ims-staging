import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  createTransfer,
  getAllCatalog,
  getCatalog,
  getCatalogItem,
  getLocations,
  inPortableUnit,
  normalizeCatalog,
  normalizeItem,
  normalizeLocations,
  type CatalogItem,
  type ItemLot,
  type LocPortable,
  type LocSite,
} from '../portal/api'
import { usePortal } from '../portal/usePortal'
import SearchSelect from './SearchSelect'
import SerialPicker from './SerialPicker'
import Spinner from './Spinner'

const inputBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
}

type StorageKind = 'warehouse' | 'portable'

// stock at the From end for one item — a shelf's entry in the shelf → items index, or a unit's item
type SourceStock = { item: CatalogItem; qty: number }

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

// is this catalog item the one in this unit? Uses the row's unit id when the backend sends it,
// else the unit's code in the location text
function inUnit(item: CatalogItem, unit: LocPortable | undefined): boolean {
  if (!unit) return false
  return item.portableId ? item.portableId === unit.id : inPortableUnit(item.location, unit.tag || unit.name)
}

const unitLabel = (u: LocPortable) => [u.tag, u.name].filter(Boolean).join(' · ')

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

// Warehouse / Portable choice for one end of the transfer
function StorageSwitch({ value, onChange }: { value: StorageKind; onChange: (v: StorageKind) => void }) {
  const { t, accent, accentDark } = usePortal()
  const seg = (active: boolean): CSSProperties => ({
    flex: 1, border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff',
    color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 13, padding: 10, borderRadius: 9, cursor: 'pointer',
  })
  return (
    <div>
      <Label>{t.storageType}</Label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => onChange('warehouse')} style={seg(value === 'warehouse')}>{t.stWarehouse}</button>
        <button type="button" onClick={() => onChange('portable')} style={seg(value === 'portable')}>{t.stPortable}</button>
      </div>
    </div>
  )
}

export default function TransferCreateForm() {
  const p = usePortal()
  const { ar, t, accent } = p
  const token = p.state.session?.token as string

  const [warehouses, setWarehouses] = useState<LocSite[]>([])
  const [units, setUnits] = useState<LocPortable[]>([])
  // shelf id → items stocked there (with per-shelf qty). The catalog has no working
  // shelf filter, so we build this from each warehouse item's stock_by_location.
  const [shelfIndex, setShelfIndex] = useState<Record<string, SourceStock[]>>({})
  const [optsLoading, setOptsLoading] = useState(true) // gates the whole modal (fast — locations only)
  const [itemsLoading, setItemsLoading] = useState(true) // gates only the warehouse item list (the shelf-index fan-out)
  const touched = useRef(false) // true once the user changes the From location
  // From end: a warehouse shelf (city → site → shelf) or a portable unit (city → unit)
  const [fromType, setFromType] = useState<StorageKind>('warehouse')
  const [fromCity, setFromCity] = useState('')
  const [fromSite, setFromSite] = useState('')
  const [fromShelf, setFromShelf] = useState('')
  const [fromPortCity, setFromPortCity] = useState('')
  const [fromUnit, setFromUnit] = useState('')
  // To end
  const [toType, setToType] = useState<StorageKind>('warehouse')
  const [toCity, setToCity] = useState('')
  const [toSite, setToSite] = useState('')
  const [toShelf, setToShelf] = useState('')
  const [toPortCity, setToPortCity] = useState('')
  const [toUnit, setToUnit] = useState('')
  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('1')
  const [lotId, setLotId] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // piece-tracked items: the picked serials, tagged with the item + source they belong to
  const [picked, setPicked] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] })

  // locations (warehouse hierarchy + portable units) + the warehouse shelf → items index. The
  // pickers only need the (fast) locations call, so the modal opens on that and the item index —
  // an item-detail fan-out with no working shelf filter — is built in the background.
  useEffect(() => {
    let cancelled = false
    // first shelf in the hierarchy, optionally excluding one / requiring stock
    const firstShelf = (whs: LocSite[], opts?: { exclude?: string; index?: Record<string, SourceStock[]> }) => {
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
      const us = locs?.portable ?? []
      // only items with stock can be a transfer source — skip zero-on-hand entirely
      const list = ((catRes.ok && normalizeCatalog(catRes.data)?.items) || []).filter((i) => i.qty > 0)

      // --- open the modal now, with the pickers defaulted from the hierarchy ---
      const df = firstShelf(whs)
      const dt = firstShelf(whs, { exclude: df?.shelfId })
      setWarehouses(whs)
      setUnits(us)
      setFromCity(df?.city ?? whs[0]?.city ?? '')
      setFromSite(df?.siteId ?? whs[0]?.id ?? '')
      setFromShelf(df?.shelfId ?? '')
      setToCity(dt?.city ?? whs[0]?.city ?? '')
      setToSite(dt?.siteId ?? whs[0]?.id ?? '')
      setToShelf(dt?.shelfId ?? '')
      const u0 = us[0]
      const u1 = us.find((u) => u.id !== u0?.id && u.city === u0?.city) ?? us.find((u) => u.id !== u0?.id) ?? u0
      setFromPortCity(u0?.city ?? '')
      setFromUnit(u0?.id ?? '')
      setToPortCity(u1?.city ?? '')
      setToUnit(u1?.id ?? '')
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
      const index: Record<string, SourceStock[]> = {}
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

  // ---- From = portable unit: that unit's items (the catalog's portable_storage_id filter) ----
  const selectedFromUnit = units.find((u) => u.id === fromUnit)
  const unitKey = fromType === 'portable' ? fromUnit : ''
  const [unitStock, setUnitStock] = useState<{ unit: string; items: CatalogItem[] } | null>(null)
  useEffect(() => {
    if (!unitKey) return
    let cancelled = false
    ;(async () => {
      const all = await getAllCatalog(token, { search: '', storage: 'portable', portable_storage_id: Number(unitKey) })
      if (cancelled) return
      setUnitStock({ unit: unitKey, items: all ?? [] })
    })()
    return () => {
      cancelled = true
    }
  }, [token, unitKey])
  const unitLoading = !!unitKey && unitStock?.unit !== unitKey
  // filter again here: a backend without the unit filter returns every portable item
  const unitItems: SourceStock[] = unitStock?.unit === unitKey ? unitStock.items.filter((i) => i.qty > 0 && inUnit(i, selectedFromUnit)).map((i) => ({ item: i, qty: i.qty })) : []

  // first shelf of a site that has stock (for the From picker), or any shelf (for To)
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
  const portCities = [...new Set(units.map((u) => u.city).filter(Boolean))]

  // ---- From warehouse: only shelves that hold stock are valid sources ----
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
  const pickFromType = (v: StorageKind) => {
    touched.current = true
    setFromType(v)
  }
  // ---- From portable: city → unit ----
  const fromUnitsInCity = units.filter((u) => (u.city || '') === fromPortCity)
  const pickFromPortCity = (city: string) => {
    setFromPortCity(city)
    setFromUnit(units.find((u) => u.city === city)?.id ?? '')
  }

  // ---- To warehouse: any shelf can receive (just not the From shelf) ----
  const excludeShelf = fromType === 'warehouse' ? fromShelf : ''
  const toSites = warehouses.filter((w) => w.city === toCity)
  const toSiteObj = warehouses.find((w) => w.id === toSite)
  const toShelfOptions = (toSiteObj?.zones ?? [])
    .flatMap((z) => z.shelves.map((h) => ({ id: h.id, label: `${z.name} · ${h.name}` })))
    .filter((o) => o.id !== excludeShelf)
  const pickToCity = (city: string) => {
    const s = warehouses.find((w) => w.city === city)
    const sid = s?.id ?? ''
    setToCity(city)
    setToSite(sid)
    setToShelf(firstShelfOf(sid, { exclude: excludeShelf }))
  }
  const pickToSite = (id: string) => {
    setToSite(id)
    setToShelf(firstShelfOf(id, { exclude: excludeShelf }))
  }
  // ---- To portable: city → unit (any unit the company holds, just not the From unit) ----
  const excludeUnit = fromType === 'portable' ? fromUnit : ''
  const toUnitsInCity = units.filter((u) => (u.city || '') === toPortCity && u.id !== excludeUnit)
  const pickToPortCity = (city: string) => {
    setToPortCity(city)
    setToUnit(units.find((u) => u.city === city && u.id !== excludeUnit)?.id ?? '')
  }

  // ---- items at the From end; the item sent is the one at the From end ----
  const sourceItems = fromType === 'warehouse' ? shelfIndex[fromShelf] ?? [] : unitItems
  const sourceLoading = fromType === 'warehouse' ? itemsLoading : unitLoading
  // the picked item, or the list's first when the pick isn't at this source
  const activeItemId = sourceItems.some((e) => e.item.id === itemId) ? itemId : sourceItems[0]?.item.id ?? ''
  const selectedEntry = sourceItems.find((e) => e.item.id === activeItemId)
  const trackPieces = !!selectedEntry?.item.trackPieces
  const portableEnd = fromType === 'portable' || toType === 'portable'
  // expiry-tracked items need the lot when a portable unit is on either end (as on check-out)
  const needLot = !!selectedEntry?.item.trackExpiry && portableEnd && !trackPieces

  // ---- lots of the item (only fetched when a lot is needed) ----
  const lotKey = needLot ? activeItemId : ''
  const [lotData, setLotData] = useState<{ item: string; lots: ItemLot[] } | null>(null)
  useEffect(() => {
    if (!lotKey) return
    let cancelled = false
    ;(async () => {
      const res = await getCatalogItem(token, lotKey)
      if (cancelled) return
      const d = res.ok ? normalizeItem(res.data) : null
      setLotData({ item: lotKey, lots: (d?.lots ?? []).filter((l) => l.qty > 0) })
    })()
    return () => {
      cancelled = true
    }
  }, [token, lotKey])
  const lotsLoading = !!lotKey && lotData?.item !== lotKey
  const allLots = lotData?.item === lotKey ? lotData.lots : []
  // from a shelf: only lots on that shelf (when the backend reports lot shelves)
  const lots = fromType === 'warehouse' && allLots.some((l) => l.shelfId) ? allLots.filter((l) => l.shelfId === fromShelf) : allLots
  const activeLotId = lots.some((l) => l.id === lotId) ? lotId : lots[0]?.id ?? ''
  const selectedLot = lots.find((l) => l.id === activeLotId)

  const sourceRef = fromType === 'warehouse' ? fromShelf : fromUnit
  const pickKey = `${activeItemId}|${fromType}|${sourceRef}`
  const pieceIds = picked.key === pickKey ? picked.ids : []

  const caps = [selectedEntry?.qty, needLot ? selectedLot?.qty : undefined].filter((n): n is number => typeof n === 'number' && n > 0)
  const maxQty = caps.length ? Math.min(...caps) : 0
  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const qtyN = num(qty)
  const over = maxQty > 0 && qtyN > maxQty
  const fromRef = fromType === 'warehouse' ? fromShelf : fromUnit
  const toRef = toType === 'warehouse' ? toShelf : toUnit
  const samePlace = fromType === toType && !!fromRef && fromRef === toRef
  const invalid =
    !activeItemId || !fromRef || !toRef || samePlace ||
    (trackPieces ? pieceIds.length < 1 : qtyN < 1 || over) ||
    (needLot && !activeLotId)

  const submit = async () => {
    if (invalid || busy) return
    setBusy(true)
    setError('')
    const res = await createTransfer(token, {
      item_id: Number(activeItemId),
      // exactly one id per end: a shelf or a portable unit
      ...(fromType === 'warehouse' ? { from_shelf_id: Number(fromShelf) } : { from_portable_storage_id: Number(fromUnit) }),
      ...(toType === 'warehouse' ? { to_shelf_id: Number(toShelf) } : { to_portable_storage_id: Number(toUnit) }),
      ...(trackPieces ? { piece_ids: pieceIds.map(Number) } : { quantity: qtyN }),
      ...(needLot ? { lot_id: Number(activeLotId) } : {}),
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

  const noUnits = units.length === 0 ? (ar ? 'لا توجد وحدات متنقلة' : 'No portable units') : '—'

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
            <StorageSwitch value={fromType} onChange={pickFromType} />
            {fromType === 'warehouse' ? (
              <>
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
              </>
            ) : (
              <>
                <div>
                  <Label hint={ar ? 'من أين يُنقل' : 'move from'}>{t.city}</Label>
                  <SearchSelect ar={ar} value={fromPortCity} onChange={pickFromPortCity} placeholder={noUnits} options={portCities.map((c) => ({ id: c, label: c }))} />
                </div>
                <div>
                  <Label>{t.portableStorageLabel}</Label>
                  <SearchSelect ar={ar} value={fromUnit} onChange={setFromUnit} placeholder={noUnits} options={fromUnitsInCity.map((u) => ({ id: u.id, label: unitLabel(u) }))} />
                </div>
              </>
            )}

            <SectionHeading>{ar ? 'الموقع الوجهة' : 'To location'}</SectionHeading>
            <StorageSwitch value={toType} onChange={setToType} />
            {toType === 'warehouse' ? (
              <>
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
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label hint={ar ? 'إلى أين' : 'move to'}>{t.city}</Label>
                  <SearchSelect ar={ar} value={toPortCity} onChange={pickToPortCity} placeholder={noUnits} options={portCities.map((c) => ({ id: c, label: c }))} />
                </div>
                <div>
                  <Label>{t.portableStorageLabel}</Label>
                  <SearchSelect ar={ar} value={toUnit} onChange={setToUnit} placeholder={noUnits} options={toUnitsInCity.map((u) => ({ id: u.id, label: unitLabel(u) }))} />
                </div>
              </>
            )}
            {samePlace && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: -8 }}>{ar ? 'اختر موقعًا مختلفًا.' : 'Choose a different location.'}</div>}

            <div>
              <Label>{t.selectItem}</Label>
              <SearchSelect
                ar={ar}
                value={activeItemId}
                onChange={setItemId}
                disabled={sourceLoading}
                placeholder={sourceLoading ? (ar ? 'جارٍ تحميل الأصناف…' : 'Loading items…') : sourceItems.length === 0 ? t.noItemsHere : '—'}
                options={sourceItems.map((e) => ({ id: e.item.id, label: `${e.item.code ? `${e.item.code} · ` : ''}${e.item.name} · ${e.qty} ${t.onHand}` }))}
              />
            </div>

            {needLot && (
              <div>
                <Label hint={ar ? 'أي دفعة تُنقل' : 'which batch to move'}>{t.colLot}</Label>
                <SearchSelect
                  ar={ar}
                  value={activeLotId}
                  onChange={setLotId}
                  disabled={lotsLoading}
                  placeholder={lotsLoading ? (ar ? 'جارٍ التحميل…' : 'Loading…') : lots.length === 0 ? (ar ? 'لا توجد دفعات' : 'No lots') : '…'}
                  options={lots.map((l) => ({ id: l.id, label: `${l.code || l.id} · ${l.qty}${l.expiry ? ` · ${l.expiry.slice(0, 10)}` : ''}` }))}
                />
              </div>
            )}

            {trackPieces ? (
              <SerialPicker
                key={pickKey}
                ar={ar}
                accent={accent}
                token={token}
                // the item is already the one at the From end; a shelf source narrows to that shelf
                params={{ item_id: Number(activeItemId), status: 'in_storage', available: true, ...(fromType === 'warehouse' ? { shelf_id: Number(fromShelf) } : {}) }}
                value={pieceIds}
                onChange={(ids) => setPicked({ key: pickKey, ids })}
                scanFor="transfer"
                title={ar ? 'القطع المراد نقلها' : 'Pieces to move'}
                hint={ar ? 'القطع الموجودة في الموقع المصدر فقط. الكمية هي عدد القطع المحددة.' : 'Only pieces at the From location. The quantity is the number picked.'}
                emptyText={ar ? 'لا توجد قطع متاحة في هذا الموقع.' : 'No pieces available at this location.'}
              />
            ) : (
              <div style={{ width: 160 }}>
                <Label hint={maxQty > 0 ? `${maxQty} ${t.onHand}` : undefined}>{t.quantity}</Label>
                <input type="number" min={1} max={maxQty || undefined} value={qty} onChange={(e) => setQty(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${over ? '#C23B3B' : '#E2E9EE'}` }} />
                {over && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{t.maxExceeded}</div>}
              </div>
            )}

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
