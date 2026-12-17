import { useEffect, useState, type KeyboardEvent } from 'react'
import {
  createCity,
  createShelf,
  createSite,
  createZone,
  deleteCity,
  displayCity,
  deleteShelf,
  deleteSite,
  deleteZone,
  getCities,
  getLocations,
  normalizeCities,
  normalizeLocations,
  updateCity,
  updateShelf,
  updateSite,
  updateZone,
  type City,
  type LocationsData,
} from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconBuilding, IconGlobe, IconPencil, IconPlus, IconPortable, IconTrash } from '../../portal/icons'
import SearchSelect from '../SearchSelect'
import Spinner from '../Spinner'

interface ShelfView { id: string; name: string; tempType: boolean; typeLabel: string; count: number }
interface ZoneView { key: string; name: string; count: number; shelves: ShelfView[] }
interface SiteView { id: string; name: string; meta: string; count: number; zones: ZoneView[] }
interface PortView { id: string; tag: string; name: string; tempType: boolean; typeLabel: string; count: number; size: string; query: string }

export default function Locations() {
  const p = usePortal()
  const { state, ar, t, accent, accentDark, locs, sites, portable, apiAuth, permissions } = p
  const token = state.session?.token
  const canManage = permissions.canManageLocations
  const add = state.add
  const chevron = ar ? '‹' : '›'

  const liveLoc = apiAuth && !!token
  const [remote, setRemote] = useState<LocationsData | null>(null)
  const [loading, setLoading] = useState(liveLoc)
  const [siteCity, setSiteCity] = useState('')
  const [siteFeatures, setSiteFeatures] = useState('')
  const [busy, setBusy] = useState(false)

  // ---- cities (live): a site is created against one of these ----
  const [cities, setCities] = useState<City[]>([])
  const [cityAdding, setCityAdding] = useState(false)
  const [cityName, setCityName] = useState('')
  const [cityEditId, setCityEditId] = useState('')
  const [cityEditName, setCityEditName] = useState('')
  const [cityConfirmDel, setCityConfirmDel] = useState('')
  const [cityBusy, setCityBusy] = useState(false)

  // ---- edit / delete (live only) ----
  const [edit, setEdit] = useState<{ kind: 'site' | 'zone' | 'shelf'; id: string } | null>(null)
  const [eName, setEName] = useState('')
  const [eCity, setECity] = useState('')
  const [eFeatures, setEFeatures] = useState('')
  const [eType, setEType] = useState<'dry' | 'temp'>('dry')
  const [confirmDel, setConfirmDel] = useState<string | null>(null) // "<kind>:<id>"
  const [actBusy, setActBusy] = useState(false)

  const refetch = async () => {
    if (!token) return
    const res = await getLocations(token)
    if (res.ok) {
      const n = normalizeLocations(res.data)
      if (n) setRemote(n)
    }
  }
  const refetchCities = async () => {
    if (!token) return
    const res = await getCities(token)
    if (res.ok) {
      const n = normalizeCities(res.data)
      if (n) setCities(n)
    }
  }
  useEffect(() => {
    if (!liveLoc || !token) return
    let cancelled = false
    ;(async () => {
      const [locRes, cityRes] = await Promise.all([getLocations(token), getCities(token)])
      if (cancelled) return
      if (locRes.ok) {
        const n = normalizeLocations(locRes.data)
        if (n) setRemote(n)
      }
      if (cityRes.ok) {
        const n = normalizeCities(cityRes.data)
        if (n) setCities(n)
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [liveLoc, token])

  // ---- city create / rename / delete ----
  const addCity = async () => {
    const n = cityName.trim()
    if (!n || cityBusy || !token) return
    setCityBusy(true)
    const res = await createCity(token, { name: n })
    setCityBusy(false)
    if (res.ok) {
      setCityAdding(false)
      setCityName('')
      await refetchCities()
      p.toast(ar ? 'تمت إضافة المدينة' : 'City added')
    } else {
      p.toast(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  const saveCityEdit = async () => {
    const n = cityEditName.trim()
    if (!n || cityBusy || !token) return
    setCityBusy(true)
    const res = await updateCity(token, { city_id: Number(cityEditId), name: n })
    setCityBusy(false)
    if (res.ok) {
      setCityEditId('')
      await refetchCities()
      p.toast(t.updated)
    } else {
      p.toast(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  const removeCity = async (id: string) => {
    if (!token || cityBusy) return
    setCityBusy(true)
    const res = await deleteCity(token, Number(id))
    setCityBusy(false)
    setCityConfirmDel('')
    if (res.ok) {
      await refetchCities()
      p.toast(t.deleted)
    } else {
      // 409 (city still has sites) surfaces its message here
      p.toast(res.error || (ar ? 'تعذّر الحذف' : 'Could not delete'))
    }
  }

  const using = liveLoc && remote !== null

  const typeBadge = (temp: boolean) => ({
    label: temp ? t.locTypeTemp : t.locTypeDry,
    bg: temp ? '#E5EEF7' : '#EEF2F0',
    color: temp ? '#2C6BA8' : '#5b7280',
  })

  // ---- commit an add (API when live, demo otherwise) ----
  const commit = async () => {
    if (!liveLoc) {
      p.commitAdd()
      return
    }
    const val = state.addVal.trim()
    if (!val || !token || busy) return
    const a = state.add
    setBusy(true)
    let res
    if (a.level === 'site') {
      if (!siteCity.trim()) {
        setBusy(false)
        return
      }
      res = await createSite(token, { name: val, features: siteFeatures.trim(), city: siteCity.trim() })
    } else if (a.level === 'zone') {
      res = await createZone(token, { site_id: Number(a.siteId), name: val })
    } else {
      res = await createShelf(token, { zone_id: Number(a.zoneKey), name: val, type: state.addType })
    }
    setBusy(false)
    if (res?.ok) {
      p.cancelAdd()
      setSiteCity('')
      setSiteFeatures('')
      await refetch()
      p.toast(ar ? 'تمت الإضافة' : 'Added')
    } else {
      p.toast(res?.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  const onAddKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    else if (e.key === 'Escape') p.cancelAdd()
  }

  const startEditSite = (id: string) => {
    const w = remote?.warehouses.find((x) => x.id === id)
    setConfirmDel(null)
    setEName(w?.name ?? '')
    // w.city is display-fixed (displayCity); the dropdown's values are the raw backend names
    setECity(cities.find((c) => displayCity(c.name) === w?.city)?.name ?? w?.city ?? '')
    setEFeatures(w?.features ?? '')
    setEdit({ kind: 'site', id })
  }
  const startEditZone = (id: string, name: string) => {
    setConfirmDel(null)
    setEName(name)
    setEdit({ kind: 'zone', id })
  }
  const startEditShelf = (id: string, name: string, temp: boolean) => {
    setConfirmDel(null)
    setEName(name)
    setEType(temp ? 'temp' : 'dry')
    setEdit({ kind: 'shelf', id })
  }
  const submitEdit = async () => {
    if (!token || !edit || actBusy) return
    const name = eName.trim()
    if (!name) return
    setActBusy(true)
    const res =
      edit.kind === 'site'
        ? await updateSite(token, { site_id: Number(edit.id), name, city: eCity.trim(), features: eFeatures.trim() })
        : edit.kind === 'zone'
          ? await updateZone(token, { zone_id: Number(edit.id), name })
          : await updateShelf(token, { shelf_id: Number(edit.id), name, type: eType })
    setActBusy(false)
    if (res?.ok) {
      setEdit(null)
      await refetch()
      p.toast(t.updated)
    } else {
      p.toast(res?.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  const doDelete = async (kind: 'site' | 'zone' | 'shelf', id: string) => {
    if (!token || actBusy) return
    setActBusy(true)
    const res = kind === 'site' ? await deleteSite(token, Number(id)) : kind === 'zone' ? await deleteZone(token, Number(id)) : await deleteShelf(token, Number(id))
    setActBusy(false)
    setConfirmDel(null)
    if (res?.ok) {
      await refetch()
      p.toast(t.deleted)
    } else {
      // 409 (holds items / in use) surfaces its message here
      p.toast(res?.error || (ar ? 'تعذّر الحذف' : 'Could not delete'))
    }
  }

  // ---- build the unified view ----
  let sitesView: SiteView[]
  let portableView: PortView[]
  if (using) {
    sitesView = remote!.warehouses.map((w) => ({
      id: w.id,
      name: w.displayName || w.name,
      meta: [w.features, w.city].filter(Boolean).join(' · '),
      count: w.itemCount,
      zones: w.zones.map((z) => ({
        key: z.id,
        name: z.name,
        count: z.itemCount,
        shelves: z.shelves.map((s) => ({ id: s.id, name: s.name, tempType: s.type !== 'dry', typeLabel: s.typeLabel || (s.type !== 'dry' ? t.locTypeTemp : t.locTypeDry), count: s.itemCount })),
      })),
    }))
    portableView = remote!.portable.map((u) => ({ id: u.id, tag: u.tag || u.name, name: u.name, tempType: u.type !== 'dry', typeLabel: u.typeLabel || (u.type !== 'dry' ? t.locTypeTemp : t.locTypeDry), count: u.itemCount, size: u.size, query: u.tag || u.name }))
  } else {
    sitesView = sites.map((site) => {
      const siteLocs = Object.keys(locs).filter((k) => locs[k].siteId === site.id)
      const derivedZones = [...new Set(siteLocs.map((k) => locs[k].zone))]
      const declaredZones = state.extraZones.filter((z) => z.siteId === site.id).map((z) => z.zone)
      const zoneNames = [...new Set([...derivedZones, ...declaredZones])]
      return {
        id: site.id,
        name: ar ? site.ar : site.en,
        meta: ar ? site.metaAr : site.metaEn,
        count: state.items.filter((i) => locs[i.loc] && locs[i.loc].siteId === site.id).length,
        zones: zoneNames.map((zn) => {
          const units = siteLocs.filter((k) => locs[k].zone === zn)
          return {
            key: zn,
            name: units.length && ar ? locs[units[0]].zoneAr : zn,
            count: state.items.filter((i) => units.includes(i.loc)).length,
            shelves: units.map((u) => ({ id: u, name: ar ? locs[u].unitAr : locs[u].unit, tempType: locs[u].type === 'temp', typeLabel: locs[u].type === 'temp' ? t.locTypeTemp : t.locTypeDry, count: state.items.filter((i) => i.loc === u).length })),
          }
        }),
      }
    })
    portableView = Object.keys(portable).map((pid) => {
      const pu = portable[pid]
      return { id: pid, tag: pu.tag, name: ar ? pu.nameAr : pu.nameEn, tempType: pu.type === 'temp', typeLabel: pu.type === 'temp' ? t.locTypeTemp : t.locTypeDry, count: state.items.filter((i) => i.loc === pid).length, size: ar ? pu.sizeAr : pu.sizeEn, query: pu.tag }
    })
  }

  // ---- shared bits ----
  const addInput = (placeholder: string, h: number) => (
    <input value={state.addVal} onChange={(e) => p.setAddVal(e.target.value)} onKeyDown={onAddKey} placeholder={placeholder} autoFocus style={{ width: '100%', height: h, border: '1px solid #E2E9EE', borderRadius: 8, padding: '0 11px', fontSize: 13, color: '#112A38', background: '#fff', outline: 'none' }} />
  )
  const addActions = (
    <div style={{ display: 'flex', gap: 6 }}>
      <button onClick={commit} disabled={busy} style={{ flex: 1, border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 12.5, padding: 8, borderRadius: 8, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        {busy && <Spinner size={13} />}
        {t.add}
      </button>
      <button onClick={p.cancelAdd} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 12.5, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>
        {t.cancel}
      </button>
    </div>
  )
  const dashedBtn = (label: string, onClick: () => void, big: boolean) => (
    <button className="rp-upload" onClick={onClick} style={{ border: '1px dashed #C3D2DC', background: 'none', color: '#7e93a0', fontSize: big ? 13 : 12, fontWeight: 600, padding: big ? 15 : '6px 10px', borderRadius: big ? 11 : 7, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: big ? 7 : 6 }}>
      <IconPlus size={big ? 15 : 13} width={2.4} />
      {label}
    </button>
  )

  // edit / delete controls for a site / zone / shelf (live + manage only)
  const ghostBtn = { border: '1px solid #E2E9EE', background: '#fff', fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap' } as const
  const editInput = { height: 34, border: '1px solid #E2E9EE', borderRadius: 8, padding: '0 11px', fontSize: 13, color: '#112A38', background: '#fff', outline: 'none' } as const
  const iconBtn = { width: 28, height: 28, borderRadius: 7, border: '1px solid #E2E9EE', background: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 } as const
  const rowActions = (kind: 'site' | 'zone' | 'shelf', id: string, onEdit: () => void) => {
    if (!using || !canManage) return null
    const key = `${kind}:${id}`
    if (confirmDel === key) {
      return (
        <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
          <button onClick={() => doDelete(kind, id)} disabled={actBusy} style={{ ...ghostBtn, border: 'none', background: '#C23B3B', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {actBusy && <Spinner size={11} />}
            {t.delete}
          </button>
          <button onClick={() => setConfirmDel(null)} style={ghostBtn}>{t.cancel}</button>
        </span>
      )
    }
    return (
      <span className="rp-loc-actions" style={{ display: 'inline-flex', gap: 5, flexShrink: 0 }}>
        <button onClick={onEdit} title={t.edit} aria-label={t.edit} className="rp-icon-btn" style={iconBtn}>
          <IconPencil size={14} stroke="#5b7280" />
        </button>
        <button onClick={() => setConfirmDel(key)} title={t.delete} aria-label={t.delete} className="rp-icon-btn" style={iconBtn}>
          <IconTrash size={14} stroke="#C23B3B" />
        </button>
      </span>
    )
  }
  const editActions = (
    <div style={{ display: 'flex', gap: 6 }}>
      <button onClick={submitEdit} disabled={actBusy || !eName.trim()} style={{ border: 'none', background: actBusy || !eName.trim() ? '#cfdbe2' : accent, color: actBusy || !eName.trim() ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 12.5, padding: '7px 12px', borderRadius: 8, cursor: actBusy || !eName.trim() ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {actBusy && <Spinner size={13} />}
        {t.save}
      </button>
      <button onClick={() => setEdit(null)} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 12.5, padding: '7px 12px', borderRadius: 8, cursor: 'pointer' }}>{t.cancel}</button>
    </div>
  )

  if (loading) {
    return (
      <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navLocations}</h1>
          <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>{t.locationsSub}</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22 }}>
              <span className="rp-skel" style={{ display: 'block', height: 18, width: '40%', marginBottom: 16 }} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                {Array.from({ length: 3 }).map((_, j) => (
                  <span key={j} className="rp-skel" style={{ height: 110, borderRadius: 11 }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navLocations}</h1>
        <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>{t.locationsSub}</p>
      </div>

      {using && (
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: '18px 22px', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: cities.length || cityAdding ? 14 : 0 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 30, height: 30, borderRadius: 8, background: '#E9F6FC', color: accentDark, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <IconGlobe size={16} stroke={accentDark} />
              </span>
              {ar ? 'المدن' : 'Cities'}
            </h2>
            {canManage && !cityAdding && (
              <button onClick={() => { setCityName(''); setCityConfirmDel(''); setCityAdding(true) }} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 12.5, padding: '7px 13px', borderRadius: 8, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <IconPlus size={13} width={2.4} />
                {ar ? 'إضافة مدينة' : 'Add city'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {canManage && cityAdding && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input value={cityName} onChange={(e) => setCityName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addCity(); if (e.key === 'Escape') setCityAdding(false) }} placeholder={ar ? 'اسم المدينة' : 'City name'} autoFocus style={{ ...editInput, width: 150 }} />
                <button onClick={addCity} disabled={cityBusy || !cityName.trim()} style={{ ...ghostBtn, border: 'none', background: accent, color: '#042331', opacity: cityBusy || !cityName.trim() ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 5 }}>{cityBusy && <Spinner size={11} />}{t.add}</button>
                <button onClick={() => setCityAdding(false)} style={ghostBtn}>{t.cancel}</button>
              </span>
            )}
            {cities.map((c) => {
              const editing = cityEditId === c.id
              if (editing) {
                return (
                  <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input value={cityEditName} onChange={(e) => setCityEditName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveCityEdit(); if (e.key === 'Escape') setCityEditId('') }} autoFocus style={{ ...editInput, width: 150 }} />
                    <button onClick={saveCityEdit} disabled={cityBusy || !cityEditName.trim()} style={{ ...ghostBtn, border: 'none', background: accent, color: '#042331', opacity: cityBusy || !cityEditName.trim() ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 5 }}>{cityBusy && <Spinner size={11} />}{t.save}</button>
                    <button onClick={() => setCityEditId('')} style={ghostBtn}>{t.cancel}</button>
                  </span>
                )
              }
              if (cityConfirmDel === c.id) {
                return (
                  <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FBEDED', border: '1px solid #f0c9c9', borderRadius: 999, padding: '4px 6px 4px 12px' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a' }}>{displayCity(c.name)}</span>
                    <button onClick={() => removeCity(c.id)} disabled={cityBusy} style={{ ...ghostBtn, border: 'none', background: '#C23B3B', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}>{cityBusy && <Spinner size={11} />}{t.delete}</button>
                    <button onClick={() => setCityConfirmDel('')} style={ghostBtn}>{t.cancel}</button>
                  </span>
                )
              }
              return (
                <span key={c.id} className="rp-loc-actions" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#F4F8FA', border: '1px solid #E2E9EE', borderRadius: 999, padding: '6px 8px 6px 14px' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a' }}>{displayCity(c.name)}</span>
                  {canManage && (
                    <span style={{ display: 'inline-flex', gap: 4 }}>
                      <button onClick={() => { setCityConfirmDel(''); setCityEditId(c.id); setCityEditName(c.name) }} title={t.edit} aria-label={t.edit} className="rp-icon-btn" style={{ ...iconBtn, width: 24, height: 24 }}>
                        <IconPencil size={12} stroke="#5b7280" />
                      </button>
                      <button onClick={() => { setCityEditId(''); setCityConfirmDel(c.id) }} title={t.delete} aria-label={t.delete} className="rp-icon-btn" style={{ ...iconBtn, width: 24, height: 24 }}>
                        <IconTrash size={12} stroke="#C23B3B" />
                      </button>
                    </span>
                  )}
                </span>
              )
            })}
            {cities.length === 0 && !cityAdding && <span style={{ fontSize: 13, color: '#9aabb6' }}>{ar ? 'لا توجد مدن بعد' : 'No cities yet'}</span>}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {sitesView.map((site) => (
          <div key={site.id} style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
            {edit?.kind === 'site' && edit.id === site.id ? (
              <div style={{ padding: '16px 22px', borderBottom: '1px solid #EEF2F5', background: '#F4FBFE', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input value={eName} onChange={(e) => setEName(e.target.value)} placeholder={t.siteName} autoFocus style={{ ...editInput, flex: 2, minWidth: 160 }} />
                  <div style={{ flex: 1, minWidth: 140 }}>
                    <SearchSelect ar={ar} overlay value={eCity} onChange={setECity} placeholder={t.city} options={cities.map((c) => ({ id: c.name, label: displayCity(c.name) }))} />
                  </div>
                  <input value={eFeatures} onChange={(e) => setEFeatures(e.target.value)} placeholder={ar ? 'الميزات' : 'Features'} style={{ ...editInput, flex: 2, minWidth: 160 }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{editActions}</div>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 22px', borderBottom: '1px solid #EEF2F5' }}>
                <span style={{ width: 42, height: 42, borderRadius: 11, background: '#E9F6FC', color: accentDark, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <IconBuilding />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 16.5, fontWeight: 700 }}>{site.name}</div>
                  <div style={{ fontSize: 12.5, color: '#7e93a0' }}>{site.meta}</div>
                </div>
                {rowActions('site', site.id, () => startEditSite(site.id))}
                <div style={{ textAlign: 'end', flexShrink: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#1c3a4a' }}>{site.count}</div>
                  <div style={{ fontSize: 11.5, color: '#93a6b1' }}>{t.items}</div>
                </div>
              </div>
            )}

            <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              {site.zones.map((zn) => {
                const addingShelf = add.level === 'shelf' && add.siteId === site.id && add.zoneKey === zn.key
                return (
                  <div key={zn.key} style={{ border: '1px solid #EDF1F4', borderRadius: 11, padding: '15px 16px' }}>
                    {edit?.kind === 'zone' && edit.id === zn.key ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 11 }}>
                        <input value={eName} onChange={(e) => setEName(e.target.value)} placeholder={t.zonePlaceholder} autoFocus style={{ ...editInput, width: '100%' }} />
                        {editActions}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 11 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{zn.name}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {rowActions('zone', zn.key, () => startEditZone(zn.key, zn.name))}
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#6c8392', background: '#F1F5F7', padding: '3px 9px', borderRadius: 999 }}>{zn.count}</span>
                        </span>
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {zn.shelves.map((u) => {
                        const tb = typeBadge(u.tempType)
                        if (edit?.kind === 'shelf' && edit.id === u.id) {
                          return (
                            <div key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: 8, background: '#F4FBFE', border: '1px solid #cdeaf7', borderRadius: 8 }}>
                              <input value={eName} onChange={(e) => setEName(e.target.value)} placeholder={t.unitPlaceholder} autoFocus style={{ ...editInput, width: '100%' }} />
                              <div style={{ display: 'flex', gap: 6 }}>
                                {(['dry', 'temp'] as const).map((tp) => {
                                  const active = eType === tp
                                  return (
                                    <button key={tp} onClick={() => setEType(tp)} style={{ border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff', color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 11.5, padding: '6px 11px', borderRadius: 8, cursor: 'pointer' }}>
                                      {tp === 'dry' ? t.locTypeDry : t.locTypeTemp}
                                    </button>
                                  )
                                })}
                              </div>
                              {editActions}
                            </div>
                          )
                        }
                        return (
                          <div key={u.id} className="rp-loc-shelf" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 12.5, color: '#5b7280', padding: '6px 10px', background: '#F8FAFB', borderRadius: 7 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                              <span style={{ width: 6, height: 6, borderRadius: 2, background: u.count > 0 ? accent : '#cdd9e0', flexShrink: 0 }} />
                              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.name}</span>
                              <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 999, background: tb.bg, color: tb.color, whiteSpace: 'nowrap', flexShrink: 0 }}>{u.typeLabel}</span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                              {rowActions('shelf', u.id, () => startEditShelf(u.id, u.name, u.tempType))}
                              <span style={{ fontWeight: 600, color: '#1c3a4a' }}>{u.count}</span>
                            </span>
                          </div>
                        )
                      })}
                      {addingShelf ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: 8, background: '#F4FBFE', border: '1px solid #cdeaf7', borderRadius: 8 }}>
                          {addInput(t.unitPlaceholder, 34)}
                          <div style={{ display: 'flex', gap: 6 }}>
                            {(['dry', 'temp'] as const).map((tp) => {
                              const active = state.addType === tp
                              return (
                                <button key={tp} onClick={() => p.setAddType(tp)} style={{ border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff', color: active ? accentDark : '#5b7280', fontWeight: 600, fontSize: 11.5, padding: '6px 11px', borderRadius: 8, cursor: 'pointer' }}>
                                  {tp === 'dry' ? t.locTypeDry : t.locTypeTemp}
                                </button>
                              )
                            })}
                          </div>
                          {addActions}
                        </div>
                      ) : (
                        canManage && dashedBtn(t.addShelf, () => p.startAdd('shelf', site.id, zn.key), false)
                      )}
                    </div>
                  </div>
                )
              })}

              {add.level === 'zone' && add.siteId === site.id ? (
                <div style={{ border: '1px solid #cdeaf7', background: '#F4FBFE', borderRadius: 11, padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {addInput(t.zonePlaceholder, 36)}
                  {addActions}
                </div>
              ) : (
                canManage && dashedBtn(t.addZone, () => p.startAdd('zone', site.id, null), true)
              )}
            </div>
          </div>
        ))}

        {add.level === 'site' ? (
          <div style={{ background: '#F4FBFE', border: '1px solid #cdeaf7', borderRadius: 14, padding: '16px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input value={state.addVal} onChange={(e) => p.setAddVal(e.target.value)} onKeyDown={onAddKey} placeholder={t.siteName} autoFocus style={{ flex: 2, minWidth: 180, height: 40, border: '1px solid #E2E9EE', borderRadius: 9, padding: '0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' }} />
              {liveLoc && (
                <>
                  <div style={{ flex: 1, minWidth: 150 }}>
                    <SearchSelect ar={ar} overlay value={siteCity} onChange={setSiteCity} placeholder={cities.length === 0 ? (ar ? 'أضف مدينة أولًا' : 'Add a city first') : t.city} options={cities.map((c) => ({ id: c.name, label: displayCity(c.name) }))} />
                  </div>
                  <input value={siteFeatures} onChange={(e) => setSiteFeatures(e.target.value)} onKeyDown={onAddKey} placeholder={ar ? 'الميزات (اختياري)' : 'Features (optional)'} style={{ flex: 2, minWidth: 180, height: 40, border: '1px solid #E2E9EE', borderRadius: 9, padding: '0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' }} />
                </>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={commit} disabled={busy} style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 13.5, padding: '10px 18px', borderRadius: 9, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1, display: 'inline-flex', alignItems: 'center', gap: 7 }}>{busy && <Spinner size={14} />}{t.add}</button>
              <button onClick={p.cancelAdd} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 13.5, padding: '10px 16px', borderRadius: 9, cursor: 'pointer' }}>{t.cancel}</button>
            </div>
          </div>
        ) : (
          canManage && dashedBtn(t.addSite, () => { setSiteCity(''); setSiteFeatures(''); p.startAdd('site', null, null) }, true)
        )}
      </div>

      {portableView.length > 0 && (
        <>
          <div style={{ margin: '30px 0 16px' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 30, height: 30, borderRadius: 8, background: '#EFE8FA', color: '#6A4BA8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <IconPortable size={17} stroke="#6A4BA8" width={1.9} />
              </span>
              {t.portableTitle}
            </h2>
            <p style={{ color: '#5E7686', fontSize: 13.5, margin: '6px 0 0 40px' }}>{t.portableSub}</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
            {portableView.map((pu) => {
              const tb = typeBadge(pu.tempType)
              return (
                <div
                  key={pu.id}
                  className="rp-portable"
                  onClick={() => {
                    // filter the catalog to this unit client-side (the server can't search by unit ref)
                    p.patch({ storageFilter: 'portable', locFilter: 'all', query: '', unitFilter: pu.query })
                    p.go('catalog')
                  }}
                  style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px', borderBottom: '1px solid #EEF2F5', background: 'linear-gradient(135deg, #F5F1FC, #FBFAFE)' }}>
                    <span style={{ width: 38, height: 38, borderRadius: 10, background: '#EFE8FA', color: '#6A4BA8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconPortable stroke="#6A4BA8" width={1.8} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#6A4BA8', letterSpacing: '.3px' }}>{pu.tag}</div>
                      <div style={{ fontSize: 12.5, color: '#5b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pu.name}</div>
                    </div>
                  </div>
                  <div style={{ padding: '15px 18px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: tb.bg, color: tb.color }}>{pu.typeLabel}</span>
                      <span style={{ textAlign: 'end' }}>
                        <span style={{ fontSize: 18, fontWeight: 700, color: '#1c3a4a' }}>{pu.count}</span> <span style={{ fontSize: 11.5, color: '#93a6b1' }}>{t.items}</span>
                      </span>
                    </div>
                    {pu.size && <div style={{ fontSize: 11, color: '#aab9c2', marginBottom: 12 }}>{pu.size}</div>}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: 9, background: '#F6F4FB', borderRadius: 9, color: '#6A4BA8', fontSize: 12.5, fontWeight: 600 }}>
                      {t.viewInventory}
                      <span style={{ fontSize: 15 }}>{chevron}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
