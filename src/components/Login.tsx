import { ROLES, type RoleKey } from '../portal/data'
import { API_ENABLED } from '../portal/api'
import { usePortal } from '../portal/usePortal'
import { IconBuilding, IconLock, IconMail } from '../portal/icons'

// "Test IMS company" → "TI"
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '—'

export default function Login() {
  const p = usePortal()
  const { state, ar, t, accent, accentDark, mobile } = p
  const chevron = ar ? '‹' : '›'
  const backChevron = ar ? '›' : '‹'

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
      {/* ---- left brand panel (desktop only) ---- */}
      {!mobile && <BrandPanel />}

      {/* ---- right panel: role / email / otp ---- */}
      <div
        style={{
          flex: 1, background: '#fff', padding: mobile ? '26px 20px' : '56px 64px', display: 'flex',
          flexDirection: 'column', justifyContent: 'center', overflow: 'auto',
        }}
      >
        {mobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 30 }}>
            <Wordmark size={26} />
            <div style={{ fontSize: 10.5, letterSpacing: 1.6, color: '#7e93a0', fontWeight: 600, alignSelf: 'flex-end', paddingBottom: 3 }}>
              INVENTORY<br />MANAGEMENT
            </div>
          </div>
        )}
        {state.loginStep === 'role' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{t.signIn}</h2>
              <button
                onClick={p.toggleLang}
                style={{
                  border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9, padding: '8px 14px',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#112A38',
                }}
              >
                {ar ? 'EN' : 'عربي'}
              </button>
            </div>
            <p style={{ color: '#5E7686', fontSize: 14, margin: '0 0 26px' }}>{t.chooseRole}</p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {(Object.keys(ROLES) as RoleKey[]).map((key) => {
                const r = ROLES[key]
                return (
                  <button
                    key={key}
                    className="rp-role-option"
                    onClick={() => p.enter(key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 15, padding: '15px 17px',
                      border: '1.5px solid #E2E9EE', borderRadius: 13, background: '#fff',
                      cursor: 'pointer', textAlign: 'start',
                    }}
                  >
                    <span
                      style={{
                        width: 44, height: 44, borderRadius: 11, background: r.tint, color: r.color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: 15, flexShrink: 0,
                      }}
                    >
                      {r.initials}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: 14.5, color: '#112A38' }}>
                        {ar ? r.ar : r.en}
                      </span>
                      <span style={{ display: 'block', fontSize: 12.5, color: '#708796', marginTop: 2 }}>
                        {ar ? r.scopeAr : r.scopeEn}
                      </span>
                    </span>
                    <span style={{ color: '#c2d0da', fontSize: 18 }}>{chevron}</span>
                  </button>
                )
              })}
            </div>
            <p style={{ fontSize: 12, color: '#9aabb6', marginTop: 26, textAlign: 'center' }}>{t.authNote}</p>
          </>
        )}

        {state.loginStep === 'email' && <EmailStep />}

        {state.loginStep === 'company' && state.pendingLogin && (
          <div style={{ maxWidth: 380, margin: '0 auto', width: '100%' }}>
            <button
              onClick={p.backToEmail}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none',
                color: '#5E7686', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 22, padding: 0,
              }}
            >
              <span style={{ fontSize: 16 }}>{backChevron}</span>
              {t.back}
            </button>
            <div
              style={{
                width: 52, height: 52, borderRadius: 13, background: '#E9F6FC', color: accentDark,
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20,
              }}
            >
              <IconBuilding size={24} />
            </div>
            <h2 style={{ fontSize: 23, fontWeight: 700, margin: '0 0 8px' }}>{t.companyTitle}</h2>
            <p style={{ color: '#5E7686', fontSize: 14, lineHeight: 1.55, margin: '0 0 24px' }}>{t.companySub}</p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {state.pendingLogin.companies.map((c) => (
                <button
                  key={c.id}
                  className="rp-role-option"
                  onClick={() => p.selectCompany(c.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 15, padding: '15px 17px',
                    border: '1.5px solid #E2E9EE', borderRadius: 13, background: '#fff',
                    cursor: 'pointer', textAlign: 'start',
                  }}
                >
                  <span
                    style={{
                      width: 44, height: 44, borderRadius: 11, background: '#E9F6FC', color: accentDark,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 15, flexShrink: 0,
                    }}
                  >
                    {initials(c.name)}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 14.5, color: '#112A38' }}>{c.name}</span>
                  <span style={{ color: '#c2d0da', fontSize: 18 }}>{chevron}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {state.loginStep === 'otp' && (
          <div style={{ maxWidth: 380, margin: '0 auto', width: '100%' }}>
            <button
              onClick={p.backToEmail}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none',
                color: '#5E7686', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 22, padding: 0,
              }}
            >
              <span style={{ fontSize: 16 }}>{backChevron}</span>
              {t.back}
            </button>
            <div
              style={{
                width: 52, height: 52, borderRadius: 13, background: '#E9F6FC', color: accentDark,
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20,
              }}
            >
              <IconLock />
            </div>
            <h2 style={{ fontSize: 23, fontWeight: 700, margin: '0 0 8px' }}>{t.otpTitle}</h2>
            <p style={{ color: '#5E7686', fontSize: 14, lineHeight: 1.55, margin: '0 0 24px' }}>
              {t.otpSentTo} <span style={{ color: '#1c3a4a', fontWeight: 600 }}>{state.loginEmail}</span>
            </p>

            <div dir="ltr" style={{ display: 'flex', gap: 10, marginBottom: 8, justifyContent: 'center' }}>
              {state.otpDigits.map((value, i) => (
                <input
                  key={i}
                  data-otp={i}
                  value={value}
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  className="rp-input"
                  onChange={(e) => p.setOtpDigit(i, e.target.value)}
                  onPaste={(e) => {
                    e.preventDefault()
                    p.pasteOtp(i, e.clipboardData.getData('text'))
                  }}
                  onKeyDown={(e) => p.otpKeyDown(i, e)}
                  style={{
                    width: 50, height: 60,
                    border: `1.5px solid ${state.otpError ? '#E0A6A6' : value ? accent : '#E2E9EE'}`,
                    borderRadius: 12, textAlign: 'center', fontSize: 24, fontWeight: 700,
                    color: '#112A38', background: '#F8FAFB', outline: 'none',
                  }}
                />
              ))}
            </div>
            {state.otpError && (
              <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: '4px 0 0', textAlign: 'center' }}>
                {state.loginError || t.otpInvalid}
              </p>
            )}

            <div
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                margin: '18px 0 22px', fontSize: 13, color: '#7e93a0',
              }}
            >
              {state.otpResendLeft === 0 ? (
                <button
                  onClick={p.resendOtp}
                  style={{ border: 'none', background: 'none', color: accentDark, fontWeight: 600, fontSize: 13, cursor: 'pointer', padding: 0 }}
                >
                  {t.otpResend}
                </button>
              ) : (
                <span>
                  {t.otpResendIn} {state.otpResendLeft}s
                </span>
              )}
            </div>

            <OtpButton />

            {state.otpCode && (
              <div
                style={{
                  marginTop: 22, padding: '11px 14px', background: '#FBF7EC', border: '1px solid #EFE3C4',
                  borderRadius: 10, display: 'flex', alignItems: 'center', gap: 9,
                }}
              >
                <span
                  style={{
                    fontSize: 11, fontWeight: 700, color: '#A9690A', background: '#F4E4BF',
                    padding: '3px 7px', borderRadius: 6, letterSpacing: '.3px',
                  }}
                >
                  {t.demo}
                </span>
                <span style={{ fontSize: 13, color: '#7a6326' }}>
                  {t.otpDemoHint}{' '}
                  <span dir="ltr" style={{ fontWeight: 700, letterSpacing: 2, color: '#5b4a18' }}>
                    {state.otpCode}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// brand palette for the WheeKeep wordmark / cover
const LOGO_BLUE = '#4FA0D6'
const LOGO_YELLOW = '#F4B73D'

// The stacked "WHEE / KEEP" wordmark with the yellow corner accents.
function Wordmark({ size = 54 }: { size?: number }) {
  const bracket = Math.round(size * 0.4)
  const w = Math.max(3, Math.round(size * 0.075))
  const word: React.CSSProperties = { fontSize: size, fontWeight: 800, lineHeight: 0.98, letterSpacing: size * 0.02, color: LOGO_BLUE }
  return (
    <div style={{ position: 'relative', display: 'inline-block' }} dir="ltr">
      <div style={word}>WHEE</div>
      <span style={{ position: 'absolute', top: -w, right: -bracket * 0.7, width: bracket, height: bracket, borderTop: `${w}px solid ${LOGO_YELLOW}`, borderRight: `${w}px solid ${LOGO_YELLOW}` }} />
      <div style={{ ...word, marginTop: size * 0.06 }}>KEEP</div>
      <span style={{ position: 'absolute', bottom: -w, left: -bracket * 0.7, width: bracket, height: bracket, borderBottom: `${w}px solid ${LOGO_YELLOW}`, borderLeft: `${w}px solid ${LOGO_YELLOW}` }} />
    </div>
  )
}

function BrandPanel() {
  const { t } = usePortal()
  return (
    <div
      dir="ltr"
      style={{
        flex: 1.05,
        background: 'radial-gradient(130% 110% at 82% 12%, #21506b 0%, #123347 42%, #0a2230 100%)',
        color: '#fff',
        padding: '64px 72px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* faint stacked-box graphic, bottom-right */}
      <svg
        viewBox="0 0 320 300"
        style={{ position: 'absolute', bottom: 40, right: 30, width: 380, height: 360, opacity: 0.5, pointerEvents: 'none' }}
        fill="none"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth="2"
      >
        <rect x="70" y="10" width="120" height="120" rx="12" />
        <rect x="10" y="150" width="120" height="120" rx="12" />
        <rect x="140" y="150" width="120" height="120" rx="12" />
        <rect x="200" y="40" width="110" height="110" rx="12" />
      </svg>

      {/* logo + platform label */}
      <div style={{ position: 'relative' }}>
        <Wordmark size={56} />
        <div style={{ marginTop: 18, fontSize: 13, letterSpacing: 3.5, color: '#6E8A9C', fontWeight: 600 }}>
          INVENTORY MANAGEMENT PLATFORM
        </div>
      </div>

      {/* headline block */}
      <div style={{ position: 'relative', maxWidth: 560 }}>
        <div style={{ color: '#4FA3DD', fontWeight: 700, fontSize: 23, letterSpacing: 0.2, marginBottom: 22 }}>
          Whee deliver · Whee pack · Whee store
        </div>
        <h1 style={{ color: '#fff', fontWeight: 800, fontSize: 35, lineHeight: 1.18, margin: '0 0 6px' }}>
          Storage, When &amp; Where You Need It.
        </h1>
        <div style={{ color: '#6B8294', fontWeight: 800, fontSize: 31, lineHeight: 1.18 }}>
          Monthly rental. Made Easy. Made Simple.
        </div>
      </div>

      {/* footer */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#5E7689' }}>
        <svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="#5E7689" strokeWidth="1.4">
          <path d="M8 1l6.5 3.75v8.5L8 17l-6.5-3.75v-8.5L8 1z" />
        </svg>
        {t.loginFooter}
      </div>
    </div>
  )
}

function OtpButton() {
  const { state, t, accent, verifyOtp } = usePortal()
  const done = state.otpDigits.join('').length === 6
  const busy = state.authLoading
  return (
    <button
      onClick={verifyOtp}
      disabled={!done || busy}
      style={{
        width: '100%', border: 'none', background: done ? accent : '#cfdbe2',
        color: done ? '#042331' : '#8aa0ad', fontWeight: 700, fontSize: 15, padding: 14,
        borderRadius: 11, cursor: !done || busy ? 'not-allowed' : 'pointer',
        opacity: busy ? 0.7 : 1,
      }}
    >
      {busy ? `${t.otpVerify}…` : t.otpVerify}
    </button>
  )
}

function EmailStep() {
  const p = usePortal()
  const { state, ar, t, accent } = p
  const r = ROLES[state.pendingRole || 'officer']
  const backChevron = ar ? '›' : '‹'
  // with a real backend, email is the first step — no role chip / back-to-role
  const firstStep = API_ENABLED

  return (
    <div style={{ maxWidth: 380, margin: '0 auto', width: '100%' }}>
      {firstStep ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{t.signIn}</h2>
          <button
            onClick={p.toggleLang}
            style={{
              border: '1px solid #E2E9EE', background: '#fff', borderRadius: 9, padding: '8px 14px',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#112A38',
            }}
          >
            {ar ? 'EN' : 'عربي'}
          </button>
        </div>
      ) : (
        <>
          <button
            onClick={p.backToRole}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none',
              color: '#5E7686', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 22, padding: 0,
            }}
          >
            <span style={{ fontSize: 16 }}>{backChevron}</span>
            {t.back}
          </button>

          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 13, padding: '13px 15px', border: '1px solid #E2E9EE',
              borderRadius: 13, marginBottom: 24,
            }}
          >
            <span
              style={{
                width: 42, height: 42, borderRadius: 11, background: r.tint, color: r.color, display: 'flex',
                alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0,
              }}
            >
              {r.initials}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14.5, color: '#112A38' }}>{ar ? r.ar : r.en}</div>
              <div style={{ fontSize: 12.5, color: '#708796', marginTop: 2 }}>{t.continueAs}</div>
            </div>
          </div>
        </>
      )}

      <h2 style={{ fontSize: 23, fontWeight: 700, margin: '0 0 8px' }}>{t.emailTitle}</h2>
      <p style={{ color: '#5E7686', fontSize: 14, lineHeight: 1.55, margin: '0 0 24px' }}>{t.emailSub}</p>

      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#3c5666', marginBottom: 8 }}>
        {t.emailLabel}
      </label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <IconMail style={{ position: 'absolute', insetInlineStart: 14, pointerEvents: 'none' }} />
        <input
          type="email"
          value={state.loginEmail}
          onChange={(e) => p.setLoginEmail(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && p.submitEmail()}
          placeholder={t.emailPlaceholder}
          className="rp-input"
          dir="ltr"
          style={{
            width: '100%', height: 50, border: `1.5px solid ${state.emailError ? '#E0A6A6' : '#E2E9EE'}`,
            borderRadius: 12, paddingInline: '44px 14px', fontSize: 14, color: '#112A38', background: '#F8FAFB',
            outline: 'none',
          }}
        />
      </div>
      {state.emailError && (
        <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: '8px 0 0' }}>{state.loginError || t.emailInvalid}</p>
      )}

      <button
        onClick={p.submitEmail}
        disabled={state.authLoading}
        style={{
          width: '100%', marginTop: 22, border: 'none', background: accent, color: '#042331', fontWeight: 700,
          fontSize: 15, padding: 14, borderRadius: 11, cursor: state.authLoading ? 'wait' : 'pointer',
          opacity: state.authLoading ? 0.7 : 1,
        }}
      >
        {state.authLoading ? `${t.continue}…` : t.continue}
      </button>

      {/* <p style={{ fontSize: 12, color: '#9aabb6', marginTop: 22, textAlign: 'center' }}>{t.authNote}</p> */}
    </div>
  )
}
