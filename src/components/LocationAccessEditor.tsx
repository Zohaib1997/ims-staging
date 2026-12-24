import { useState } from 'react'
import type { LocationAccess } from '../portal/api'

export interface AccessOption {
  id: number
  label: string
  sub?: string // secondary text, e.g. the city
}

// The "Restrict to assigned locations" section of the add / edit user form (administrators
// only, hidden when the user being edited is an administrator). Off = sees the whole company;
// on = sees only the warehouses and portable units ticked here.
export default function LocationAccessEditor({
  ar,
  accent,
  value,
  onChange,
  warehouses,
  units,
  loading,
}: {
  ar: boolean
  accent: string
  value: LocationAccess
  onChange: (next: LocationAccess) => void
  warehouses: AccessOption[]
  units: AccessOption[]
  loading: boolean
}) {
  const on = value.restricted
  const nothing = on && value.warehouseIds.length === 0 && value.portableIds.length === 0

  return (
    <div style={{ gridColumn: '1 / -1', border: '1px solid #E2E9EE', borderRadius: 10, background: '#fff', padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1c3a4a' }}>{ar ? 'تقييد بالمواقع المخصّصة' : 'Restrict to assigned locations'}</div>
          <div style={{ fontSize: 11.5, color: '#7e93a0', marginTop: 2 }}>
            {on
              ? ar ? 'يرى هذا المستخدم المواقع المحددة أدناه فقط.' : 'This user sees only the locations ticked below.'
              : ar ? 'يرى هذا المستخدم جميع مواقع الشركة.' : 'This user sees every location in the company.'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={ar ? 'تقييد بالمواقع المخصّصة' : 'Restrict to assigned locations'}
          onClick={() => onChange({ ...value, restricted: !on })}
          style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', flexShrink: 0 }}
        >
          <span style={{ display: 'block', width: 40, height: 23, borderRadius: 999, background: on ? accent : '#cdd9e0', position: 'relative', transition: 'background .15s' }}>
            <span style={{ position: 'absolute', top: 3, width: 17, height: 17, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', ...(on ? (ar ? { right: 3 } : { left: 20 }) : ar ? { right: 20 } : { left: 3 }) }} />
          </span>
        </button>
      </div>

      {on && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 12 }}>
            <CheckList
              ar={ar}
              accent={accent}
              title={ar ? 'المستودعات' : 'Warehouses'}
              hint={ar ? 'تشمل كل مناطقها ورفوفها' : 'Includes all its zones and shelves'}
              options={warehouses}
              selected={value.warehouseIds}
              onChange={(warehouseIds) => onChange({ ...value, warehouseIds })}
              loading={loading}
            />
            <CheckList
              ar={ar}
              accent={accent}
              title={ar ? 'وحدات التخزين المتنقلة' : 'Portable storage'}
              options={units}
              selected={value.portableIds}
              onChange={(portableIds) => onChange({ ...value, portableIds })}
              loading={loading}
            />
          </div>
          {nothing && (
            <div style={{ fontSize: 12, color: '#A9690A', background: '#FBF4E4', border: '1px solid #F0DFB8', borderRadius: 8, padding: '8px 11px', marginTop: 10 }}>
              {ar ? 'لم يتم اختيار أي موقع — لن يرى هذا المستخدم أي بيانات.' : 'No locations selected — this user will see nothing.'}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function CheckList({
  ar,
  accent,
  title,
  hint,
  options,
  selected,
  onChange,
  loading,
}: {
  ar: boolean
  accent: string
  title: string
  hint?: string
  options: AccessOption[]
  selected: number[]
  onChange: (ids: number[]) => void
  loading: boolean
}) {
  const [q, setQ] = useState('')
  // an assigned id that /inventory/locations no longer lists (e.g. a returned portable unit)
  // stays in the selection and is shown so it can be kept or dropped
  const known = new Set(options.map((o) => o.id))
  const missing = selected.filter((id) => !known.has(id)).map((id) => ({ id, label: `#${id}`, sub: ar ? 'لم يعد متاحًا' : 'no longer available' }))
  const all = [...options, ...missing]
  const needle = q.trim().toLowerCase()
  const shown = needle ? all.filter((o) => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(needle)) : all
  const sel = new Set(selected)
  const toggle = (id: number) => onChange(sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id])

  return (
    <div style={{ border: '1px solid #E8EEF2', borderRadius: 9, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, padding: '9px 11px', background: '#F6F9FB', borderBottom: '1px solid #E8EEF2' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#3c5666' }}>
          {title} <span style={{ fontWeight: 600, color: '#93a6b1' }}>· {selected.length}</span>
        </span>
        {options.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(selected.length >= options.length ? [] : [...new Set([...selected, ...options.map((o) => o.id)])])}
            style={{ border: 'none', background: 'none', color: '#2C6BA8', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}
          >
            {selected.length >= options.length ? (ar ? 'إلغاء الكل' : 'Clear all') : ar ? 'تحديد الكل' : 'Select all'}
          </button>
        )}
      </div>
      {hint && <div style={{ fontSize: 11, color: '#93a6b1', padding: '6px 11px 0' }}>{hint}</div>}
      {all.length > 6 && (
        <div style={{ padding: '8px 11px 0' }}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={ar ? 'بحث…' : 'Search…'}
            style={{ width: '100%', height: 32, border: '1px solid #E2E9EE', borderRadius: 7, padding: '0 10px', fontSize: 12.5, outline: 'none' }}
          />
        </div>
      )}
      <div style={{ maxHeight: 190, overflowY: 'auto', padding: '6px 4px 8px' }}>
        {loading ? (
          [0, 1, 2].map((i) => <span key={i} className="rp-skel" style={{ display: 'block', height: 14, margin: '8px 8px', width: `${70 - i * 12}%` }} />)
        ) : shown.length === 0 ? (
          <div style={{ fontSize: 12, color: '#9aabb6', padding: '8px 8px' }}>{all.length === 0 ? (ar ? 'لا توجد مواقع' : 'None in this company') : ar ? 'لا نتائج' : 'No matches'}</div>
        ) : (
          shown.map((o) => (
            <label key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#1c3a4a' }}>
              <input type="checkbox" checked={sel.has(o.id)} onChange={() => toggle(o.id)} style={{ accentColor: accent, width: 15, height: 15, flexShrink: 0 }} />
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {o.label}
                {o.sub && <span style={{ color: '#93a6b1', fontSize: 11.5 }}> · {o.sub}</span>}
              </span>
            </label>
          ))
        )}
      </div>
    </div>
  )
}
