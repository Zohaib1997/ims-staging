import { useEffect, useState, type CSSProperties } from 'react'
import {
  createOutbound,
  getAllCatalog,
  getCatalogItem,
  getLocations,
  inPortableUnit,
  isExpired,
  normalizeItem,
  normalizeLocations,
  type CatalogItem,
  type ItemLot,
  type LocPortable,
} from '../portal/api'
import { usePortal } from '../portal/usePortal'
import SearchSelect from './SearchSelect'
import SerialPicker from './SerialPicker'
import Spinner from './Spinner'

// one stock-by-location row of the selected item (drives the source cascade)
type StockLoc = { shelfId: string; shelf: string; zone: string; site: string; city: string; qty: number }

const inputBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
}

// does a catalog item sit in this portable unit? (matched by the unit's code)
function inUnit(item: CatalogItem, unit: LocPortable | undefined): boolean {
  return !!unit && inPortableUnit(item.location, unit.tag || unit.name)
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12.5, fontWeight: 600, color: '#5b7280', margin: '0 0 8px' }}>
      <span>{children}</span>
      {hint && <span style={{ fontSize: 11.5, color: '#aab9c2' }}>{hint}</span>}
    </label>
  )
}

export default function OutboundCreateForm() {
  const p = usePortal()
  const { ar, t, accent, accentDark } = p
  const token = p.state.session?.token as string

  const [storageType, setStorageType] = useState<'warehouse' | 'portable'>('warehouse')
  const isWarehouse = storageType === 'warehouse'
  const [items, setItems] = useState<CatalogItem[]>([])
  const [optsLoading, setOptsLoading] = useState(true)
  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('1')
  const [lots, setLots] = useState<ItemLot[]>([])
  const [lotId, setLotId] = useState('')
  // the selected item's stock per location — drives the source city/site/shelf cascade
  const [stock, setStock] = useState<StockLoc[]>([])
  const [outCity, setOutCity] = useState('')
  const [outSite, setOutSite] = useState('')
  const [shelfId, setShelfId] = useState('') // chosen source shelf (warehouse)
  // portable source: city → unit, picked before the item
  const [units, setUnits] = useState<LocPortable[]>([])
  const [unitsLoading, setUnitsLoading] = useState(true)
  const [portCity, setPortCity] = useState('')
  const [unitId, setUnitId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmExpiry, setConfirmExpiry] = useState(false) // expired-item check-out confirmation
  // piece-tracked items: the picked serials, tagged with the item they belong to
  const [picked, setPicked] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] })

  // portable units (with their city), once — the portable flow starts from these
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await getLocations(token)
      if (cancelled) return
      const list = (res.ok ? normalizeLocations(res.data)?.portable : null) ?? []
      setUnits(list)
      const first = list.find((u) => u.city) ?? list[0]
      setPortCity(first?.city ?? '')
      setUnitId(first?.id ?? '')
      setUnitsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  // item list, scoped by the storage-type tab (warehouse / portable)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // all pages: the portable flow filters by unit client-side, so it needs the whole list
      const all = await getAllCatalog(token, { search: '', storage: storageType })
      if (cancelled) return
      // only items with stock can be checked out — hide out-of-stock entirely
      const list = (all || []).filter((i) => i.qty > 0)
      setItems(list)
      setItemId(list[0]?.id ?? '')
      setOptsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [token, storageType])

  // ---- portable source cascade: city → unit, then only that unit's items ----
  const portCities = [...new Set(units.map((u) => u.city).filter(Boolean))]
  const unitsInCity = units.filter((u) => (u.city || '') === portCity)
  const selectedUnit = units.find((u) => u.id === unitId)
  const pickPortCity = (city: string) => {
    setPortCity(city)
    setUnitId(units.find((u) => u.city === city)?.id ?? '')
  }
  const itemOptions = isWarehouse ? items : items.filter((i) => inUnit(i, selectedUnit))
  // the picked item, or the list's first when the pick isn't in it (e.g. after changing unit)
  const activeItemId = itemOptions.some((i) => i.id === itemId) ? itemId : itemOptions[0]?.id ?? ''

  const selected = itemOptions.find((i) => i.id === activeItemId)
  const trackExpiry = !!selected?.trackExpiry
  // tracked piece by piece: the exact serials replace the quantity (and the shelf — pieces of
  // one check-out may sit on different shelves, and each serial says where it is)
  const trackPieces = !!selected?.trackPieces
  const pickKey = `${activeItemId}|${isWarehouse ? '' : unitId}`
  const pieceIds = picked.key === pickKey ? picked.ids : []

  // load the item's detail (lots + where it's stocked) whenever the item changes
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!activeItemId) {
        setLots([])
        setLotId('')
        setStock([])
        setShelfId('')
        setOutCity('')
        setOutSite('')
        return
      }
      const res = await getCatalogItem(token, activeItemId)
      if (cancelled) return
      const detail = res.ok ? normalizeItem(res.data) : null
      const ls = (detail?.lots || []).filter((l) => l.qty > 0)
      setLots(ls)
      setLotId(ls[0]?.id ?? '')
      const st: StockLoc[] = (detail?.stockByLocation || [])
        .filter((l) => l.qty > 0)
        .map((l) => ({ shelfId: l.shelfId, shelf: l.shelf, zone: l.zone, site: l.site, city: l.city, qty: l.qty }))
      setStock(st)
      // default the warehouse cascade to the first shelved location
      const firstWh = st.find((s) => s.shelfId)
      setOutCity(firstWh?.city ?? '')
      setOutSite(firstWh?.site ?? '')
      setShelfId(firstWh?.shelfId ?? '')
    })()
    return () => {
      cancelled = true
    }
  }, [activeItemId, token])

  // ---- warehouse source cascade: city → site → zone · shelf (from the item's stock) ----
  const whStock = stock.filter((s) => s.shelfId)
  const outCities = [...new Set(whStock.map((s) => s.city).filter(Boolean))]
  const outSites = [...new Set(whStock.filter((s) => s.city === outCity).map((s) => s.site).filter(Boolean))]
  const shelfOptions = whStock
    .filter((s) => s.city === outCity && s.site === outSite)
    .map((s) => ({ id: s.shelfId, label: `${s.zone} · ${s.shelf}`, qty: s.qty }))
  const selectedShelf = shelfOptions.find((s) => s.id === shelfId)
  const pickOutCity = (city: string) => {
    const f = whStock.find((s) => s.city === city)
    setOutCity(city)
    setOutSite(f?.site ?? '')
    setShelfId(f?.shelfId ?? '')
  }
  const pickOutSite = (site: string) => {
    const f = whStock.find((s) => s.city === outCity && s.site === site)
    setOutSite(site)
    setShelfId(f?.shelfId ?? '')
  }

  // warehouse pulls only offer lots on the chosen shelf (when the backend reports lot shelves)
  const shelfLots = isWarehouse && lots.some((l) => l.shelfId) ? lots.filter((l) => l.shelfId === shelfId) : lots
  // the picked lot, or the shelf's first lot when the pick isn't on this shelf
  const lotIdOnShelf = shelfLots.some((l) => l.id === lotId) ? lotId : shelfLots[0]?.id ?? ''

  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const qtyN = num(qty)
  const selectedLot = shelfLots.find((l) => l.id === lotIdOnShelf)
  // cap by the chosen shelf's stock (warehouse) or the item's on-hand (portable), and the lot
  const locCap = isWarehouse ? selectedShelf?.qty ?? selected?.qty : selected?.qty
  const lotCap = trackExpiry ? selectedLot?.qty : undefined
  const caps = [locCap, lotCap].filter((n): n is number => typeof n === 'number')
  const maxQty = caps.length ? Math.min(...caps) : 0
  const over = !!selected && qtyN > maxQty
  const invalid = trackPieces
    ? !activeItemId || (!isWarehouse && !unitId) || pieceIds.length < 1
    : !activeItemId || (!isWarehouse && !unitId) || qtyN < 1 || over || (trackExpiry && !lotIdOnShelf) || (isWarehouse && whStock.length > 0 && !shelfId)

  // check-out of an expired item is allowed, but needs confirmation. For tracked
  // items the chosen lot's expiry drives it; otherwise the item's nearest expiry.
  const today = new Date().toLocaleDateString('en-CA')
  const expired = trackExpiry
    ? !!selectedLot?.expiry && selectedLot.expiry < today
    : !!selected && isExpired(selected, today)

  const doSubmit = async () => {
    if (invalid || busy) return
    setConfirmExpiry(false)
    setBusy(true)
    setError('')
    const body = trackPieces
      ? // the serials say how many and from where
        { item_id: Number(activeItemId), piece_ids: pieceIds.map(Number) }
      : {
          item_id: Number(activeItemId),
          quantity: num(qty),
          // warehouse pulls from the chosen shelf; portable is inferred from the item's unit
          ...(isWarehouse && shelfId ? { shelf_id: Number(shelfId) } : {}),
          ...(trackExpiry ? { lot_id: Number(lotIdOnShelf) } : {}),
        }
    const res = await createOutbound(token, body)
    setBusy(false)
    if (res.ok) {
      p.closeRequestModal()
      p.toast(ar ? 'تم رفع طلب التسليم' : 'Check-out request raised')
      p.go('outbound')
      p.refreshData()
    } else {
      setError(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  // gate submission on an expiry confirmation when the item/lot is expired
  const submit = () => {
    if (invalid || busy) return
    if (expired) {
      setConfirmExpiry(true)
      return
    }
    doSubmit()
  }

  const fmt = (iso: string) => {
    if (!iso) return ''
    const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
    return isNaN(d.getTime()) ? iso : d.toISOString().slice(0, 10)
  }

  return (
    <div onClick={p.closeRequestModal} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, width: 460, maxWidth: '92vw', padding: 28, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{t.newOutbound}</h2>
          <button onClick={p.closeRequestModal} style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17 }}>×</button>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '0 0 20px' }}>{t.outboundSub}</p>

        {optsLoading || unitsLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <span key={i} className="rp-skel" style={{ height: 44, borderRadius: 10 }} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <Label>{t.storageType}</Label>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['warehouse', 'portable'] as const).map((s) => {
                  const active = storageType === s
                  return (
                    <button
                      key={s}
                      onClick={() => setStorageType(s)}
                      style={{ flex: 1, border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff', color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 13, padding: 10, borderRadius: 9, cursor: 'pointer' }}
                    >
                      {s === 'warehouse' ? t.stWarehouse : t.stPortable}
                    </button>
                  )
                })}
              </div>
            </div>
            {/* portable: where it's pulled from comes first — city, then the unit in it */}
            {!isWarehouse && (
              <>
                <div>
                  <Label hint={ar ? 'من أين يُسحب' : 'pull from'}>{t.city}</Label>
                  <SearchSelect ar={ar} value={portCity} onChange={pickPortCity} placeholder={units.length === 0 ? '—' : undefined} options={portCities.map((c) => ({ id: c, label: c }))} />
                </div>
                <div>
                  <Label>{t.portableStorageLabel}</Label>
                  <SearchSelect
                    ar={ar}
                    value={unitId}
                    onChange={setUnitId}
                    placeholder="—"
                    options={unitsInCity.map((u) => ({ id: u.id, label: [u.tag, u.name].filter(Boolean).join(' · ') }))}
                  />
                </div>
              </>
            )}

            <div>
              <Label>{t.selectItem}</Label>
              <SearchSelect
                ar={ar}
                value={activeItemId}
                onChange={setItemId}
                placeholder={itemOptions.length === 0 ? t.noItemsHere : '—'}
                options={itemOptions.map((i) => ({ id: i.id, label: `${i.code ? `${i.code} · ` : ''}${i.name} · ${i.qty} ${t.onHand}` }))}
              />
            </div>

            {isWarehouse &&
              !trackPieces &&
              whStock.length > 0 && (
                <>
                  <div>
                    <Label hint={ar ? 'من أين يُسحب' : 'pull from'}>{t.city}</Label>
                    <SearchSelect ar={ar} value={outCity} onChange={pickOutCity} options={outCities.map((c) => ({ id: c, label: c }))} />
                  </div>
                  <div>
                    <Label>{t.site}</Label>
                    <SearchSelect ar={ar} value={outSite} onChange={pickOutSite} options={outSites.map((s) => ({ id: s, label: s }))} />
                  </div>
                  <div>
                    <Label>{`${t.zone} · ${t.shelf}`}</Label>
                    <SearchSelect ar={ar} value={shelfId} onChange={setShelfId} options={shelfOptions.map((s) => ({ id: s.id, label: `${s.label} · ${s.qty} ${t.onHand}` }))} />
                  </div>
                </>
              )}

            {trackPieces ? (
              <SerialPicker
                key={pickKey}
                ar={ar}
                accent={accent}
                token={token}
                params={{ item_id: Number(activeItemId), status: 'in_storage', available: true }}
                filter={isWarehouse ? undefined : (x) => !x.portableId || x.portableId === unitId}
                value={pieceIds}
                onChange={(ids) => setPicked({ key: pickKey, ids })}
                scanFor="outbound"
                title={ar ? 'القطع المراد تسليمها' : 'Pieces to check out'}
                hint={ar ? 'الكمية هي عدد القطع المحددة.' : 'The quantity is the number of pieces picked.'}
                emptyText={ar ? 'لا توجد قطع متاحة — قد تكون كلها على طلبات مفتوحة.' : 'No pieces available — they may all be on open requests.'}
              />
            ) : (
              <div style={{ width: 160 }}>
                <Label hint={selected ? `${maxQty} ${t.onHand}` : undefined}>{t.quantity}</Label>
                <input type="number" min={1} max={maxQty || undefined} value={qty} onChange={(e) => setQty(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${over ? '#C23B3B' : '#E2E9EE'}` }} />
                {over && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{t.maxExceeded}</div>}
              </div>
            )}

            {trackExpiry && !trackPieces && (
              <div>
                <Label hint={ar ? 'أي دفعة تُسحب' : 'which batch to pull'}>{t.colLot}</Label>
                <SearchSelect
                  ar={ar}
                  value={lotIdOnShelf}
                  onChange={setLotId}
                  placeholder="…"
                  options={shelfLots.map((l) => ({ id: l.id, label: `${l.code || l.id} · ${l.qty} · ${fmt(l.expiry)}` }))}
                />
              </div>
            )}

            {error && <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: 0 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
              <button onClick={p.closeRequestModal} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>{t.cancel}</button>
              <button onClick={submit} disabled={invalid || busy} style={{ border: 'none', background: invalid || busy ? '#cfdbe2' : accent, color: invalid || busy ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, cursor: invalid || busy ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{busy && <Spinner />}{t.submitRequest}</button>
            </div>
          </div>
        )}
      </div>

      {confirmExpiry && (
        <div onClick={(e) => { e.stopPropagation(); setConfirmExpiry(false) }} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, width: 380, maxWidth: '90vw', padding: 24, animation: 'rpFadeUp .18s ease' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span style={{ width: 40, height: 40, borderRadius: 10, background: '#FBEDED', color: '#C23B3B', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 20, fontWeight: 800 }}>!</span>
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{ar ? 'صنف منتهي الصلاحية' : 'Expired item'}</h3>
            </div>
            <p style={{ fontSize: 13.5, color: '#5b7280', lineHeight: 1.55, margin: '0 0 20px' }}>
              {ar
                ? 'هذا الصنف منتهي الصلاحية. هل تريد المتابعة بتسليمه؟'
                : 'This item is expired. Do you still want to check it out?'}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setConfirmExpiry(false)} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 13.5, padding: '10px 18px', borderRadius: 10, cursor: 'pointer' }}>{t.cancel}</button>
              <button onClick={doSubmit} disabled={busy} style={{ border: 'none', background: '#C23B3B', color: '#fff', fontWeight: 700, fontSize: 13.5, padding: '10px 18px', borderRadius: 10, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{busy && <Spinner />}{ar ? 'تسليم على أي حال' : 'Check out anyway'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
