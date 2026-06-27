import { usePortal } from '../portal/usePortal'

// first · last · current±1, with ellipsis gaps
function pageWindow(page: number, pageCount: number): (number | '…')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i)
  const out: (number | '…')[] = [0]
  const lo = Math.max(1, page - 1)
  const hi = Math.min(pageCount - 2, page + 1)
  if (lo > 1) out.push('…')
  for (let i = lo; i <= hi; i++) out.push(i)
  if (hi < pageCount - 2) out.push('…')
  out.push(pageCount - 1)
  return out
}

interface Props {
  page: number
  pageCount: number
  total: number
  start: number
  end: number
  onPage: (p: number) => void
}

export default function Pagination({ page, pageCount, total, start, end, onPage }: Props) {
  const { ar, accent } = usePortal()
  if (pageCount <= 1) return null

  const prevGlyph = ar ? '›' : '‹'
  const nextGlyph = ar ? '‹' : '›'

  const navBtn = (disabled: boolean): React.CSSProperties => ({
    width: 32,
    height: 32,
    borderRadius: 8,
    border: '1px solid #E2E9EE',
    background: '#fff',
    color: disabled ? '#c2d0da' : '#5b7280',
    fontSize: 16,
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  })

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 20px',
        borderTop: '1px solid #F2F5F7',
        background: '#FBFCFD',
        flexWrap: 'wrap',
      }}
    >
      <span style={{ fontSize: 12.5, color: '#7e93a0' }}>
        {start + 1}–{end} {ar ? 'من' : 'of'} {total}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button style={navBtn(page === 0)} disabled={page === 0} onClick={() => onPage(page - 1)}>
          {prevGlyph}
        </button>
        {pageWindow(page, pageCount).map((p, i) =>
          p === '…' ? (
            <span key={`g${i}`} style={{ color: '#aab9c2', fontSize: 13, padding: '0 2px' }}>
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPage(p)}
              style={{
                minWidth: 32,
                height: 32,
                padding: '0 6px',
                borderRadius: 8,
                border: p === page ? `1px solid ${accent}` : '1px solid #E2E9EE',
                background: p === page ? accent : '#fff',
                color: p === page ? '#042331' : '#5b7280',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {p + 1}
            </button>
          ),
        )}
        <button
          style={navBtn(page >= pageCount - 1)}
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
        >
          {nextGlyph}
        </button>
      </div>
    </div>
  )
}
