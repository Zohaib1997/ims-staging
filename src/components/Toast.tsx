import { usePortal } from '../portal/usePortal'
import { IconCheck } from '../portal/icons'

export default function Toast() {
  const { state, accent } = usePortal()
  if (!state.toast) return null
  return (
    <div
      style={{
        position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)', background: '#0B2A3B',
        color: '#fff', padding: '13px 22px', borderRadius: 12, fontSize: 14, fontWeight: 500,
        boxShadow: '0 18px 44px -16px rgba(11,42,59,0.6)', zIndex: 200, display: 'flex', alignItems: 'center',
        gap: 11, animation: 'rpFadeUp .22s ease',
      }}
    >
      <span
        style={{
          width: 22, height: 22, borderRadius: '50%', background: accent, color: '#042331', display: 'flex',
          alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}
      >
        <IconCheck size={14} width={3} />
      </span>
      {state.toast}
    </div>
  )
}
