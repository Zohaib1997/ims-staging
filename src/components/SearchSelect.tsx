import { useEffect, useRef, useState, type CSSProperties } from 'react'

export interface SelectOption {
  id: string
  label: string
  disabled?: boolean
}

const fieldBase: CSSProperties = {
  width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
  fontSize: 13.5, background: '#F8FAFB', outline: 'none',
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, textAlign: 'start',
}

// A styled select that shows an inline search box once the list exceeds `searchThreshold`
// items. The panel expands inline (no overlay) so it never clips inside scrollable modals.
export default function SearchSelect({
  value,
  onChange,
  options,
  placeholder = '—',
  ar = false,
  searchThreshold = 6,
  disabled = false,
  overlay = false,
}: {
  value: string
  onChange: (id: string) => void
  options: SelectOption[]
  placeholder?: string
  ar?: boolean
  searchThreshold?: number
  disabled?: boolean
  // overlay: float the panel above content (absolute) instead of expanding inline.
  // Use on non-scrolling pages so a long list doesn't push the layout; keep the
  // default (inline) inside scrollable modals where an overlay would clip.
  overlay?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
        setQ('')
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const showSearch = options.length > searchThreshold
  const ql = q.trim().toLowerCase()
  const filtered = ql ? options.filter((o) => o.label.toLowerCase().includes(ql)) : options
  const selected = options.find((o) => o.id === value)

  const pick = (o: SelectOption) => {
    if (o.disabled) return
    onChange(o.id)
    setOpen(false)
    setQ('')
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="rp-input"
        style={{ ...fieldBase, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1 }}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: selected ? '#112A38' : '#9aabb6' }}>
          {selected?.label || placeholder}
        </span>
        <span style={{ color: '#9aabb6', fontSize: 11, flexShrink: 0 }}>▾</span>
      </button>

      {open && (
        <div style={{ marginTop: 6, border: '1px solid #E2E9EE', borderRadius: 10, background: '#fff', boxShadow: '0 12px 32px -12px rgba(11,42,59,0.28)', overflow: 'hidden', ...(overlay ? { position: 'absolute', top: '100%', insetInlineStart: 0, insetInlineEnd: 0, zIndex: 40 } : {}) }}>
          {showSearch && (
            <div style={{ padding: 8, borderBottom: '1px solid #EEF2F5' }}>
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={ar ? 'بحث…' : 'Search…'}
                dir={ar ? 'rtl' : 'ltr'}
                style={{ width: '100%', height: 36, border: '1px solid #E2E9EE', borderRadius: 8, padding: '0 11px', fontSize: 13, color: '#112A38', background: '#F8FAFB', outline: 'none' }}
              />
            </div>
          )}
          <div style={{ maxHeight: 220, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '14px 13px', fontSize: 13, color: '#9aabb6' }}>{ar ? 'لا نتائج' : 'No matches'}</div>
            ) : (
              filtered.map((o) => {
                const active = o.id === value
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => pick(o)}
                    disabled={o.disabled}
                    style={{
                      width: '100%', textAlign: 'start', border: 'none', display: 'block',
                      background: active ? '#F0F8FC' : '#fff', padding: '10px 13px', fontSize: 13.5,
                      color: o.disabled ? '#aab9c2' : '#112A38', cursor: o.disabled ? 'not-allowed' : 'pointer',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}
                  >
                    {o.label}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
