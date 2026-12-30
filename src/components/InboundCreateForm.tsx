import { useEffect, useState, type CSSProperties } from 'react'
import {
  createInbound,
  updateInbound,
  uploadInboundPhotos,
  getCatalog,
  getCategories,
  getLocations,
  isExpired,
  normalizeCatalog,
  normalizeCategories,
  normalizeLocations,
  type CatalogItem,
  type Category,
  type LocSite,
  type Piece,
  type PieceRef,
  type SavedPhoto,
} from '../portal/api'
import { usePortal } from '../portal/usePortal'
import { IconPlus } from '../portal/icons'
import SearchSelect from './SearchSelect'
import SerialPicker from './SerialPicker'
import { draftFrom, draftProblem, mskuKey, removedIds, type ConditionDraft } from './conditionDraft'
import MskuEntry from './MskuEntry'
import { MSKU_GENERATE, useMskuCheck, type MskuState } from './useMskuCheck'
import Spinner from './Spinner'

interface ShelfOpt {
  id: string
  label: string
  city?: string
}

const inputBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
}
// the small × on a photo thumbnail
const removeBtn: CSSProperties = {
  position: 'absolute', top: 3, insetInlineEnd: 3, width: 19, height: 19, borderRadius: '50%', border: 'none',
  background: 'rgba(11,42,59,0.78)', color: '#fff', fontSize: 12, lineHeight: 1, cursor: 'pointer',
}
// a locked value shown in the shape of an input (e.g. serial number while editing)
const readOnly: CSSProperties = { ...inputBase, display: 'flex', alignItems: 'center', background: '#F1F5F7', color: '#5b7280' }

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12.5, fontWeight: 600, color: '#5b7280', margin: '0 0 8px' }}>
      <span>{children}</span>
      {hint && <span style={{ fontSize: 11.5, color: '#aab9c2' }}>{hint}</span>}
    </label>
  )
}

// An existing check-in being edited (only allowed before it's fulfilled). Pre-filled from
// the list row; ids are used when the backend returns them, otherwise names are matched.
export interface InboundEdit {
  requestId: number
  reference: string
  product: string
  qty: number
  portable: boolean
  destName: string
  itemId: string
  categoryId: string
  category: string
  color: string
  serial: string
  lotNumber: string
  lotExpiry: string
  shelfId: string
  portableId: string
  locationDetails: string
  photos: SavedPhoto[] // already uploaded — shown (removable), not re-sent
  trackPieces: boolean
  pieces: PieceRef[] // returning pieces already on this check-in (first 50)
}

// most new pieces one check-in may number (backend limit)
const MAX_NEW_PIECES = 5000
// a piece already on this check-in, offered in the picker even though it's held by it
const asPiece = (r: PieceRef): Piece => ({ ...r, itemId: '', statusValue: '', statusLabel: '', storage: '', location: '', shelfId: '', portableId: '', openRequestId: '' })

