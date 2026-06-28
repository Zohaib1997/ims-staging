import { useEffect, useState, type CSSProperties } from 'react'
import {
  createOutbound,
  getCatalog,
  getCatalogItem,
  normalizeCatalog,
  normalizeItem,
  type CatalogItem,
  type ItemLot,
} from '../portal/api'
import { usePortal } from '../portal/usePortal'
import SearchSelect from './SearchSelect'
import Spinner from './Spinner'

const inputBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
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

  const [storageType, setStorageType] = useState<'all' | 'warehouse' | 'portable'>('all')
  const [items, setItems] = useState<CatalogItem[]>([])
  const [optsLoading, setOptsLoading] = useState(true)
  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('1')
  const [lots, setLots] = useState<ItemLot[]>([])
  const [lotId, setLotId] = useState('')
  const [locs, setLocs] = useState<{ id: string; label: string; qty: number }[]>([]) // where this item exists
  const [locId, setLocId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // item list, scoped by the storage-type tab (warehouse / portable / all)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await getCatalog(token, { page: 1, page_size: 100, search: '', storage: storageType === 'all' ? undefined : storageType })
      if (cancelled) return
      // only items with stock can be checked out — hide out-of-stock entirely
      const list = ((res.ok && normalizeCatalog(res.data)?.items) || []).filter((i) => i.qty > 0)
      setItems(list)
      setItemId(list[0]?.id ?? '')
      // NOTE: don't clear lots/locs here — the detail effect below owns them.
      // Clearing here would leave them empty whenever the first item's id is
      // unchanged across tabs (the detail effect wouldn't re-run).
      setOptsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [token, storageType])

  const selected = items.find((i) => i.id === itemId)
  const trackExpiry = !!selected?.trackExpiry

  // load the item's detail (lots + where it's stocked) whenever the item changes
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!itemId) {
        setLots([])
        setLotId('')
        setLocs([])
        setLocId('')
        return
      }
      const res = await getCatalogItem(token, itemId)
      if (cancelled) return
      const detail = res.ok ? normalizeItem(res.data) : null
      const ls = (detail?.lots || []).filter((l) => l.qty > 0)
      setLots(ls)
      setLotId(ls[0]?.id ?? '')
      const lo = (detail?.stockByLocation || [])
        .filter((l) => l.qty > 0)
        .map((l) => ({ id: l.shelfId || 'unassigned', label: `${l.shelf || (ar ? 'غير محدد' : 'Unassigned')} · ${l.qty} ${t.onHand}`, qty: l.qty }))
      setLocs(lo)
      setLocId(lo[0]?.id ?? '')
    })()
    return () => {
      cancelled = true
    }
  }, [itemId, token, ar, t.onHand])

  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const qtyN = num(qty)
  const selectedLot = lots.find((l) => l.id === lotId)
  const selectedLoc = locs.find((l) => l.id === locId)
  const showLocation = locs.length > 0
  // cap by the chosen location's stock and (for tracked items) the lot — whichever is smaller
  const locCap = selectedLoc ? selectedLoc.qty : selected?.qty
  const lotCap = trackExpiry ? selectedLot?.qty : undefined
  const caps = [locCap, lotCap].filter((n): n is number => typeof n === 'number')
  const maxQty = caps.length ? Math.min(...caps) : 0
  const over = !!selected && qtyN > maxQty
  const invalid = !itemId || qtyN < 1 || over || (trackExpiry && !lotId) || (showLocation && !locId)

  const submit = async () => {
    if (invalid || busy) return
    setBusy(true)
    setError('')
    const body = {
      item_id: Number(itemId),
      quantity: num(qty),
      // send the source shelf (like inbound) + the lot for expiry-tracked items
      ...(locId && locId !== 'unassigned' ? { shelf_id: Number(locId) } : {}),
      ...(trackExpiry ? { lot_id: Number(lotId) } : {}),
    }
    const res = await createOutbound(token, body)
    setBusy(false)
    if (res.ok) {
      p.closeRequestModal()
      p.toast(ar ? 'تم رفع طلب الإخراج' : 'Check-out request raised')
      p.go('outbound')
      p.refreshData()
    } else {
      setError(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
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

        {optsLoading ? (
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
                {(['all', 'warehouse', 'portable'] as const).map((s) => {
                  const active = storageType === s
                  return (
                    <button
                      key={s}
                      onClick={() => setStorageType(s)}
                      style={{ flex: 1, border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff', color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 13, padding: 10, borderRadius: 9, cursor: 'pointer' }}
                    >
                      {s === 'all' ? t.stAll : s === 'warehouse' ? t.stWarehouse : t.stPortable}
                    </button>
                  )
                })}
              </div>
            </div>
            <div>
              <Label>{t.selectItem}</Label>
              <SearchSelect
                ar={ar}
                value={itemId}
                onChange={setItemId}
                options={items.map((i) => ({ id: i.id, label: `${i.code ? `${i.code} · ` : ''}${i.name} · ${i.qty} ${t.onHand}` }))}
              />
            </div>

            {showLocation && (
              <div>
                <Label hint={ar ? 'من أين يُسحب' : 'pull from'}>{t.location}</Label>
                <SearchSelect ar={ar} value={locId} onChange={setLocId} options={locs} />
              </div>
            )}

            <div style={{ width: 160 }}>
              <Label hint={selected ? `${maxQty} ${t.onHand}` : undefined}>{t.quantity}</Label>
              <input type="number" min={1} max={maxQty || undefined} value={qty} onChange={(e) => setQty(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${over ? '#C23B3B' : '#E2E9EE'}` }} />
              {over && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{t.maxExceeded}</div>}
            </div>

            {trackExpiry && (
              <div>
                <Label hint={ar ? 'أي دفعة تُسحب' : 'which batch to pull'}>{t.colLot}</Label>
                <SearchSelect
                  ar={ar}
                  value={lotId}
                  onChange={setLotId}
                  placeholder="…"
                  options={lots.map((l) => ({ id: l.id, label: `${l.code || l.id} · ${l.qty} · ${fmt(l.expiry)}` }))}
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
    </div>
  )
}
