import { Fragment, useEffect, useState } from 'react'
import { CATAR } from '../../portal/data'
import { getAllCatalog, getCatalog, getCatalogItem, inPortableUnit, normalizeCatalog, normalizeItem, type CatalogItem, type CatalogPage } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconCatalog, IconChevronDown, IconPinSmall, IconSearch } from '../../portal/icons'
import Pagination from '../Pagination'
import { usePaged } from '../usePaged'

// minmax(0,…) keeps every fr track sized by its share (not its longest cell) so
// rows stay aligned and long values ellipsis instead of widening the column.
const GRID = 'minmax(0,1.7fr) minmax(0,0.9fr) minmax(0,1.15fr) minmax(0,0.8fr) minmax(0,0.85fr) minmax(0,0.7fr) 30px'

type LocRow = { place: string; qty: number }

// Full "City · Site · Zone · Shelf" path for a stock-by-location entry.
function locPath(l: { full: string; city: string; site: string; zone: string; shelf: string }): string {
  const full = (l.full || '').trim()
  if (full) return full.replace(/\s*\/\s*/g, ' · ')
  return [l.city, l.site, l.zone, l.shelf].filter(Boolean).join(' · ') || l.shelf || '—'
}
const PAGE_SIZE = 8
const API_PAGE_SIZE = 20

interface Row {
  key: string
  name: string
  code: string
  category: string
  location: string
  city: string
  portable: boolean
  qty: string
  uom: string
  open?: () => void
  expandId?: string // backend item id — enables the per-location expand
}