export default function InboundCreateForm({ edit, onClose }: { edit?: InboundEdit; onClose?: () => void } = {}) {
  const p = usePortal()
  const { ar, t, accent, accentDark } = p
  const token = p.state.session?.token as string
  const close = onClose ?? p.closeRequestModal

  const [mode, setMode] = useState<'new' | 'existing'>(edit?.itemId ? 'existing' : 'new')
  const [storageType, setStorageType] = useState<'warehouse' | 'portable'>(edit?.portable ? 'portable' : 'warehouse')
  const [cats, setCats] = useState<Category[]>([])
  const [warehouses, setWarehouses] = useState<LocSite[]>([])
  const [portables, setPortables] = useState<ShelfOpt[]>([])
  const [items, setItems] = useState<CatalogItem[]>([])
  const [optsLoading, setOptsLoading] = useState(true)

  const [productName, setProductName] = useState(edit?.product ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [color, setColor] = useState(edit?.color ?? '')
  const [serial, setSerial] = useState(edit?.serial ?? '')
  const [qty, setQty] = useState(edit ? String(edit.qty) : '1')
  // warehouse destination: pick a city, then a site in it, then a combined zone · shelf
  const [cityName, setCityName] = useState('')
  const [siteId, setSiteId] = useState('')
  const [shelfId, setShelfId] = useState('')
  const [portCity, setPortCity] = useState('')
  const [portableId, setPortableId] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [existingId, setExistingId] = useState('')
  const [lotNumber, setLotNumber] = useState(edit?.lotNumber ?? '')
  const [lotExpiry, setLotExpiry] = useState(edit?.lotExpiry ?? '')
  const [locationDetails, setLocationDetails] = useState(edit?.locationDetails ?? '')
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]) // saved photos marked for deletion
  const savedPhotos = (edit?.photos ?? []).filter((ph) => !removedPhotos.includes(ph.ref))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // piece-tracked item: pieces coming back (keep their serial), tagged with the item they belong
  // to. `touched` — editing only sends the list (which replaces the saved one) once it's changed.
  const [returning, setReturning] = useState<{ key: string; ids: string[]; touched: boolean }>({
    key: edit?.itemId ?? '',
    ids: (edit?.pieces ?? []).map((x) => x.id).filter(Boolean),
    touched: false,
  })

  // piece-tracked: the assets' own codes (scan / type / import), or generated on fulfilment.
  // Editing starts from the codes already on the request and only sends the list once changed.
  const [msku, setMskuRaw] = useState<MskuState>(() =>
    edit?.pieces.length
      ? { mode: 'scan', codes: edit.pieces.map((x) => x.serial).filter(Boolean), rows: [], auto: edit.pieces.length < edit.qty, filename: '' }
      : MSKU_GENERATE,
  )
  const [mskuTouched, setMskuTouched] = useState(false)
  const setMsku = (next: MskuState) => {
    setMskuRaw(next)
    setMskuTouched(true)
  }
  // per-MSKU condition (client: set at check-in; damaged needs a note and a photo). Editing starts
  // from the pending conditions on the request's pieces and only sends the list (which replaces
  // the saved one) once changed.
  const [conds, setCondsRaw] = useState<Record<string, ConditionDraft>>(() =>
    Object.fromEntries((edit?.pieces ?? []).filter((x) => x.serial && x.condition === 'damaged').map((x) => [mskuKey(x.serial), draftFrom(x)])),
  )
  const [condsTouched, setCondsTouched] = useState(false)
  const setConds = (next: Record<string, ConditionDraft>) => {
    setCondsRaw(next)
    setCondsTouched(true)
  }

  // categories + destinations (warehouse hierarchy + portable units), one-time
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [catRes, locRes] = await Promise.all([getCategories(token), getLocations(token)])
      if (cancelled) return
      const cs = (catRes.ok && normalizeCategories(catRes.data)) || []
      const loc = locRes.ok ? normalizeLocations(locRes.data) : null
      const whs = loc?.warehouses ?? []
      const pt: ShelfOpt[] = (loc?.portable ?? []).map((u) => ({ id: u.id, label: [u.name, u.tag].filter(Boolean).join(' · '), city: u.city }))
      const firstSite = whs[0]
      setCats(cs)
      setWarehouses(whs)
      setPortables(pt)
      // editing: preselect the request's category (by id, else name)
      const editCat = edit && cs.find((c) => c.id === edit.categoryId || (!!edit.category && c.name.trim().toLowerCase() === edit.category.trim().toLowerCase()))
      setCategoryId(editCat?.id ?? cs[0]?.id ?? '')
      // editing: preselect the request's current destination — by id when the backend sends it,
      // else by name, but only when exactly one shelf / unit has that name (most portable units
      // share a name like "Large Portable Storage"). If it can't be told apart, leave it empty
      // for the user to pick rather than showing the wrong place.
      const want = (edit?.destName || '').trim().toLowerCase()
      const has = (...names: (string | undefined)[]) => !!want && names.some((n) => (n || '').trim().toLowerCase() === want)
      const only = <T,>(list: T[]) => (list.length === 1 ? list[0] : null)
      let site = firstSite
      let shelf = firstSite?.zones[0]?.shelves[0]?.id ?? ''
      if (edit && !edit.portable) {
        const all = whs.flatMap((w) => w.zones.flatMap((z) => z.shelves.map((s) => ({ w, z, s }))))
        const hit =
          all.find((x) => !!edit.shelfId && x.s.id === edit.shelfId) ||
          only(all.filter((x) => has(`${x.z.name} · ${x.s.name}`))) ||
          only(all.filter((x) => has(x.s.name)))
        site = hit?.w ?? firstSite
        shelf = hit?.s.id ?? ''
      }
      const units = loc?.portable ?? []
      const unit = edit?.portable
        ? units.find((u) => !!edit.portableId && u.id === edit.portableId) ||
          only(units.filter((u) => has(u.tag, `${u.name} · ${u.tag}`))) || // unit codes (W12138) are unique
          only(units.filter((u) => has(u.name)))
        : null
      setCityName(site?.city ?? '')
      setSiteId(site?.id ?? '')
      setShelfId(shelf)
      // editing a portable check-in whose unit can't be identified: start blank, don't guess
      setPortCity(unit?.city ?? (edit?.portable ? '' : pt[0]?.city ?? ''))
      setPortableId(unit?.id ?? (edit?.portable ? '' : pt[0]?.id ?? ''))
      setOptsLoading(false)
    })()
    return () => {
      cancelled = true
    }
    // the edit target is fixed for the lifetime of the modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // ---- warehouse: pick a city, then a site in it, then a combined zone · shelf ----
  const cities = [...new Set(warehouses.map((w) => w.city).filter(Boolean))]
  const sitesInCity = warehouses.filter((w) => w.city === cityName)
  const selectedSite = warehouses.find((w) => w.id === siteId)
  // flatten the site's shelves into "Zone · Shelf" options
  const shelfOptions = (selectedSite?.zones ?? []).flatMap((z) => z.shelves.map((s) => ({ id: s.id, label: `${z.name} · ${s.name}` })))
  const pickCity = (city: string) => {
    const first = warehouses.find((w) => w.city === city)
    setCityName(city)
    setSiteId(first?.id ?? '')
    setShelfId(first?.zones[0]?.shelves[0]?.id ?? '')
  }
  const pickSite = (id: string) => {
    const s = warehouses.find((w) => w.id === id)
    setSiteId(id)
    setShelfId(s?.zones[0]?.shelves[0]?.id ?? '')
  }
  const pickShelf = (id: string) => setShelfId(id)

  // ---- portable: pick a city, then a unit in it ----
  const portCities = [...new Set(portables.map((u) => u.city).filter(Boolean))] as string[]
  const unitsInCity = portables.filter((u) => (u.city || '') === portCity)
  const pickPortCity = (city: string) => {
    const first = portables.find((u) => u.city === city)
    setPortCity(city)
    setPortableId(first?.id ?? '')
  }

  // the chosen destination depends on the storage-type tab
  const destId = storageType === 'warehouse' ? shelfId : portableId

  // existing mode: the item is chosen first (independent of destination) —
  // load all in-stock items once
  useEffect(() => {
    if (mode !== 'existing') return
    let cancelled = false
    ;(async () => {
      const res = await getCatalog(token, { page: 1, page_size: 100, search: '' })
      if (cancelled) return
      // check-in ADDS stock, so keep zero-on-hand items too — you can receive stock into them
      const list = (res.ok && normalizeCatalog(res.data)?.items) || []
      setItems(list)
      // editing: keep the request's item; otherwise default to the first non-expired item
      const t0 = new Date().toLocaleDateString('en-CA')
      const editItem = edit?.itemId && list.find((i) => i.id === edit.itemId)
      setExistingId((editItem || list.find((i) => !isExpired(i, t0)) || list[0])?.id ?? '')
    })()
    return () => {
      cancelled = true
    }
    // the edit target is fixed for the lifetime of the modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, token])

  const selectedCat = cats.find((c) => c.id === categoryId)
  const selectedItem = items.find((i) => i.id === existingId)
  const trackExpiry = mode === 'new' ? !!selectedCat?.trackExpiry : !!selectedItem?.trackExpiry
  // piece tracking: a new product in a tracked category is numbered on fulfilment; an existing
  // tracked item may also name pieces that are coming back. Editing keeps the request's item.
  const pickItemId = edit ? edit.itemId : existingId
  const newTracked = mode === 'new' && !!selectedCat?.trackPieces
  const existingTracked = mode === 'existing' && !!pickItemId && (!!items.find((i) => i.id === pickItemId)?.trackPieces || !!edit?.trackPieces)
  const tracked = newTracked || existingTracked
  // scanned / imported codes replace the returning-pieces picker: a known checked-out code is a return
  const useCodes = tracked && msku.mode !== 'generate'
  const returningIds = !useCodes && returning.key === pickItemId ? returning.ids : []

  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const qtyN = num(qty)
  // check-in ADDS stock, so quantity is unbounded (the cap only applies to check-out).
  // We still surface current on-hand as an informational hint in existing mode.
  const onHandInfo = mode === 'existing' && selectedItem ? selectedItem.qty : null
  // today as local YYYY-MM-DD — a new lot can't already be expired
  const today = new Date().toLocaleDateString('en-CA')
  // editing may keep the lot's saved expiry even if it's already past
  const lotExpiryValid = !!lotExpiry && (lotExpiry >= today || lotExpiry === edit?.lotExpiry)
  // lot number is optional — only the expiry is required for tracked items
  const lotInvalid = trackExpiry && !lotExpiryValid
  // tracked: more pieces back than arriving, or too many new numbers at once
  const tooManyReturning = existingTracked && returningIds.length > qtyN
  const tooManyNew = tracked && qtyN - (existingTracked ? returningIds.length : 0) > MAX_NEW_PIECES
  // the codes are checked against the backend (duplicates, other products, returns, quantity)
  const mskuProduct = {
    ...(mode === 'new' ? { product_name: productName.trim(), ...(serial.trim() ? { serial_number: serial.trim() } : {}) } : { item_id: Number(pickItemId) }),
    ...(edit ? { request_id: edit.requestId } : {}),
  }
  const mskuCheck = useMskuCheck(
    token,
    useCodes && msku.codes.length ? { mskus: msku.codes, quantity: qtyN, ...(msku.auto ? { auto_generate: true } : {}), ...mskuProduct } : null,
  )
  // Submit waits for the backend's can_submit on exactly this list; with no codes, only "generate the rest"
  // makes sense. An untouched edit keeps its saved codes, so it isn't blocked.
  const sendCodes = useCodes && (!edit || mskuTouched)
  const mskuBlocked = sendCodes && (msku.codes.length ? !mskuCheck.check?.canSubmit : !msku.auto)
  // the conditions of the codes in the list, once each (entries line up with the codes by position;
  // a code the check rejects can't carry one)
  const condEntries = (mskuCheck.check ?? mskuCheck.last)?.entries
  const aligned = condEntries && condEntries.length === msku.codes.length ? condEntries : null
  const listed = new Map<string, { msku: string; draft: ConditionDraft; current: string }>()
  if (useCodes) {
    msku.codes.forEach((code, i) => {
      const k = mskuKey(code)
      const draft = conds[k]
      if (!draft || listed.has(k) || (aligned && !aligned[i].valid)) return
      listed.set(k, { msku: aligned?.[i].msku || code.trim(), draft, current: aligned?.[i].condition ?? '' })
    })
  }
  // an unlisted MSKU keeps its current condition (new ones start good), so the list holds the
  // damaged ones plus any recorded as damaged that come back repaired (sent as good explicitly)
  const damagedList = [...listed.values()].filter((x) => x.draft.condition === 'damaged')
  const repairedList = [...listed.values()].filter((x) => x.draft.condition === 'good' && x.current === 'damaged')
  const condBlocked = damagedList.some((x) => !!draftProblem(x.draft, ar))
  // editing replaces the saved list, so send it once changed (even empty); a new check-in only when it has any
  const sendConds = useCodes && (edit ? condsTouched : damagedList.length + repairedList.length > 0)
  // fall back to a lot number derived from the expiry date, e.g. LOT-20260630(-01 on collision risk)
  const lotNumberOrAuto = () => lotNumber.trim() || `LOT-${lotExpiry.replace(/-/g, '')}`
  const invalid =
    qtyN < 1 ||
    !destId ||
    lotInvalid ||
    tooManyReturning ||
    tooManyNew ||
    mskuBlocked ||
    condBlocked ||
    (mode === 'new' ? !productName.trim() || !categoryId : edit ? !productName.trim() : !existingId)

  const addPhotos = (files: FileList | null) => {
    Array.from(files || []).slice(0, 5).forEach((file) => {
      const reader = new FileReader()
      reader.onload = (e) => setPhotos((prev) => [...prev, e.target?.result as string].slice(0, 6))
      reader.readAsDataURL(file)
    })
  }

  const submit = async () => {
    if (invalid || busy) return
    setBusy(true)
    setError('')
    const quantity = qtyN
    // destination: warehouse shelf → shelf_id, portable unit → portable_storage_id.
    // storage_type is sent explicitly so the backend routes to the right place.
    const dest =
      storageType === 'warehouse'
        ? { storage_type: 'warehouse' as const, shelf_id: Number(destId) }
        : { storage_type: 'portable' as const, portable_storage_id: Number(destId) }
    // lot (expiry-tracked products) + the free-text location note — sent with either body
    // returning pieces: sent when picked; when editing, only once changed (it replaces the saved list)
    const sendReturning = existingTracked && (edit ? returning.touched && returning.key === pickItemId : returningIds.length > 0)
    // own codes: the cleaned list from the check (editing replaces the saved list, so send it even when empty)
    const codes = sendCodes && (msku.codes.length || edit) ? { mskus: mskuCheck.check?.mskus ?? [], ...(msku.auto ? { auto_generate: true } : {}) } : {}
    // saved condition photos to drop: those marked removed, and all of an MSKU set back to good
    const removedCondPhotos = edit
      ? [...listed.values()].flatMap((x) => (x.draft.condition === 'good' ? x.draft.saved.map((ph) => ph.ref).filter((r) => /^\d+$/.test(r)).map(Number) : removedIds(x.draft)))
      : []
    const condFields = sendConds
      ? {
          conditions: [
            ...damagedList.map((x) => ({
              msku: x.msku,
              condition: 'damaged' as const,
              note: x.draft.note.trim(),
              ...(x.draft.photos.length ? { photos: x.draft.photos } : {}),
            })),
            ...repairedList.map((x) => ({ msku: x.msku, condition: 'good' as const })),
          ],
          ...(removedCondPhotos.length ? { removed_condition_photos: removedCondPhotos } : {}),
        }
      : {}
    const extras = {
      ...(trackExpiry ? { lot_number: lotNumberOrAuto(), lot_expiry: lotExpiry } : {}),
      ...condFields,
      ...(sendReturning && !useCodes ? { piece_ids: returningIds.map(Number) } : {}),
      ...codes,
      ...(edit || locationDetails.trim() ? { location_details: locationDetails.trim() } : {}),
    }
    const body =
      mode === 'new'
        ? {
            product_name: productName.trim(),
            product_category_id: Number(categoryId),
            quantity,
            ...dest,
            ...(serial.trim() && !edit ? { serial_number: serial.trim() } : {}),
            ...(color.trim() ? { color: color.trim() } : {}),
            ...(photos.length && !edit ? { photos } : {}),
            ...extras,
          }
        : edit
          ? // editing: the item itself can't change (backend rule) — only its name, stock details and photos
            { product_name: productName.trim(), quantity, ...dest, ...extras }
          : { item_id: Number(existingId), quantity, ...dest, ...extras }
    if (edit) {
      // 1) the check-in's details
      let res = await updateInbound(token, { ...body, request_id: edit.requestId })
      // 2) photo changes as their own photos-only call — same request the camera window makes,
      //    so added / removed photos land (and the camera badge count updates on reload)
      if (res.ok && (photos.length || removedPhotos.length)) {
        res = await uploadInboundPhotos(token, edit.requestId, photos, removedPhotos)
        if (!res.ok) p.refreshData() // details did save — show them even though the photos failed
      }
      setBusy(false)
      if (res.ok) {
        close()
        p.toast(ar ? 'تم تحديث طلب الاستلام' : 'Check-in updated')
        p.refreshData()
      } else {
        setError(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
      }
      return
    }
    const res = await createInbound(token, body)
    setBusy(false)
    if (res.ok) {
      p.closeRequestModal()
      p.toast(ar ? 'تم رفع طلب الاستلام' : 'Check-in request raised')
      p.go('inbound')
      p.refreshData()
    } else {
      setError(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }

  const seg = (active: boolean): CSSProperties => ({
    flex: 1, border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff',
    color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 13, padding: 10, borderRadius: 9, cursor: 'pointer',
  })
  const switchStorage = (next: 'warehouse' | 'portable') => setStorageType(next)
  const destBlock = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <Label>{t.storageType}</Label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => switchStorage('warehouse')} style={seg(storageType === 'warehouse')}>{t.stWarehouse}</button>
          <button onClick={() => switchStorage('portable')} style={seg(storageType === 'portable')}>{t.stPortable}</button>
        </div>
      </div>
      {storageType === 'warehouse' ? (
        <>
          <div>
            <Label>{t.city}</Label>
            <SearchSelect ar={ar} value={cityName} onChange={pickCity} options={cities.map((c) => ({ id: c, label: c }))} />
          </div>
          <div>
            <Label>{t.site}</Label>
            {/* sites are scoped to the chosen city */}
            <SearchSelect ar={ar} value={siteId} onChange={pickSite} options={sitesInCity.map((w) => ({ id: w.id, label: w.name }))} />
          </div>
          <div>
            <Label>{`${t.zone} · ${t.shelf}`}</Label>
            <SearchSelect ar={ar} value={shelfId} onChange={pickShelf} options={shelfOptions} />
          </div>
        </>
      ) : (
        <>
          <div>
            <Label>{t.city}</Label>
            <SearchSelect ar={ar} value={portCity} onChange={pickPortCity} options={portCities.map((c) => ({ id: c, label: c }))} />
          </div>
          <div>
            <Label>{t.portableStorageLabel}</Label>
            {/* units are scoped to the chosen city */}
            <SearchSelect ar={ar} value={portableId} onChange={setPortableId} options={unitsInCity} />
          </div>
        </>
      )}
    </div>
  )
  const thumb = (src: string): CSSProperties => ({
    position: 'relative', width: 68, height: 68, borderRadius: 10, overflow: 'hidden', border: '1px solid #E2E9EE',
    backgroundSize: 'cover', backgroundPosition: 'center', backgroundImage: `url(${src})`, flexShrink: 0,
  })
  const photosBlock = (
    <div>
      <Label hint={t.optional}>{t.photos}</Label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* already uploaded (editing) — open full size in a new tab */}
        {savedPhotos.map((ph) => (
          <div key={`saved-${ph.ref}`} title={t.currentPhotos} style={thumb(ph.src)}>
            <a href={ph.src} target="_blank" rel="noreferrer" style={{ position: 'absolute', inset: 0 }} />
            <button onClick={() => setRemovedPhotos((prev) => [...prev, ph.ref])} title={t.remove} aria-label={t.remove} style={removeBtn}>×</button>
          </div>
        ))}
        {photos.map((src, i) => (
          <div key={i} style={thumb(src)}>
            <button onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} title={t.remove} aria-label={t.remove} style={removeBtn}>×</button>
          </div>
        ))}
        <label className="rp-upload" style={{ width: 68, height: 68, borderRadius: 10, border: '1.5px dashed #C3D2DC', background: '#F8FAFB', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: '#7e93a0' }}>
          <IconPlus size={20} width={2} />
          <span style={{ fontSize: 10, fontWeight: 600 }}>{t.addPhoto}</span>
          <input type="file" accept="image/*" multiple onChange={(e) => addPhotos(e.target.files)} style={{ display: 'none' }} />
        </label>
      </div>
    </div>
  )
  const qtyField = (
    <div>
      <Label hint={onHandInfo != null ? `${onHandInfo} ${t.onHand}` : undefined}>{t.quantity}</Label>
      <input type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${tooManyNew || tooManyReturning ? '#C23B3B' : '#E2E9EE'}` }} />
      {(newTracked || existingTracked) && !tooManyNew && !tooManyReturning && (
        <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 6 }}>
          {ar ? 'تُرقَّم كل قطعة برقم تسلسلي خاص عند تنفيذ الطلب.' : 'Each piece gets its own serial when the request is fulfilled.'}
        </div>
      )}
      {tooManyNew && (
        <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>
          {ar ? `يمكن ترقيم ${MAX_NEW_PIECES} قطعة كحد أقصى في المرة الواحدة.` : `At most ${MAX_NEW_PIECES} pieces can be numbered at once.`}
        </div>
      )}
    </div>
  )
  // existing tracked item: which of the arriving pieces are ones that left before
  const mskuBlock = tracked && (
    <MskuEntry
      ar={ar}
      accent={accent}
      token={token}
      value={msku}
      onChange={setMsku}
      quantity={qtyN}
      product={mskuProduct}
      checked={mskuCheck.last}
      checking={mskuCheck.checking}
      checkError={mskuCheck.error}
      conditions={conds}
      onConditions={setConds}
    />
  )
  const returningBlock = existingTracked && !useCodes && (
    <SerialPicker
      key={pickItemId}
      ar={ar}
      accent={accent}
      token={token}
      params={{ item_id: Number(pickItemId), status: 'checked_out', available: true }}
      include={edit ? (edit.pieces ?? []).map(asPiece) : []}
      value={returningIds}
      max={qtyN}
      onChange={(ids) => setReturning({ key: pickItemId, ids, touched: true })}
      title={ar ? 'قطع عائدة (اختياري)' : 'Returning pieces (optional)'}
      hint={
        tooManyReturning
          ? ar ? 'عدد القطع العائدة أكبر من الكمية.' : 'More pieces returning than the quantity.'
          : ar ? 'تحتفظ القطع العائدة برقمها التسلسلي؛ والباقي يُرقَّم كقطع جديدة.' : 'Returning pieces keep their serial; the rest are numbered as new.'
      }
      emptyText={ar ? 'لا توجد قطع مُسلَّمة لهذا الصنف.' : 'No checked-out pieces for this item.'}
    />
  )

  return (
    <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, width: 480, maxWidth: '92vw', padding: 28, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{edit ? `${t.edit} · ${edit.reference}` : t.newInbound}</h2>
          <button onClick={close} style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17 }}>×</button>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '0 0 20px' }}>{t.inboundSub}</p>

        {optsLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <span key={i} className="rp-skel" style={{ height: 44, borderRadius: 10 }} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* a check-in's type is fixed once raised — only choose it when creating */}
            {!edit && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setMode('new')} style={seg(mode === 'new')}>{t.modeNew}</button>
                <button onClick={() => setMode('existing')} style={seg(mode === 'existing')}>{t.modeExisting}</button>
              </div>
            )}

            {mode === 'new' ? (
              <>
                <div>
                  <Label>{t.productName}</Label>
                  <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder={t.productNamePlaceholder} className="rp-input" style={inputBase} />
                </div>
                <div>
                  <Label>{t.category}</Label>
                  <SearchSelect
                    ar={ar}
                    value={categoryId}
                    onChange={setCategoryId}
                    options={cats.map((c) => ({ id: c.id, label: `${c.name}${c.trackExpiry ? ` · ${t.tracksExpiry}` : ''}${c.trackPieces ? ` · ${ar ? 'تتبّع كل قطعة' : 'Tracks each piece'}` : ''}` }))}
                  />
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <Label hint={t.optional}>{t.colorLabel}</Label>
                    <input value={color} onChange={(e) => setColor(e.target.value)} className="rp-input" style={inputBase} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <Label hint={edit ? undefined : newTracked ? (ar ? 'رمز SKU · اختياري' : 'SKU · optional') : t.optional}>{t.serialNumber}</Label>
                    {edit ? (
                      <div style={readOnly}>{serial || '—'}</div>
                    ) : (
                      <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="RP-1051" className="rp-input" style={inputBase} />
                    )}
                  </div>
                </div>
                {qtyField}
                {mskuBlock}
                {photosBlock}
                {destBlock}
              </>
            ) : (
              <>
                {edit ? (
                  // editing: the item can't be swapped — its name can be corrected, its serial can't
                  <div style={{ display: 'flex', gap: 12 }}>
                    <div style={{ flex: 1.4 }}>
                      <Label>{t.productName}</Label>
                      <input value={productName} onChange={(e) => setProductName(e.target.value)} className="rp-input" style={inputBase} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <Label>{t.serialNumber}</Label>
                      <div style={readOnly}>{selectedItem?.code || edit.serial || '—'}</div>
                    </div>
                  </div>
                ) : (
                <div>
                  <Label>{t.selectItem}</Label>
                  {(
                    <SearchSelect
                      ar={ar}
                      value={existingId}
                      onChange={setExistingId}
                      placeholder={t.noItemsHere}
                      options={items.map((i) => {
                        const expired = isExpired(i, today)
                        const base = `${i.code ? `${i.code} · ` : ''}${i.name} · ${i.qty} ${t.onHand}`
                        return { id: i.id, label: expired ? `${base} · ${ar ? 'منتهي الصلاحية' : 'Expired'}` : base, disabled: expired }
                      })}
                    />
                  )}
                </div>
                )}
                {qtyField}
                {mskuBlock}
                {returningBlock}
                {edit && photosBlock}
                {destBlock}
              </>
            )}

            {trackExpiry && (
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <Label hint={t.optional}>{t.lotNumber}</Label>
                  <input value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder={lotExpiry ? `LOT-${lotExpiry.replace(/-/g, '')}` : 'LOT-0712'} className="rp-input" style={{ ...inputBase, border: '1px solid #E2E9EE' }} />
                </div>
                <div style={{ flex: 1 }}>
                  <Label>{t.lotExpiry}</Label>
                  <input type="date" min={edit?.lotExpiry && edit.lotExpiry < today ? edit.lotExpiry : today} value={lotExpiry} onChange={(e) => setLotExpiry(e.target.value)} className="rp-input" style={{ ...inputBase, border: `1px solid ${lotExpiryValid ? '#E2E9EE' : '#E0A6A6'}` }} />
                </div>
              </div>
            )}

            <div>
              <Label hint={t.optional}>{t.locationDetails}</Label>
              <textarea
                value={locationDetails}
                onChange={(e) => setLocationDetails(e.target.value)}
                placeholder={t.locationDetailsPlaceholder}
                rows={3}
                className="rp-input"
                style={{ ...inputBase, height: 'auto', padding: '11px 13px', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.45 }}
              />
            </div>

            {error && <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: 0 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
              <button onClick={close} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>{t.cancel}</button>
              <button onClick={submit} disabled={invalid || busy} style={{ border: 'none', background: invalid || busy ? '#cfdbe2' : accent, color: invalid || busy ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, cursor: invalid || busy ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{busy && <Spinner />}{edit ? t.saveChanges : t.submitRequest}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
