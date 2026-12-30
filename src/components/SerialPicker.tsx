import { useEffect, useState } from 'react'
import { getAllPieces, normalizeMskuCheck, validateMskus, type MskuOperation, type Piece, type PiecesParams } from '../portal/api'

const SHOW_MAX = 300 // rows rendered at once; search narrows the rest

// Pick the exact numbered pieces (serials) of a piece-tracked item, for a check-out, transfer,
// returning check-in or the fulfilment of an old request. Loads every piece matching `params`
// (always pass `available: true` so pieces held by another open request are left out).
// The selection is a list of piece ids, owned by the parent; the quantity is its length.
export default function SerialPicker({
  ar,
  accent,
  token,
  params,
  value,
  onChange,
  include = [],
  filter,
  exact,
  max,
  title,
  hint,
  emptyText,
  scanFor,
}: {
  ar: boolean
  accent: string
  token: string
  params: Omit<PiecesParams, 'page' | 'page_size'>
  value: string[]
  onChange: (ids: string[]) => void
  include?: Piece[] // pieces to offer even though `available` leaves them out (e.g. already on this request)
  filter?: (piece: Piece) => boolean // a further client-side narrowing (e.g. only the chosen portable unit)
  exact?: number // exactly this many must be picked
  max?: number // at most this many may be picked
  title?: string
  hint?: string
  emptyText?: string
  scanFor?: MskuOperation // show a scan field: scanned codes are ticked; others get the backend's reason
}) {
  const key = JSON.stringify(params)
  const [fetched, setFetched] = useState<{ key: string; pieces: Piece[]; error: string } | null>(null)
  const [q, setQ] = useState('')
  const [firstN, setFirstN] = useState('')
  const [scan, setScan] = useState('')
  const [scanMsg, setScanMsg] = useState<{ text: string; ok: boolean } | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await getAllPieces(token, JSON.parse(key))
      if (cancelled) return
      if (res.error) console.error('[SerialPicker] inventory/pieces failed', res.error)
      setFetched({ key, pieces: res.pieces, error: res.error })
    })()
    return () => {
      cancelled = true
    }
  }, [token, key])

  const current = fetched && fetched.key === key ? fetched : null
  const loading = !current
  const seen = new Set<string>()
  const all = [...include, ...(current?.pieces ?? [])].filter((x) => x.id && !seen.has(x.id) && !!seen.add(x.id) && (!filter || filter(x)))
  const needle = q.trim().toLowerCase()
  const shown = needle ? all.filter((x) => `${x.serial} ${x.location}`.toLowerCase().includes(needle)) : all
  const manyPlaces = new Set(all.map((x) => x.location)).size > 1
  const sel = new Set(value)
  const toggle = (id: string) => onChange(sel.has(id) ? value.filter((v) => v !== id) : [...value, id])
  const allShownPicked = shown.length > 0 && shown.every((x) => sel.has(x.id))
  // a scanner types the code and presses Enter; several pasted codes work too
  const onScan = async () => {
    const codes = scan.split(/[\r\n,\t;]+/).map((c) => c.trim()).filter(Boolean)
    setScan('')
    if (!codes.length) return
    const norm = (c: string) => c.toUpperCase()
    const byCode = new Map(all.map((x) => [norm(x.serial), x]))
    const add: string[] = []
    const already: string[] = []
    const missing: string[] = []
    for (const c of codes) {
      const hit = byCode.get(norm(c))
      if (!hit) missing.push(c)
      else if (sel.has(hit.id) || add.includes(hit.id)) already.push(c)
      else add.push(hit.id)
    }
    if (add.length) onChange([...value, ...add])
    if (!missing.length) {
      setScanMsg({ ok: !already.length, text: already.length ? (ar ? `محدد مسبقًا: ${already.join('، ')}` : `Already picked: ${already.join(', ')}`) : ar ? `تمت إضافة ${add.length}` : `Added ${add.length}` })
      return
    }
    // not in the available list: ask the backend why (checked out, on another request, wrong shelf…)
    const res = await validateMskus(token, {
      mskus: missing,
      operation: scanFor,
      ...(params.item_id ? { item_id: params.item_id } : {}),
      ...(params.shelf_id ? (scanFor === 'transfer' ? { from_shelf_id: params.shelf_id } : { shelf_id: params.shelf_id }) : {}),
    })
    const chk = res.ok ? normalizeMskuCheck(res.data) : null
    const why = chk?.entries.filter((x) => !x.valid || !byCode.has(norm(x.msku))).map((x) => `${x.msku}: ${x.message}`) ?? []
    setScanMsg({ ok: false, text: why.length ? why.join(' · ') : (ar ? `غير متاح: ${missing.join('، ')}` : `Not available: ${missing.join(', ')}`) })
  }

  const need = exact ?? null
  // "Pick first N": N from the box, else the exact count asked for
  const pickFirst = () => {
    const n = Math.max(0, parseInt(firstN, 10) || 0) || need || 0
    if (n) onChange(shown.slice(0, n).map((x) => x.id))
  }

  const count = value.length
  // damaged pieces can still go out (client's rule) — just make sure it's noticed
  const damagedPicked = all.filter((x) => x.condition === 'damaged' && sel.has(x.id)).length
  const wrong = need != null ? count !== need : max != null && count > max
  const countText =
    need != null
      ? ar ? `${count} من ${need} محدد` : `${count} of ${need} picked`
      : ar ? `${count} محدد` : `${count} picked`

  return (
    <div style={{ border: '1px solid #E2E9EE', borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, padding: '10px 12px', background: '#F6F9FB', borderBottom: '1px solid #E8EEF2' }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: '#3c5666' }}>
          {title ?? (ar ? 'الأرقام التسلسلية' : 'Serials')}{' '}
          <span style={{ fontWeight: 600, color: wrong && count > 0 ? '#C23B3B' : '#93a6b1' }}>· {countText}</span>
        </span>
        {shown.length > 0 && (
          <span style={{ display: 'inline-flex', gap: 12 }}>
            {count > 0 && (
              <button type="button" onClick={() => onChange([])} style={linkBtn}>
                {ar ? 'مسح' : 'Clear'}
              </button>
            )}
            {need == null && (
              <button
                type="button"
                onClick={() => onChange(allShownPicked ? value.filter((v) => !shown.some((x) => x.id === v)) : [...new Set([...value, ...shown.map((x) => x.id)])])}
                style={linkBtn}
              >
                {allShownPicked ? (ar ? 'إلغاء تحديد المعروض' : 'Unpick shown') : needle ? (ar ? 'تحديد المعروض' : 'Pick shown') : ar ? 'تحديد الكل' : 'Pick all'}
              </button>
            )}
          </span>
        )}
      </div>
      {hint && <div style={{ fontSize: 11.5, color: '#93a6b1', padding: '7px 12px 0' }}>{hint}</div>}
      {damagedPicked > 0 && (
        <div style={{ fontSize: 11.5, color: '#C23B3B', padding: '7px 12px 0' }}>
          {ar ? `${damagedPicked} من القطع المحددة تالفة` : `${damagedPicked} of the picked ${damagedPicked === 1 ? 'piece is' : 'pieces are'} damaged`}
        </div>
      )}
      {scanFor && !loading && (
        <div style={{ padding: '8px 12px 0' }}>
          <input
            value={scan}
            onChange={(e) => setScan(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onScan() } }}
            placeholder={ar ? 'امسح الباركود أو اكتبه ثم Enter' : 'Scan a barcode, or type it and press Enter'}
            style={{ width: '100%', height: 36, border: `1px solid ${accent}`, borderRadius: 7, padding: '0 10px', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
          />
          {scanMsg && <div style={{ fontSize: 11.5, marginTop: 5, color: scanMsg.ok ? '#0F7A52' : '#C23B3B' }}>{scanMsg.text}</div>}
        </div>
      )}

      {!loading && all.length > 0 && (
        <div style={{ display: 'flex', gap: 8, padding: '8px 12px 0', flexWrap: 'wrap' }}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={ar ? 'ابحث برقم تسلسلي…' : 'Search serial…'}
            style={{ flex: 1, minWidth: 140, height: 32, border: '1px solid #E2E9EE', borderRadius: 7, padding: '0 10px', fontSize: 12.5, outline: 'none' }}
          />
          {all.length > 1 && (
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <input
                type="number"
                min={1}
                max={shown.length}
                value={firstN}
                onChange={(e) => setFirstN(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && pickFirst()}
                placeholder={need != null ? String(need) : 'N'}
                aria-label={ar ? 'عدد القطع' : 'How many'}
                style={{ width: 64, height: 32, border: '1px solid #E2E9EE', borderRadius: 7, padding: '0 8px', fontSize: 12.5, outline: 'none' }}
              />
              <button
                type="button"
                onClick={pickFirst}
                style={{ height: 32, border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontSize: 12, fontWeight: 600, padding: '0 10px', borderRadius: 7, cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                {ar ? 'اختر الأوائل' : 'Pick first'}
              </button>
            </span>
          )}
        </div>
      )}

      <div style={{ maxHeight: 220, overflowY: 'auto', padding: '6px 4px 8px' }}>
        {loading ? (
          [0, 1, 2].map((i) => <span key={i} className="rp-skel" style={{ display: 'block', height: 14, margin: '8px 8px', width: `${70 - i * 12}%` }} />)
        ) : current?.error && all.length === 0 ? (
          <div style={{ fontSize: 12, color: '#C23B3B', padding: '8px 8px' }}>
            {ar ? 'تعذّر تحميل الأرقام التسلسلية' : "Couldn't load serials"} · {current.error}
          </div>
        ) : shown.length === 0 ? (
          <div style={{ fontSize: 12, color: '#9aabb6', padding: '8px 8px' }}>
            {all.length === 0 ? emptyText ?? (ar ? 'لا توجد قطع متاحة' : 'No pieces available') : ar ? 'لا نتائج' : 'No matches'}
          </div>
        ) : (
          <>
            {shown.slice(0, SHOW_MAX).map((x) => (
              <label key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#1c3a4a' }}>
                <input type="checkbox" checked={sel.has(x.id)} onChange={() => toggle(x.id)} style={{ accentColor: accent, width: 15, height: 15, flexShrink: 0 }} />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{x.serial}</span>
                  {manyPlaces && x.location && <span style={{ color: '#93a6b1', fontSize: 11.5 }}> · {x.location}</span>}
                </span>
                {x.condition === 'damaged' && (
                  <span title={x.conditionNote} style={{ fontSize: 10, fontWeight: 700, color: '#C23B3B', background: '#FBEDED', borderRadius: 999, padding: '1px 7px', flexShrink: 0 }}>
                    {ar ? 'تالف' : 'Damaged'}
                  </span>
                )}
              </label>
            ))}
            {shown.length > SHOW_MAX && (
              <div style={{ fontSize: 11.5, color: '#93a6b1', padding: '6px 8px' }}>
                {ar ? `يُعرض ${SHOW_MAX} من ${shown.length} — ابحث لتضييق القائمة` : `Showing ${SHOW_MAX} of ${shown.length} — search to narrow`}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const linkBtn = { border: 'none', background: 'none', color: '#2C6BA8', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', padding: 0 } as const
