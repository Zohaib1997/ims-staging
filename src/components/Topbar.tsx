import { ROLES } from '../portal/data'
import { usePortal } from '../portal/usePortal'
import { IconBell, IconBuilding, IconCheck, IconChevronDown, IconGlobe, IconMenu } from '../portal/icons'

interface TopbarProps {
  mobile?: boolean
  onMenu?: () => void
}

// Toggle to show/hide the notifications bell.
const SHOW_NOTIFICATIONS = false

export default function Topbar({ mobile = false, onMenu }: TopbarProps) {
  const p = usePortal()
  const { state, ar, t, accent, accentDark } = p
  const r = ROLES[state.role]
  const unread = state.notifs.filter((n) => !n.read).length
  const companies = state.session?.companies ?? []
  const dropdownWidth = 'min(340px, calc(100vw - 28px))'

  return (
    <header
      style={{
        height: 64, flexShrink: 0, background: '#fff', borderBottom: '1px solid #E2E9EE',
        display: 'flex', alignItems: 'center', gap: 16, padding: mobile ? '0 14px' : '0 24px',
      }}
    >
      {mobile && (
        <button
          onClick={onMenu}
          aria-label="Open menu"
          style={{
            width: 38, height: 38, border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9,
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}
        >
          <IconMenu />
        </button>
      )}
      <div style={{ flex: 1 }} />

      <div style={{ marginInlineStart: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          onClick={p.toggleLang}
          style={{
            border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9, height: 38, padding: '0 13px',
            fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#112A38', display: 'flex',
            alignItems: 'center', gap: 7,
          }}
        >
          <IconGlobe />
          {ar ? 'EN' : 'عربي'}
        </button>

        {/* notifications — hidden for now; flip SHOW_NOTIFICATIONS to restore */}
        {SHOW_NOTIFICATIONS && (
        <div style={{ position: 'relative' }}>
          <button
            onClick={p.toggleNotif}
            style={{
              width: 38, height: 38, border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
            }}
          >
            <IconBell />
            {unread > 0 && (
              <span
                style={{
                  position: 'absolute', top: -5, insetInlineEnd: -5, background: '#DC4A4A', color: '#fff',
                  fontSize: 10, fontWeight: 700, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff',
                }}
              >
                {unread}
              </span>
            )}
          </button>
          {state.notifOpen && (
            <div
              style={{
                position: 'absolute', top: 46, insetInlineEnd: 0, width: dropdownWidth, maxWidth: 340, background: '#fff',
                border: '1px solid #E2E9EE', borderRadius: 13,
                boxShadow: '0 18px 50px -18px rgba(11,42,59,0.35)', zIndex: 50, overflow: 'hidden',
                animation: 'rpFadeUp .16s ease',
              }}
            >
              <div
                style={{
                  padding: '13px 16px', borderBottom: '1px solid #EEF2F5', fontWeight: 600, fontSize: 14,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}
              >
                {t.notifications}
                <span
                  onClick={p.markAllRead}
                  style={{ fontSize: 12, color: accentDark, fontWeight: 600, cursor: 'pointer' }}
                >
                  {t.markRead}
                </span>
              </div>
              <div style={{ maxHeight: 320, overflow: 'auto' }}>
                {state.notifs.length === 0 ? (
                  <div style={{ padding: 26, textAlign: 'center', color: '#9aabb6', fontSize: 13 }}>{t.noNotif}</div>
                ) : (
                  state.notifs.slice(0, 8).map((n) => {
                    const dot =
                      ({ approved: '#2C6BA8', fulfilled: '#0F7A52', rejected: '#C23B3B' } as Record<string, string>)[
                        n.kind
                      ] || accent
                    return (
                      <div
                        key={n.id}
                        style={{
                          padding: '12px 16px', display: 'flex', gap: 11, borderBottom: '1px solid #F2F5F7',
                          background: n.read ? '#fff' : '#F4FBFE',
                        }}
                      >
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: dot, marginTop: 5, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, color: '#1c3a4a', lineHeight: 1.4 }}>{ar ? n.textAr : n.textEn}</div>
                          <div style={{ fontSize: 11.5, color: '#93a6b1', marginTop: 3 }}>{n.time}</div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* role switcher */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={p.toggleRoleMenu}
            style={{
              border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9, height: 38, padding: '0 12px',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 9,
            }}
          >
            <span
              style={{
                width: 26, height: 26, borderRadius: 7, background: r.tint, color: r.color,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 11,
              }}
            >
              {r.initials}
            </span>
            <span style={{ textAlign: 'start' }}>
              <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#112A38', lineHeight: 1.1 }}>
                {p.meName}
              </span>
              <span style={{ display: 'block', fontSize: 10.5, color: '#7e93a0' }}>{ar ? r.ar : r.en}</span>
            </span>
            <IconChevronDown />
          </button>
          {state.roleMenuOpen && (
            <div
              style={{
                position: 'absolute', top: 46, insetInlineEnd: 0, width: dropdownWidth, maxWidth: 300, background: '#fff',
                border: '1px solid #E2E9EE', borderRadius: 13,
                boxShadow: '0 18px 50px -18px rgba(11,42,59,0.35)', zIndex: 50, overflow: 'hidden',
                animation: 'rpFadeUp .16s ease',
              }}
            >
              <div
                style={{
                  padding: '14px 16px', borderBottom: '1px solid #EEF2F5',
                  display: 'flex', alignItems: 'center', gap: 11,
                }}
              >
                <span
                  style={{
                    width: 34, height: 34, borderRadius: 9, background: r.tint, color: r.color,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flexShrink: 0,
                  }}
                >
                  {r.initials}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: '#112A38', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.meName}
                  </span>
                  <span style={{ display: 'block', fontSize: 11.5, color: '#7e93a0' }}>{ar ? r.ar : r.en}</span>
                </span>
              </div>
              {companies.length > 1 && (
                <div style={{ padding: '8px 0' }}>
                  <div style={{ padding: '4px 16px 6px', fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: '#8195a1' }}>
                    {t.companyLabel}
                  </div>
                  {companies.map((c) => {
                    const active = c.id === state.session?.companyId
                    return (
                      <button
                        key={c.id}
                        className="rp-row"
                        onClick={() => p.switchCompany(c.id)}
                        style={{
                          width: '100%', padding: '9px 16px', border: 'none', background: active ? '#F2F8FB' : '#fff',
                          cursor: active ? 'default' : 'pointer', textAlign: 'start', fontSize: 13,
                          fontWeight: active ? 700 : 500, color: '#112A38', display: 'flex', alignItems: 'center', gap: 9,
                        }}
                      >
                        <IconBuilding size={15} stroke={active ? accentDark : '#93a6b1'} />
                        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                        {active && <IconCheck size={14} stroke={accentDark} />}
                      </button>
                    )
                  })}
                </div>
              )}
              <button
                className="rp-signout"
                onClick={p.logout}
                style={{
                  width: '100%', padding: '12px 16px', border: 'none', borderTop: '1px solid #EEF2F5',
                  background: '#fff', cursor: 'pointer', textAlign: 'start', fontSize: 13, fontWeight: 600,
                  color: '#C23B3B',
                }}
              >
                {t.signOut}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
