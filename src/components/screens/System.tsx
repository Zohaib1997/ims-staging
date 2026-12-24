import { useEffect, useState } from 'react'
import { ROLES, type RoleKey } from '../../portal/data'
import { getDashboardWidgets, getLocations, getUsers, normalizeLocations, normalizeUsers, normalizeWidgets, updateDashboardWidgets, type DashboardWidget, type LocationAccess, type RemoteUser } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconPlus } from '../../portal/icons'
import Spinner from '../Spinner'
import LocationAccessEditor, { type AccessOption } from '../LocationAccessEditor'

interface UserRow {
  key: string
  userId: number
  name: string
  email: string
  mobile: string
  number: string // local 9-digit part, for editing
  role: RoleKey | null
  roleLabel: string
  status: string
  initials: string
  access: LocationAccess | null
}

// Strip to the local 9-digit Saudi number (drop a leading 966 country code).
const localNumber = (full: string) => {
  const d = (full || '').replace(/\D/g, '')
  if (d.startsWith('966')) return d.slice(3, 12)
  return d.length > 9 ? d.slice(-9) : d
}

export default function System() {
  const p = usePortal()
  const { state, ar, t, accent, apiAuth, permissions } = p
  const token = state.session?.token
  const live = apiAuth && !!token

  // ---- live users list (skeleton + demo fallback) ----
  const [remote, setRemote] = useState<RemoteUser[] | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => (live ? 'loading' : 'ready'))
  useEffect(() => {
    if (!live || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getUsers(token)
      if (cancelled) return
      const norm = res.ok ? normalizeUsers(res.data) : null
      if (norm) {
        setRemote(norm)
        setPhase('ready')
      } else {
        setPhase((pr) => (pr === 'loading' ? 'error' : pr))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [live, token, state.dataNonce])

  // ---- location choices for the user form's access section (administrators assign them) ----
  const canAssignLocations = live && state.role === 'admin'
  const [accessOpts, setAccessOpts] = useState<{ warehouses: AccessOption[]; units: AccessOption[] } | null>(null)
  useEffect(() => {
    if (!canAssignLocations || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getLocations(token)
      if (cancelled) return
      const loc = res.ok ? normalizeLocations(res.data) : null
      setAccessOpts({
        warehouses: (loc?.warehouses ?? [])
          .filter((w) => Number(w.id) > 0)
          .map((w) => ({ id: Number(w.id), label: w.name, sub: w.city || undefined })),
        units: (loc?.portable ?? [])
          .filter((u) => Number(u.id) > 0)
          .map((u) => ({ id: Number(u.id), label: u.tag || u.name, sub: [u.tag ? u.name : '', u.city].filter(Boolean).join(' · ') || undefined })),
      })
    })()
    return () => {
      cancelled = true
    }
  }, [canAssignLocations, token])
  const accessEditor = (role: RoleKey, value: LocationAccess, onChange: (a: LocationAccess) => void) =>
    // administrators always see everything, so the section is hidden for them
    canAssignLocations && role !== 'admin' ? (
      <LocationAccessEditor ar={ar} accent={accent} value={value} onChange={onChange} warehouses={accessOpts?.warehouses ?? []} units={accessOpts?.units ?? []} loading={!accessOpts} />
    ) : null

  const loading = live && phase === 'loading'
  const usingRemote = live && remote !== null

  // ---- dashboard widget visibility (admin toggles which home-screen widgets show) ----
  const [widgets, setWidgets] = useState<DashboardWidget[]>([])
  const [widgetsLoading, setWidgetsLoading] = useState(live)
  const [savingWidget, setSavingWidget] = useState('')
  useEffect(() => {
    if (!live || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getDashboardWidgets(token)
      if (cancelled) return
      const norm = res.ok ? normalizeWidgets(res.data) : null
      if (norm) setWidgets(norm)
      setWidgetsLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [live, token])

  // apply an enabled change to a group or a nested tile in local state
  // 'ready_to_fulfil' is intentionally hidden from the widget toggles
  const shownWidgets = widgets.filter((w) => w.key !== 'ready_to_fulfil')
  const applyWidget = (key: string, enabled: boolean, groupKey?: string) =>
    setWidgets((prev) =>
      prev.map((w) => {
        if (groupKey) return w.key === groupKey ? { ...w, tiles: w.tiles.map((tw) => (tw.key === key ? { ...tw, enabled } : tw)) } : w
        return w.key === key ? { ...w, enabled } : w
      }),
    )
  const toggleWidget = async (key: string, next: boolean, groupKey?: string) => {
    if (!token || savingWidget) return
    setSavingWidget(key)
    applyWidget(key, next, groupKey) // optimistic
    const res = await updateDashboardWidgets(token, { [key]: next })
    setSavingWidget('')
    if (!res.ok) {
      applyWidget(key, !next, groupKey) // revert
      p.toast(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }

  const userRows: UserRow[] = usingRemote
    ? remote!.map((u) => ({
        key: u.id || u.email,
        userId: Number(u.id) || 0,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        number: localNumber(u.mobile),
        role: u.role,
        roleLabel: u.role ? (ar ? ROLES[u.role].ar : ROLES[u.role].en) : u.positionLabel,
        status: u.status,
        initials: u.initials,
        access: u.access,
      }))
    : state.users.map((u) => ({
        key: u.id,
        userId: 0,
        name: ar ? u.nameAr : u.nameEn,
        email: u.email,
        mobile: '',
        number: '',
        role: u.role,
        roleLabel: ar ? ROLES[u.role].ar : ROLES[u.role].en,
        status: u.status,
        initials: u.initials,
        access: null,
      }))

  // ---- edit-user validation ----
  const eNameValid = state.eName.trim().length > 0
  const eEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.eEmail.trim())
  const eMobileValid = /^5\d{8}$/.test(state.eMobile)
  const eMobileShowError = state.eMobile.length > 0 && !eMobileValid
  const editValid = eNameValid && eEmailValid && eMobileValid

  // System settings panel is disabled for now — re-enable the commented block below to restore it.
  // const settings = [
  //   { label: ar ? 'تسجيل الدخول الموحّد عبر أودو' : 'Single sign-on via Odoo', desc: ar ? 'أودو كمزوّد للهوية' : 'Odoo as identity provider', on: true },
  //   { label: ar ? 'انتهاء الجلسة عند الخمول' : 'Session timeout on inactivity', desc: ar ? 'بعد 15 دقيقة' : 'After 15 minutes', on: true },
  //   { label: ar ? 'إشعارات البريد عند تغيّر الحالة' : 'Email on request status change', desc: ar ? 'يتطلب جاهزية البريد' : 'Requires mail pipeline', on: false },
  //   { label: ar ? 'فرض التفويض المزدوج للأصناف الحساسة' : 'Dual authorisation for sensitive items', desc: ar ? 'ختم السجل الملكي وما شابه' : 'Royal seal & equivalents', on: true },
  // ]

  // only an administrator can grant the Administrator position (the server refuses it with 403)
  const roleOptions = (Object.keys(ROLES) as RoleKey[])
    .filter((k) => k !== 'admin' || state.role === 'admin')
    .map((k) => ({ id: k, label: ar ? ROLES[k].ar : ROLES[k].en }))
  const inputStyle = { width: '100%', height: 42, border: '1px solid #E2E9EE', borderRadius: 9, padding: '0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' } as const

  // ---- add-user validation ----
  const nameValid = state.uName.trim().length > 0
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.uEmail.trim())
  const mobileValid = /^5\d{8}$/.test(state.uMobile) // Saudi mobile: 9 digits starting with 5
  const mobileShowError = state.uMobile.length > 0 && !mobileValid
  const formValid = nameValid && emailValid && mobileValid
  const savingUser = state.savingUser

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navSystem}</h1>
        <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>{t.systemSub}</p>
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 22px', borderBottom: '1px solid #EEF2F5', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{t.usersRoles}</span>
          {permissions.manageUsers && !state.addingUser && (
            <button
              onClick={p.startAddUser}
              style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 13, padding: '8px 14px', borderRadius: 9, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 }}
            >
              <IconPlus size={15} width={2.2} />
              {t.addUser}
            </button>
          )}
        </div>

        {permissions.manageUsers && state.addingUser && (
          <div style={{ padding: '16px 22px', borderBottom: '1px solid #EEF2F5', background: '#F4FBFE', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.fullName}</label>
              <input value={state.uName} onChange={(e) => p.patch({ uName: e.target.value })} placeholder={t.fullNamePlaceholder} style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.emailLabel}</label>
              <input value={state.uEmail} onChange={(e) => p.patch({ uEmail: e.target.value })} placeholder={t.emailPlaceholder} dir="ltr" style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.mobileLabel}</label>
              <div dir="ltr" style={{ display: 'flex', alignItems: 'stretch', border: `1px solid ${mobileShowError ? '#E0A6A6' : '#E2E9EE'}`, borderRadius: 9, overflow: 'hidden', background: '#fff' }}>
                <span style={{ display: 'flex', alignItems: 'center', padding: '0 10px', background: '#F1F5F7', color: '#5b7280', fontSize: 13.5, fontWeight: 600, borderInlineEnd: '1px solid #E2E9EE', whiteSpace: 'nowrap' }}>
                  🇸🇦 +966
                </span>
                <input
                  value={state.uMobile}
                  onChange={(e) => p.patch({ uMobile: e.target.value.replace(/\D/g, '').slice(0, 9) })}
                  placeholder="5XXXXXXXX"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={9}
                  style={{ flex: 1, minWidth: 0, height: 40, border: 'none', padding: '0 12px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' }}
                />
              </div>
              {mobileShowError && <div style={{ fontSize: 11, color: '#C23B3B', marginTop: 5 }}>{ar ? 'يبدأ بـ 5 ويتكوّن من 9 أرقام' : 'Starts with 5, 9 digits'}</div>}
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.roleLabel}</label>
              <select value={state.uRole} onChange={(e) => p.patch({ uRole: e.target.value as RoleKey })} style={{ ...inputStyle, cursor: 'pointer' }}>
                {roleOptions.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            {accessEditor(state.uRole, state.uAccess, (uAccess) => p.patch({ uAccess }))}
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={p.submitUser} disabled={!formValid || savingUser} style={{ flex: 1, border: 'none', background: !formValid || savingUser ? '#cfdbe2' : accent, color: !formValid || savingUser ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 13.5, padding: '11px', borderRadius: 9, cursor: !formValid || savingUser ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {savingUser && <Spinner size={14} />}
                {savingUser ? `${t.createUser}…` : t.createUser}
              </button>
              <button onClick={p.cancelAddUser} disabled={savingUser} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 13.5, padding: '11px 14px', borderRadius: 9, cursor: savingUser ? 'not-allowed' : 'pointer' }}>
                {t.cancel}
              </button>
            </div>
          </div>
        )}

        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '15px 22px', borderBottom: '1px solid #F2F5F7' }}>
                <span className="rp-skel" style={{ width: 38, height: 38, borderRadius: 9, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="rp-skel" style={{ display: 'block', height: 12, width: '40%', marginBottom: 7 }} />
                  <span className="rp-skel" style={{ display: 'block', height: 11, width: '55%' }} />
                </div>
                <span className="rp-skel" style={{ height: 20, width: 70, borderRadius: 999 }} />
              </div>
            ))
          : userRows.map((u) => {
              const rm = u.role ? ROLES[u.role] : null
              const tint = rm?.tint ?? '#E5EDF2'
              const color = rm?.color ?? '#3A6480'
              const active = u.status === 'active'
              const inactive = u.status === 'inactive'
              const statusLabel = active ? t.active : inactive ? t.inactive : t.invited
              const statusColor = active ? '#0F7A52' : inactive ? '#9aabb6' : '#A9690A'
              const canManage = permissions.manageUsers
              const toggling = state.togglingUserId === u.key

              // ---- inline edit form ----
              if (state.editingUserId === u.key) {
                return (
                  <div key={u.key} style={{ padding: '16px 22px', borderBottom: '1px solid #EEF2F5', background: '#F4FBFE', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, alignItems: 'end' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.fullName}</label>
                      <input value={state.eName} onChange={(e) => p.patch({ eName: e.target.value })} placeholder={t.fullNamePlaceholder} style={inputStyle} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.emailLabel}</label>
                      <input value={state.eEmail} onChange={(e) => p.patch({ eEmail: e.target.value })} placeholder={t.emailPlaceholder} dir="ltr" style={inputStyle} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.mobileLabel}</label>
                      <div dir="ltr" style={{ display: 'flex', alignItems: 'stretch', border: `1px solid ${eMobileShowError ? '#E0A6A6' : '#E2E9EE'}`, borderRadius: 9, overflow: 'hidden', background: '#fff' }}>
                        <span style={{ display: 'flex', alignItems: 'center', padding: '0 10px', background: '#F1F5F7', color: '#5b7280', fontSize: 13.5, fontWeight: 600, borderInlineEnd: '1px solid #E2E9EE', whiteSpace: 'nowrap' }}>🇸🇦 +966</span>
                        <input value={state.eMobile} onChange={(e) => p.patch({ eMobile: e.target.value.replace(/\D/g, '').slice(0, 9) })} placeholder="5XXXXXXXX" dir="ltr" inputMode="numeric" maxLength={9} style={{ flex: 1, minWidth: 0, height: 40, border: 'none', padding: '0 12px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' }} />
                      </div>
                      {eMobileShowError && <div style={{ fontSize: 11, color: '#C23B3B', marginTop: 5 }}>{ar ? 'يبدأ بـ 5 ويتكوّن من 9 أرقام' : 'Starts with 5, 9 digits'}</div>}
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.roleLabel}</label>
                      <select value={state.eRole} onChange={(e) => p.patch({ eRole: e.target.value as RoleKey })} style={{ ...inputStyle, cursor: 'pointer' }}>
                        {roleOptions.map((o) => (
                          <option key={o.id} value={o.id}>{o.label}</option>
                        ))}
                      </select>
                    </div>
                    {accessEditor(state.eRole, state.eAccess, (eAccess) => p.patch({ eAccess }))}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={p.submitEditUser} disabled={!editValid || savingUser} style={{ flex: 1, border: 'none', background: !editValid || savingUser ? '#cfdbe2' : accent, color: !editValid || savingUser ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 13.5, padding: '11px', borderRadius: 9, cursor: !editValid || savingUser ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        {savingUser && <Spinner size={14} />}
                        {savingUser ? `${t.saveChanges}…` : t.saveChanges}
                      </button>
                      <button onClick={p.cancelEditUser} disabled={savingUser} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 13.5, padding: '11px 14px', borderRadius: 9, cursor: savingUser ? 'not-allowed' : 'pointer' }}>
                        {t.cancel}
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <div key={u.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 22px', borderBottom: '1px solid #F2F5F7', opacity: inactive ? 0.62 : 1 }}>
                  <span style={{ width: 38, height: 38, borderRadius: 9, background: tint, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                    {u.initials}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a' }}>{u.name}</div>
                    <div style={{ fontSize: 12, color: '#7e93a0' }} dir="ltr">{u.email}</div>
                  </div>
                  {u.mobile && (
                    <span style={{ fontSize: 12.5, color: '#5b7280', whiteSpace: 'nowrap' }} dir="ltr">{u.mobile}</span>
                  )}
                  {u.access?.restricted && (
                    <span
                      title={ar ? 'مقيّد بالمواقع المخصّصة' : 'Restricted to assigned locations'}
                      style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: '#FBF4E4', color: '#A9690A', whiteSpace: 'nowrap' }}
                    >
                      {ar
                        ? `مقيّد · ${u.access.warehouseIds.length} مستودع · ${u.access.portableIds.length} وحدة`
                        : `Limited · ${u.access.warehouseIds.length} warehouse${u.access.warehouseIds.length === 1 ? '' : 's'} · ${u.access.portableIds.length} unit${u.access.portableIds.length === 1 ? '' : 's'}`}
                    </span>
                  )}
                  <span style={{ fontSize: 12, fontWeight: 600, padding: '5px 12px', borderRadius: 999, background: tint, color }}>
                    {u.roleLabel || '—'}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: statusColor, minWidth: 56, textAlign: 'end' }}>
                    {statusLabel}
                  </span>
                  {canManage && (
                    <>
                      <button
                        onClick={() => p.startEditUser({ key: u.key, userId: u.userId, name: u.name, email: u.email, number: u.number, role: u.role ?? 'officer', access: u.access })}
                        style={{ border: '1px solid #E2E9EE', background: '#fff', color: '#3c5666', fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 8, cursor: 'pointer' }}
                      >
                        {t.editUser}
                      </button>
                      <button
                        onClick={() => p.toggleUserActive(u.key, u.userId, !active)}
                        disabled={toggling}
                        title={active ? t.inactive : t.active}
                        aria-label={active ? t.inactive : t.active}
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: toggling ? 'wait' : 'pointer', opacity: toggling ? 0.5 : 1, flexShrink: 0 }}
                      >
                        <span style={{ display: 'block', width: 40, height: 23, borderRadius: 999, background: active ? accent : '#cdd9e0', position: 'relative', transition: 'background .15s' }}>
                          <span style={{ position: 'absolute', top: 3, width: 17, height: 17, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', ...(active ? (ar ? { right: 3 } : { left: 20 }) : ar ? { right: 20 } : { left: 3 }) }} />
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )
            })}
      </div>

      {live && permissions.manageUsers && (
        <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden', marginBottom: 18 }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid #EEF2F5' }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{ar ? 'أدوات الشاشة الرئيسية' : 'Dashboard widgets'}</div>
            <div style={{ fontSize: 12.5, color: '#7e93a0', marginTop: 3 }}>{ar ? 'تحكّم بما يظهر في الصفحة الرئيسية.' : 'Control which widgets appear on the home screen.'}</div>
          </div>
          {widgetsLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 22px', borderBottom: '1px solid #F2F5F7' }}>
                <span className="rp-skel" style={{ height: 12, width: '35%' }} />
                <span className="rp-skel" style={{ height: 23, width: 40, borderRadius: 999 }} />
              </div>
            ))
          ) : shownWidgets.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#9aabb6', fontSize: 13 }}>{t.noData}</div>
          ) : (
            shownWidgets.map((w) => (
              <div key={w.key}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 22px', borderBottom: '1px solid #F2F5F7' }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a' }}>{w.label}</span>
                  <Toggle on={w.enabled} disabled={savingWidget === w.key} onClick={() => toggleWidget(w.key, !w.enabled)} ar={ar} accent={accent} />
                </div>
                {w.tiles.map((tw) => (
                  <div key={tw.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '11px 22px 11px 40px', borderBottom: '1px solid #F6F8FA', background: '#FBFCFD', opacity: w.enabled ? 1 : 0.5 }}>
                    <span style={{ fontSize: 13, color: '#5b7280' }}>{tw.label}</span>
                    <Toggle on={tw.enabled && w.enabled} disabled={!w.enabled || savingWidget === tw.key} onClick={() => toggleWidget(tw.key, !tw.enabled, w.key)} ar={ar} accent={accent} />
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {/* <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, padding: 22 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 16 }}>{t.systemSettings}</div>
        {settings.map((st) => (
          <div key={st.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid #F2F5F7', gap: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a' }}>{st.label}</div>
              <div style={{ fontSize: 12.5, color: '#7e93a0', marginTop: 2 }}>{st.desc}</div>
            </div>
            <span style={{ width: 44, height: 26, borderRadius: 999, background: st.on ? accent : '#dde6eb', position: 'relative', flexShrink: 0 }}>
              <span
                style={{
                  position: 'absolute', top: 3, width: 20, height: 20, borderRadius: '50%', background: '#fff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  ...(st.on ? (ar ? { right: 3 } : { left: 21 }) : ar ? { right: 21 } : { left: 3 }),
                }}
              />
            </span>
          </div>
        ))}
      </div> */}
    </div>
  )
}

function Toggle({ on, disabled, onClick, ar, accent }: { on: boolean; disabled?: boolean; onClick: () => void; ar: boolean; accent: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{ border: 'none', background: 'transparent', padding: 0, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, flexShrink: 0 }}
    >
      <span style={{ display: 'block', width: 40, height: 23, borderRadius: 999, background: on ? accent : '#cdd9e0', position: 'relative', transition: 'background .15s' }}>
        <span style={{ position: 'absolute', top: 3, width: 17, height: 17, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', ...(on ? (ar ? { right: 3 } : { left: 20 }) : ar ? { right: 20 } : { left: 3 }) }} />
      </span>
    </button>
  )
}
