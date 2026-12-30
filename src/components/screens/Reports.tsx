import { useEffect, useState } from 'react'
import { CATCOLOR, MON, REQSTATUS, ROLES, STATUS, type RequestStatus, type RequestType } from '../../portal/data'
import { displayCity, exportReport, getCatalogFilters, getCities, getReport, normalizeCities, normalizeFilters, normalizeReport, type CatalogFilters, type ReportData } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconReports, IconBox } from '../../portal/icons'
import Spinner from '../Spinner'

type DatasetKey = 'inventory' | 'pieces' | 'msku_movements' | 'requests' | 'audit' | 'writeoffs'

const selectStyle = { height: 42, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 32px 0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', cursor: 'pointer', minWidth: 150 } as const
const dateStyle = { height: 42, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 12px', fontSize: 13.5, color: '#112A38', background: '#fff', cursor: 'pointer' } as const
const labelStyle = { display: 'block', fontSize: 11.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: '#8195a1', marginBottom: 6 } as const

// Parse the app's display dates ("15 Jun 2026, 09:14" / "15 Jun, 16:42" / "12 Jun 2026") to an ISO yyyy-mm-dd.
function toISO(s: string | undefined): string {
  if (!s) return ''
  const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*(?:,?\s+(\d{4}))?/.exec(s)
  if (!m) return ''
  const mi = MON.indexOf(m[2].slice(0, 3))
  if (mi < 0) return ''
  const year = m[3] || '2026'
  return `${year}-${String(mi + 1).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`
}

function Filter({ label, value, onChange, opts }: { label: string; value: string; onChange: (v: string) => void; opts: { id: string; label: string }[] }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={selectStyle}>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

export default function Reports() {
  const p = usePortal()
  const { state, ar, t, accent, accentDark, apiAuth, isPortable, catLabel, locFull, storageOf, cityOf, cities, typeLabel } = p
  const token = state.session?.token
  const live = apiAuth && !!token

  // live: inventory, or pieces (one row per serial of piece-tracked items); demo: inventory only
  const [dataset, setDataset] = useState<DatasetKey>('inventory')
  const [city, setCity] = useState('all')
  const [storage, setStorage] = useState('all')
  const [cat, setCat] = useState('all')
  const [status, setStatus] = useState('all')
  const [condition, setCondition] = useState('all') // Serials (MSKU) only
  const [reqType, setReqType] = useState('all')
  const [kind, setKind] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const today = new Date().toLocaleDateString('en-CA') // local yyyy-mm-dd — no future dates
  // reset all filters to their defaults (the refresh/clear control)
  const resetFilters = () => {
    setCity('all')
    setStorage('all')
    setCat('all')
    setStatus('all')
    setCondition('all')
    setReqType('all')
    setKind('all')
    setDateFrom('')
    setDateTo('')
  }
  const filtersDirty = city !== 'all' || storage !== 'all' || cat !== 'all' || status !== 'all' || condition !== 'all' || reqType !== 'all' || kind !== 'all' || !!dateFrom || !!dateTo

  // ---- live: filter options + report rows from the backend ----
  const [filters, setFilters] = useState<CatalogFilters | null>(null)
  const [remote, setRemote] = useState<ReportData | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => (live ? 'loading' : 'ready'))
  const [fetching, setFetching] = useState(false) // refetches (e.g. date filter) keep data visible + show a spinner

  useEffect(() => {
    if (!live || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getCatalogFilters(token)
      if (cancelled) return
      const f = res.ok ? normalizeFilters(res.data) : null
      if (!res.ok) console.error('[Reports] catalog/filters failed', res.status, res.error)
      // no usable cities from /catalog/filters → use the Locations city list (same city ids)
      if (!f?.cities.length) {
        if (res.ok) console.warn('[Reports] catalog/filters returned no usable cities', res.data)
        const cr = await getCities(token)
        if (cancelled) return
        const cs = (cr.ok ? normalizeCities(cr.data) : null) ?? []
        const cities = cs.filter((c) => c.id).map((c) => ({ id: c.id, label: displayCity(c.name) }))
        setFilters({ categories: [], storage: [], locations: [], ...f, cities })
        return
      }
      setFilters(f)
    })()
    return () => {
      cancelled = true
    }
  }, [live, token])

  // inventory, pieces and MSKU movements all filter by storage + category
  const inv = dataset === 'inventory' || dataset === 'pieces' || dataset === 'msku_movements'
  const pickDataset = (d: DatasetKey) => {
    if (d === dataset) return
    setDataset(d)
    setStatus('all') // the two datasets have different statuses
    setCondition('all')
  }
  useEffect(() => {
    if (!live || !token) return
    let cancelled = false
    setFetching(true)
    ;(async () => {
      const res = await getReport(token, {
        dataset,
        city_id: city !== 'all' ? Number(city) : undefined,
        storage: inv && storage !== 'all' ? storage : undefined,
        category_id: inv && cat !== 'all' ? Number(cat) : undefined,
        status: status !== 'all' ? status : undefined,
        condition: dataset === 'pieces' && condition !== 'all' ? condition : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      if (cancelled) return
      const norm = res.ok ? normalizeReport(res.data, t.colDate) : null
      if (norm) {
        setRemote(norm)
        setPhase('ready')
      } else {
        setPhase((pr) => (pr === 'loading' ? 'error' : pr))
      }
      setFetching(false)
    })()
    return () => {
      cancelled = true
    }
  }, [live, token, dataset, city, storage, cat, status, condition, inv, dateFrom, dateTo, t.colDate, state.dataNonce])

  const usingRemote = live && remote !== null
  const loading = live && phase === 'loading'

  const inRange = (disp: string | undefined) => {
    if (!dateFrom && !dateTo) return true
    const iso = toISO(disp)
    if (!iso) return false
    if (dateFrom && iso < dateFrom) return false
    if (dateTo && iso > dateTo) return false
    return true
  }

  // ---- build {headers, rows} per dataset ----
  let headers: string[] = []
  let rows: string[][] = []

  if (live) {
    // backend supplies columns + rows directly
    headers = remote?.headers ?? []
    rows = remote?.rows ?? []
  } else if (dataset === 'inventory') {
    headers = [t.colItem, 'ID', t.category, t.location, t.colCity, t.colStorage, t.colStatus, t.colQty]
    rows = state.items
      .filter((i) => (city === 'all' || cityOf(i.loc).key === city))
      .filter((i) => (storage === 'all' || (storage === 'portable') === isPortable(i.loc)))
      .filter((i) => (cat === 'all' || i.cat === cat))
      .filter((i) => (status === 'all' || i.status === status))
      .filter((i) => inRange(i.last))
      .map((i) => [
        ar ? i.nameAr : i.nameEn,
        i.id,
        catLabel(i.cat),
        locFull(i.loc),
        cityOf(i.loc).label,
        storageOf(i.loc).label,
        STATUS[i.status][ar ? 'ar' : 'en'],
        String(i.qty != null ? i.qty : 1),
      ])
  } else if (dataset === 'requests') {
    headers = [t.colRequest, t.colProductIn, t.requestType, t.colStatus, t.colReqQty, t.colActor, t.colTime]
    rows = state.requests
      .filter((r) => (status === 'all' || r.status === status))
      .filter((r) => (reqType === 'all' || r.type === reqType))
      .filter((r) => inRange(r.txnDate || r.createdAt))
      .map((r) => {
        const it = state.items.find((i) => i.id === r.itemId)
        const product = it ? (ar ? it.nameAr : it.nameEn) : r.newProduct ? (ar ? r.newProduct.nameAr : r.newProduct.nameEn) : r.itemId || '—'
        return [
          r.id,
          product,
          typeLabel(r.type),
          REQSTATUS[r.status][ar ? 'ar' : 'en'],
          String(r.qty),
          ar ? ROLES[r.role].userAr : ROLES[r.role].userEn,
          r.createdAt,
        ]
      })
  } else {
    // audit + write-offs share the audit feed
    const kindMeta: Record<string, string> = { request: t.kRequest, approval: t.kApproval, movement: t.kMovement, rejection: t.kRejection, writeoff: t.kWriteoff }
    headers = [t.colTime, t.colActor, t.colAction, t.colType]
    rows = state.audit
      .filter((a) => (dataset === 'writeoffs' ? a.kind === 'writeoff' : true))
      .filter((a) => (dataset === 'audit' ? (kind === 'all' || a.kind === kind) : true))
      .filter((a) => inRange(a.time))
      .map((a) => [a.time, a.actor, ar ? a.ar : a.en, kindMeta[a.kind] || a.kind])
  }

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    if (exporting) return
    // live: download the backend-generated CSV straight from the export endpoint
    if (live && token) {
      setExporting(true)
      const res = await exportReport(token, {
        dataset,
        city_id: city !== 'all' ? Number(city) : undefined,
        storage: inv && storage !== 'all' ? storage : undefined,
        category_id: inv && cat !== 'all' ? Number(cat) : undefined,
        status: status !== 'all' ? status : undefined,
        condition: dataset === 'pieces' && condition !== 'all' ? condition : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setExporting(false)
      if (res.ok && res.blob) {
        download(res.blob, res.filename || `report_${dataset}.csv`)
        p.toast(ar ? 'تم تصدير الملف' : 'CSV exported')
      } else {
        p.toast(res.error || (ar ? 'تعذّر التصدير' : 'Export failed'))
      }
      return
    }
    // demo: build the CSV client-side from the preview rows
    const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`
    const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')
    // prepend BOM so Excel reads Arabic UTF-8 correctly
    download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }), `royal-protocol-${dataset}-${state.lang}.csv`)
    p.toast(ar ? 'تم تصدير الملف' : 'CSV exported')
  }

  const gridCols = `repeat(${Math.max(1, headers.length)}, minmax(110px, 1fr))`
  const previewRows = rows.slice(0, 25)

  // live filter option lists (sourced from /catalog/filters + status enums)
  const liveCityOpts = [{ id: 'all', label: t.allCities }, ...(filters?.cities ?? [])]
  const liveStorageOpts = [{ id: 'all', label: t.stAll }, ...(filters?.storage ?? [])]
  const liveCatOpts = [{ id: 'all', label: t.allCategories }, ...(filters?.categories ?? [])]
  const liveInvStatusOpts = [{ id: 'all', label: t.allStatuses }, ...(Object.keys(STATUS) as (keyof typeof STATUS)[]).filter((s) => s !== 'in_transit' && s !== 'maintenance').map((s) => ({ id: s, label: STATUS[s][ar ? 'ar' : 'en'] }))]
  const livePieceStatusOpts = [
    { id: 'all', label: t.allStatuses },
    { id: 'in_storage', label: ar ? 'في المخزن' : 'In storage' },
    { id: 'checked_out', label: ar ? 'مُسلَّمة' : 'Checked out' },
    { id: 'expected', label: ar ? 'متوقع وصوله' : 'Expected' },
  ]
  // MSKU movements: the status filter is the movement type
  const liveMovementOpts = [
    { id: 'all', label: ar ? 'كل الحركات' : 'All movements' },
    { id: 'check_in', label: ar ? 'استلام' : 'Check-in' },
    { id: 'check_out', label: ar ? 'تسليم' : 'Check-out' },
    { id: 'transfer', label: ar ? 'نقل' : 'Transfer' },
    { id: 'return', label: ar ? 'إرجاع' : 'Return' },
    { id: 'registered', label: ar ? 'تسجيل' : 'Registered' },
    { id: 'condition', label: ar ? 'تغيير الحالة' : 'Condition changed' },
  ]
  const liveReqStatusOpts = [{ id: 'all', label: t.allStatuses }, ...(Object.keys(REQSTATUS) as RequestStatus[]).filter((s) => s !== 'pending' && s !== 'approved').map((s) => ({ id: s, label: REQSTATUS[s][ar ? 'ar' : 'en'] }))]
  const recordCount = usingRemote ? remote!.count : rows.length

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 46, height: 46, borderRadius: 12, background: '#E9F6FC', color: accentDark, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <IconReports size={24} stroke={accentDark} />
          </span>
          <div>
            <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.reportsTitle}</h1>
            <p style={{ color: '#5E7686', fontSize: 14, margin: '4px 0 0' }}>{t.reportsSub}</p>
          </div>
        </div>
        {(() => {
          const disabled = loading || exporting || rows.length === 0
          return (
            <button onClick={exportCsv} disabled={disabled} style={{ border: 'none', background: disabled ? '#cfdbe2' : accent, color: disabled ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: disabled ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {exporting ? <Spinner size={15} /> : <IconBox size={16} stroke={disabled ? '#8aa0ad' : '#042331'} />}
              {exporting ? `${t.exportCsv}…` : t.exportCsv}
            </button>
          )
        })()}
      </div>

      <div style={{ position: 'relative', background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: '18px 20px', marginBottom: 18 }}>
        <button
          onClick={resetFilters}
          disabled={!filtersDirty}
          title={ar ? 'إعادة تعيين المرشّحات' : 'Reset filters'}
          aria-label={ar ? 'إعادة تعيين المرشّحات' : 'Reset filters'}
          className="rp-icon-btn"
          style={{ position: 'absolute', top: 12, insetInlineEnd: 12, width: 38, height: 38, borderRadius: 9, border: '1px solid #E2E9EE', background: '#fff', cursor: filtersDirty ? 'pointer' : 'default', opacity: filtersDirty ? 1 : 0.45, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: accentDark, zIndex: 1 }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: fetching ? 'rpSpin .7s linear infinite' : undefined }}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v5h-5" />
          </svg>
        </button>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-end', paddingInlineEnd: 44 }}>
          {live ? (
            <>
              <div>
                <label style={labelStyle}>{ar ? 'التقرير' : 'Report'}</label>
                <div role="tablist" style={{ display: 'flex', gap: 4, background: '#F1F5F7', borderRadius: 10, padding: 3, height: 42, boxSizing: 'border-box' }}>
                  {([
                    ['inventory', ar ? 'المخزون' : 'Inventory'],
                    // one row per MSKU (piece serial), with its status: in storage / checked out
                    ['pieces', ar ? 'الأرقام التسلسلية (MSKU)' : 'Serials (MSKU)'],
                    // one row per movement of an MSKU: date, MSKU, item, from, to, request, by
                    ['msku_movements', ar ? 'حركات MSKU' : 'MSKU movements'],
                  ] as [DatasetKey, string][]).map(([id, label]) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={dataset === id}
                      onClick={() => pickDataset(id)}
                      style={{ border: 'none', background: dataset === id ? '#fff' : 'transparent', boxShadow: dataset === id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: dataset === id ? '#1c3a4a' : '#6c8392', fontSize: 13, fontWeight: 600, padding: '0 13px', borderRadius: 8, cursor: 'pointer' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <Filter label={t.city} value={city} onChange={setCity} opts={liveCityOpts} />
              {inv && (
                <>
                  <Filter label={t.colStorage} value={storage} onChange={setStorage} opts={liveStorageOpts} />
                  <Filter label={t.category} value={cat} onChange={setCat} opts={liveCatOpts} />
                </>
              )}
              <Filter value={status} onChange={setStatus} label={dataset === 'msku_movements' ? (ar ? 'نوع الحركة' : 'Movement') : t.colStatus}
                opts={dataset === 'msku_movements' ? liveMovementOpts : dataset === 'pieces' ? livePieceStatusOpts : inv ? liveInvStatusOpts : liveReqStatusOpts} />
              {dataset === 'pieces' && (
                <Filter
                  label={ar ? 'حالة الأصل' : 'Condition'}
                  value={condition}
                  onChange={setCondition}
                  opts={[{ id: 'all', label: ar ? 'كل الحالات' : 'Any condition' }, { id: 'good', label: ar ? 'جيد' : 'Good' }, { id: 'damaged', label: ar ? 'تالف' : 'Damaged' }]}
                />
              )}
            </>
          ) : (
            <>
              {dataset === 'inventory' && (
                <>
                  <Filter label={t.city} value={city} onChange={setCity} opts={[{ id: 'all', label: t.allCities }, ...cities.map((c) => ({ id: c.key, label: c.label }))]} />
                  <Filter label={t.colStorage} value={storage} onChange={setStorage} opts={[{ id: 'all', label: t.stAll }, { id: 'warehouse', label: t.stWarehouse }, { id: 'portable', label: t.stPortable }]} />
                  <Filter label={t.category} value={cat} onChange={setCat} opts={[{ id: 'all', label: t.allCategories }, ...Object.keys(CATCOLOR).map((c) => ({ id: c, label: catLabel(c) }))]} />
                  <Filter label={t.colStatus} value={status} onChange={setStatus} opts={[{ id: 'all', label: t.allStatuses }, ...(Object.keys(STATUS) as (keyof typeof STATUS)[]).filter((s) => s !== 'in_transit' && s !== 'maintenance').map((s) => ({ id: s, label: STATUS[s][ar ? 'ar' : 'en'] }))]} />
                </>
              )}
              {dataset === 'requests' && (
                <>
                  <Filter label={t.requestType} value={reqType} onChange={setReqType} opts={[{ id: 'all', label: t.allTypes }, ...(['store', 'retrieve', 'transfer'] as RequestType[]).map((rt) => ({ id: rt, label: typeLabel(rt) }))]} />
                  <Filter label={t.colStatus} value={status} onChange={setStatus} opts={[{ id: 'all', label: t.allStatuses }, ...(Object.keys(REQSTATUS) as RequestStatus[]).filter((s) => s !== 'pending' && s !== 'approved').map((s) => ({ id: s, label: REQSTATUS[s][ar ? 'ar' : 'en'] }))]} />
                </>
              )}
              {dataset === 'audit' && (
                <Filter
                  label={t.colType}
                  value={kind}
                  onChange={setKind}
                  opts={[{ id: 'all', label: t.allKinds }, { id: 'request', label: t.kRequest }, { id: 'approval', label: t.kApproval }, { id: 'movement', label: t.kMovement }, { id: 'rejection', label: t.kRejection }, { id: 'writeoff', label: t.kWriteoff }]}
                />
              )}
            </>
          )}

          {/* date range — server-side in live mode, client-side in demo; capped at today */}
          <div>
            <label style={labelStyle}>{t.fromDate}</label>
            <input type="date" value={dateFrom} max={dateTo && dateTo < today ? dateTo : today} onChange={(e) => setDateFrom(e.target.value)} style={dateStyle} />
          </div>
          <div>
            <label style={labelStyle}>{t.toDate}</label>
            <input type="date" value={dateTo} min={dateFrom || undefined} max={today} onChange={(e) => setDateTo(e.target.value)} style={dateStyle} />
          </div>
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 20px', borderBottom: '1px solid #EEF2F5' }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{t.reportPreview}</span>
          <span style={{ fontSize: 12.5, color: '#7e93a0', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            {fetching && !loading && <Spinner size={13} />}
            {loading ? '…' : `${recordCount} ${t.records}`}
          </span>
        </div>
        {loading ? (
          <div style={{ padding: '8px 0' }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ padding: '12px 20px', borderBottom: '1px solid #F2F5F7' }}>
                <span className="rp-skel" style={{ display: 'block', height: 12, width: `${[70, 55, 80, 45, 65, 50][i]}%` }} />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 56, textAlign: 'center', color: '#9aabb6' }}>{t.noData}</div>
        ) : (
          <div style={{ overflowX: 'auto', opacity: fetching ? 0.5 : 1, transition: 'opacity .15s' }}>
            <div style={{ minWidth: headers.length * 130 }}>
              <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: 12, padding: '11px 20px', background: '#F6F9FB', borderBottom: '1px solid #E8EEF2', fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: '#8195a1' }}>
                {headers.map((h, i) => (
                  <span key={i}>{h}</span>
                ))}
              </div>
              {previewRows.map((r, ri) => (
                <div key={ri} style={{ display: 'grid', gridTemplateColumns: gridCols, gap: 12, padding: '11px 20px', borderBottom: '1px solid #F2F5F7', alignItems: 'center', fontSize: 12.5, color: '#2c4654' }}>
                  {r.map((cell, ci) => (
                    <span key={ci} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: ci === 0 ? 600 : 400, color: ci === 0 ? '#1c3a4a' : '#5b7280' }}>{cell}</span>
                  ))}
                </div>
              ))}
              {rows.length > previewRows.length && (
                <div style={{ padding: '11px 20px', fontSize: 12, color: '#93a6b1' }}>
                  +{rows.length - previewRows.length} {t.records} — {t.exportCsv}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
