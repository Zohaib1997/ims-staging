import { usePortal } from '../portal/usePortal'
import { IconTrash } from '../portal/icons'

export default function WriteOffModal() {
  const p = usePortal()
  const { state, t, itemName } = p
  if (!state.writeOffOpen) return null

  const it = state.items.find((i) => i.id === state.writeOffItemId)
  const onHand = it ? (it.qty != null ? it.qty : 1) : 0
  const qty = Math.max(0, parseInt(state.writeOffQty, 10) || 0)
  const over = qty > onHand
  const invalid = !it || qty < 1 || over

  const inputBase = {
    width: '100%', height: 44, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 13px',
    fontSize: 13.5, color: '#112A38', background: '#F8FAFB', outline: 'none',
  } as const

  return (
    <div
      onClick={p.closeWriteOff}
      style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, width: 420, maxWidth: '92vw', padding: 26, animation: 'rpFadeUp .2s ease' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 6 }}>
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#F8E5E5', color: '#C23B3B', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <IconTrash size={18} />
          </span>
          <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>{t.writeOffTitle}</h2>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '4px 0 18px' }}>{t.writeOffSub}</p>

        {it && (
          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#1c3a4a', marginBottom: 16 }}>
            {it.id} · {itemName(it)} <span style={{ color: '#93a6b1', fontWeight: 500 }}>· {onHand} {t.onHand}</span>
          </div>
        )}

        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#5b7280', marginBottom: 8 }}>{t.writeOffQty}</label>
        <input type="number" min={1} max={onHand} value={state.writeOffQty} onChange={(e) => p.patch({ writeOffQty: e.target.value })} className="rp-input" style={{ ...inputBase, border: `1px solid ${over ? '#C23B3B' : '#E2E9EE'}` }} />
        {over && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{t.maxExceeded}</div>}

        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#5b7280', margin: '16px 0 8px' }}>{t.reason}</label>
        <textarea value={state.writeOffReason} onChange={(e) => p.patch({ writeOffReason: e.target.value })} placeholder={t.reasonPlaceholder} className="rp-input" style={{ ...inputBase, height: 'auto', minHeight: 72, padding: '11px 13px', resize: 'vertical' }} />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 22 }}>
          <button onClick={p.closeWriteOff} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>
            {t.cancel}
          </button>
          <button
            onClick={() => !invalid && p.submitWriteOff()}
            disabled={invalid}
            style={{ border: 'none', background: invalid ? '#e7c9c9' : '#C23B3B', color: invalid ? '#b98a8a' : '#fff', fontWeight: 700, fontSize: 14, padding: '11px 22px', borderRadius: 10, cursor: invalid ? 'not-allowed' : 'pointer' }}
          >
            {t.confirmWriteOff}
          </button>
        </div>
      </div>
    </div>
  )
}