export default function Catalog() {
  const p = usePortal()
  const { state, ar, t, apiAuth, locs, sites, portable, isPortable, catLabel, locFull, cityOf, cities, tileBgOf, tileColorOf } = p
  const token = state.session?.token
  const chevron = ar ? '‹' : '›'

  // ---- live catalog from the backend (server-side search / storage / paging) ----
  const [remote, setRemote] = useState<CatalogPage | null>(null)
  const [apiPage, setApiPage] = useState(1)
  // 'loading' only on the first fetch — refetches keep showing current data
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => (apiAuth && token ? 'loading' : 'ready'))
  useEffect(() => {
    if (!apiAuth || !token) return
    let cancelled = false
    const id = setTimeout(async () => {
      const res = await getCatalog(token, {
        page: apiPage,
        page_size: API_PAGE_SIZE,
        search: state.query.trim(),
        storage: state.storageFilter === 'all' ? undefined : state.storageFilter,
      })
      if (cancelled) return
      const norm = res.ok ? normalizeCatalog(res.data) : null
      if (norm) {
        setRemote(norm)
        setPhase('ready')
      } else {
        // first-load failure → fall back to demo; transient refetch error keeps current data
        setPhase((pr) => (pr === 'loading' ? 'error' : pr))
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
  }, [apiAuth, token, state.query, state.storageFilter, apiPage])

  // ---- portable-unit scope from Locations → "View inventory" ----
  // The backend can't filter by unit, so fetch every matching portable item, keep the
  // unit's, and paginate that list here. Clearing the unit goes back to server paging.
  const unitFilter = state.unitFilter.trim()
  const unitKey = unitFilter ? `${unitFilter}|${state.query.trim()}` : ''
  const [unitAll, setUnitAll] = useState<{ key: string; items: CatalogItem[] | null } | null>(null)
  useEffect(() => {
    if (!apiAuth || !token || !unitFilter) return
    let cancelled = false
    const key = `${unitFilter}|${state.query.trim()}`
    const id = setTimeout(async () => {
      const all = await getAllCatalog(token, { search: state.query.trim(), storage: 'portable' })
      if (cancelled) return
      setUnitAll({ key, items: all ? all.filter((it) => inPortableUnit(it.location, unitFilter)) : null })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
  }, [apiAuth, token, unitFilter, state.query])
  const unitMode = apiAuth && !!unitFilter
  const unitData = unitAll && unitAll.key === unitKey ? unitAll : null
  const unitLoading = unitMode && !unitData
  const unitItems = unitData?.items ?? []
  const unitPaged = usePaged(unitItems, API_PAGE_SIZE, unitKey)

  const loading = phase === 'loading' || unitLoading
  const usingRemote = remote !== null || (unitMode && !!unitData?.items)
  const liveMode = apiAuth && (loading || usingRemote) // hide demo-only filters in live mode

  // ---- demo dataset (fallback / offline) ----
  const q = state.query.trim().toLowerCase()
  const catalog = state.items.filter((i) => {
    if (state.statusFilter !== 'all' && i.status !== state.statusFilter) return false
    if (state.storageFilter === 'warehouse' && isPortable(i.loc)) return false
    if (state.storageFilter === 'portable' && !isPortable(i.loc)) return false
    if (state.cityFilter !== 'all' && cityOf(i.loc).key !== state.cityFilter) return false
    if (state.locFilter !== 'all') {
      if (isPortable(i.loc)) return false
      const m = locs[i.loc]
      if (!m || m.siteId !== state.locFilter) return false
    }
    if (!q) return true
    const portTag = isPortable(i.loc) ? portable[i.loc].tag : ''
    return `${i.nameEn} ${i.nameAr} ${i.id} ${i.cat} ${CATAR[i.cat] || ''} ${portTag} ${cityOf(i.loc).label}`.toLowerCase().includes(q)
  })
  const paged = usePaged(catalog, PAGE_SIZE, `${state.query}|${state.cityFilter}|${state.locFilter}|${state.storageFilter}|${state.lang}`)

  const storageBadge = (isPort: boolean) => ({
    label: isPort ? t.stPortable : t.stWarehouse,
    bg: isPort ? '#EFE8FA' : '#E9F1F6',
    color: isPort ? '#6A4BA8' : '#3A6480',
  })

  // the rows on screen: the unit's current local page, or the server's current page
  const remoteItems = unitMode ? unitPaged.pageItems : remote?.items ?? []

  const rows: Row[] = usingRemote
    ? remoteItems.map((it) => ({
        key: it.id || it.code,
        name: it.name,
        code: it.code,
        category: it.category,
        location: it.location,
        city: it.city,
        portable: /portab|محمول|متنقل/i.test(it.storage),
        qty: String(it.qty),
        uom: it.uom,
        open: it.id ? () => p.openItem(it.id, true) : undefined,
        expandId: it.id || undefined,
      }))
    : paged.pageItems.map((i) => ({
        key: i.id,
        name: ar ? i.nameAr : i.nameEn,
        code: i.id,
        category: catLabel(i.cat),
        location: locFull(i.loc),
        city: cityOf(i.loc).label,
        portable: isPortable(i.loc),
        qty: String(i.qty != null ? i.qty : 1),
        uom: i.lot ? (ar ? 'وحدة' : 'units') : ar ? 'أصل' : 'asset',
        open: () => p.openItem(i.id),
      }))

  const count = unitMode ? unitItems.length : usingRemote ? remote!.total : catalog.length

  // ---- per-row stock-by-location expansion (lazy-fetched, live only) ----
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [locCache, setLocCache] = useState<Record<string, LocRow[] | 'loading' | 'error'>>({})
  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
    if (locCache[id] || !token) return
    setLocCache((prev) => ({ ...prev, [id]: 'loading' }))
    getCatalogItem(token, id).then((res) => {
      const detail = res.ok ? normalizeItem(res.data) : null
      if (!detail) {
        setLocCache((prev) => ({ ...prev, [id]: 'error' }))
        return
      }
      const list: LocRow[] = detail.stockByLocation.filter((l) => l.qty > 0).map((l) => ({ place: locPath(l), qty: l.qty }))
      setLocCache((prev) => ({ ...prev, [id]: list }))
    })
  }

  const cityOptions = [{ id: 'all', label: t.allCities }].concat(cities.map((c) => ({ id: c.key, label: c.label })))
  const locOptions = [{ id: 'all', label: ar ? 'كل المواقع' : 'All locations' }].concat(
    sites.map((site) => ({ id: site.id, label: ar ? site.ar : site.en })),
  )
  const storageOptions = [
    { id: 'all', label: t.stAll },
    { id: 'warehouse', label: t.stWarehouse },
    { id: 'portable', label: t.stPortable },
  ]

  const selectStyle = {
    height: 42, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 34px 0 13px',
    fontSize: 13.5, color: '#112A38', background: '#fff', cursor: 'pointer',
  } as const

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navCatalog}</h1>
        <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>
          {loading ? '…' : `${count} ${t.catalogCount}`}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240, position: 'relative', display: 'flex', alignItems: 'center' }}>
          <IconSearch size={16} style={{ position: 'absolute', insetInlineStart: 13, pointerEvents: 'none' }} />
          <input
            value={state.query}
            onChange={(e) => { p.patch({ query: e.target.value }); setApiPage(1) }}
            placeholder={t.search}
            className="rp-input"
            style={{
              width: '100%', height: 42, border: '1px solid #E2E9EE', borderRadius: 10,
              paddingInline: '38px 14px', fontSize: 13.5, background: '#fff', color: '#112A38', outline: 'none',
            }}
          />
        </div>
        {!liveMode && (
          <>
            <select value={state.cityFilter} onChange={(e) => p.patch({ cityFilter: e.target.value })} style={{ ...selectStyle, minWidth: 140 }}>
              {cityOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
            <select value={state.locFilter} onChange={(e) => p.patch({ locFilter: e.target.value })} style={{ ...selectStyle, minWidth: 170 }}>
              {locOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </>
        )}
        <select value={state.storageFilter} onChange={(e) => { p.patch({ storageFilter: e.target.value, unitFilter: '' }); setApiPage(1) }} style={{ ...selectStyle, minWidth: 150 }}>
          {storageOptions.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        {unitFilter && (
          <button
            onClick={() => { p.patch({ unitFilter: '' }); setApiPage(1) }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 42, padding: '0 12px 0 14px', border: '1px solid #cdbdf0', background: '#F5F1FC', color: '#6A4BA8', fontSize: 13, fontWeight: 600, borderRadius: 10, cursor: 'pointer' }}
          >
            {state.unitFilter}
            <span style={{ fontSize: 15, lineHeight: 1 }}>×</span>
          </button>
        )}
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: 880 }}>
        <div
          style={{
            display: 'grid', gridTemplateColumns: GRID, gap: 14, padding: '12px 20px', background: '#F6F9FB',
            borderBottom: '1px solid #E8EEF2', fontSize: 11, fontWeight: 700, letterSpacing: '.4px',
            textTransform: 'uppercase', color: '#8195a1',
          }}
        >
          <span>{t.colItem}</span>
          <span>{t.category}</span>
          <span>{t.location}</span>
          <span>{t.colCity}</span>
          <span>{t.colStorage}</span>
          <span>{t.colQty}</span>
          <span />
        </div>

        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: GRID, gap: 14, padding: '15px 20px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                <span className="rp-skel" style={{ width: 40, height: 40, borderRadius: 9, flexShrink: 0 }} />
                <span className="rp-skel" style={{ height: 12, width: '70%' }} />
              </div>
              <span className="rp-skel" style={{ height: 12, width: '70%' }} />
              <span className="rp-skel" style={{ height: 12, width: '80%' }} />
              <span className="rp-skel" style={{ height: 12, width: '60%' }} />
              <span className="rp-skel" style={{ height: 18, width: 70, borderRadius: 999 }} />
              <span className="rp-skel" style={{ height: 12, width: 40 }} />
              <span />
            </div>
          ))
        ) : rows.length === 0 ? (
          <div style={{ padding: 56, textAlign: 'center', color: '#9aabb6' }}>
            {p.noLocations ? (ar ? 'لم يتم تخصيص أي مواقع لك بعد. تواصل مع المسؤول.' : 'No locations are assigned to you yet. Ask your administrator.') : t.noResults}
          </div>
        ) : (
          rows.map((r) => {
            const sg = storageBadge(r.portable)
            const isOpen = !!r.expandId && expanded.has(r.expandId)
            const cached = r.expandId ? locCache[r.expandId] : undefined
            return (
              <Fragment key={r.key}>
              <div
                className={r.open ? 'rp-row' : undefined}
                onClick={r.open}
                style={{
                  display: 'grid', gridTemplateColumns: GRID, gap: 14, padding: '13px 20px',
                  borderBottom: isOpen ? 'none' : '1px solid #F2F5F7', alignItems: 'center', cursor: r.open ? 'pointer' : 'default',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 13, minWidth: 0 }}>
                  <span
                    style={{
                      width: 40, height: 40, borderRadius: 9, background: tileBgOf(r.category), color: tileColorOf(r.category),
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}
                  >
                    <IconCatalog size={20} width={1.5} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {r.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#93a6b1', fontWeight: 600, letterSpacing: '.3px', marginTop: 2 }}>{r.code}</div>
                  </div>
                </div>
                <span style={{ fontSize: 13, color: '#5b7280', alignSelf: 'center' }}>{r.category || '—'}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#5b7280', minWidth: 0 }}>
                  <IconPinSmall style={{ flexShrink: 0 }} />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.location || '—'}</span>
                </span>
                <span style={{ fontSize: 13, color: '#5b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.city || '—'}</span>
                <span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: sg.bg, color: sg.color, whiteSpace: 'nowrap' }}>
                    {sg.label}
                  </span>
                </span>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                  <span style={{ fontSize: 16, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{r.qty}</span>
                  <span style={{ fontSize: 11, color: '#aab9c2' }}>{r.uom}</span>
                </span>
                <span style={{ textAlign: 'end' }}>
                  {r.expandId ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleExpand(r.expandId!) }}
                      title={t.stockByLocation}
                      aria-label={t.stockByLocation}
                      className="rp-icon-btn"
                      style={{ width: 26, height: 26, borderRadius: 6, border: '1px solid #E2E9EE', background: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}
                    >
                      <IconChevronDown />
                    </button>
                  ) : (
                    <span style={{ color: '#c2d0da', fontSize: 17 }}>{r.open ? chevron : ''}</span>
                  )}
                </span>
              </div>
              {isOpen && (
                <div style={{ padding: '8px 20px 14px 73px', borderBottom: '1px solid #F2F5F7', background: '#FBFCFD' }}>
                  {cached === 'loading' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {[0, 1].map((i) => (
                        <span key={i} className="rp-skel" style={{ height: 38, borderRadius: 8 }} />
                      ))}
                    </div>
                  ) : !Array.isArray(cached) || cached.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: '#9aabb6', padding: '4px 0' }}>{cached === 'error' ? t.noData : `${t.stockByLocation}: ${r.location || '—'}`}</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {cached.map((l, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', background: '#fff', border: '1px solid #EDF1F4', borderRadius: 8 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <IconPinSmall style={{ flexShrink: 0 }} />
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.place}</span>
                          </span>
                          <span style={{ flexShrink: 0 }}>
                            <span style={{ fontSize: 14.5, fontWeight: 700, color: '#1c3a4a', fontVariantNumeric: 'tabular-nums' }}>{l.qty}</span>
                            <span style={{ fontSize: 11, color: '#aab9c2', marginInlineStart: 4 }}>{r.uom}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              </Fragment>
            )
          })
        )}
        </div>
        </div>
        {loading ? null : unitMode ? (
          <Pagination page={unitPaged.page} pageCount={unitPaged.pageCount} total={unitPaged.total} start={unitPaged.start} end={unitPaged.end} onPage={unitPaged.setPage} />
        ) : usingRemote ? (
          <Pagination
            page={Math.max(0, remote!.page - 1)}
            pageCount={remote!.totalPages}
            total={remote!.total}
            start={(remote!.page - 1) * remote!.pageSize}
            end={(remote!.page - 1) * remote!.pageSize + remote!.items.length}
            onPage={(pp) => setApiPage(pp + 1)}
          />
        ) : (
          <Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} start={paged.start} end={paged.end} onPage={paged.setPage} />
        )}
      </div>
    </div>
  )
}
