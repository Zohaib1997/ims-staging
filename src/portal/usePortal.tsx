import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  ACCENT,
  ACCENT_DARK,
  BASE_LOCS,
  BASE_SITES,
  CATAR,
  CATCOLOR,
  DICT,
  MON,
  PORTABLE,
  REQSTATUS,
  ROLES,
  SEED_AUDIT,
  SEED_ITEMS,
  SEED_NOTIFS,
  SEED_REQUESTS,
  SEED_USERS,
  STATUS,
  type AuditKind,
  type Batch,
  type FlowKey,
  type Item,
  type Lang,
  type LocMeta,
  type LocType,
  type PortalRequest,
  type PortalUser,
  type RequestType,
  type RoleKey,
  type Screen,
  type Site,
} from './data'
import { useViewport } from './useViewport'
import { accessBody, API_ENABLED, createUser, hasNoLocations, mapRole, normalizeAccess, OPEN_ACCESS, positionFromRole, requestLoginOtp, setActiveCompany, setApiLang, setUserActive, updateUser, verifyLoginOtp, type LocationAccess } from './api'

type AddLevel = 'site' | 'zone' | 'shelf' | null

export interface PortalState {
  screen: Screen
  loginStep: 'role' | 'email' | 'otp' | 'company'
  // verified login waiting on a company choice (user belongs to more than one)
  pendingLogin: { role: RoleKey; session: NonNullable<PortalState['session']>; companies: { id: number; name: string }[] } | null
  pendingRole: RoleKey | null
  loginEmail: string
  emailError: boolean
  authLoading: boolean
  loginError: string
  session: {
    token: string
    name: string
    email: string
    position: string
    company?: string
    companyId?: number
    companies?: { id: number; name: string }[] // all companies the user can switch between
    expiresAt?: string // backend session expiry — a saved session past this isn't restored
    access?: LocationAccess // the user's location access (login, refreshed by every dashboard load)
  } | null
  otpDigits: string[]
  otpCode: string
  otpError: boolean
  otpResendLeft: number
  role: RoleKey
  lang: Lang
  query: string
  statusFilter: string
  locFilter: string
  storageFilter: string
  cityFilter: string
  unitFilter: string // portable-unit reference to narrow the catalog to (from Locations → View inventory)
  flowStatusPreset: string | null // one-shot status filter applied when a flow screen mounts
  extraLocs: Record<string, LocMeta>
  extraSites: Site[]
  extraZones: { siteId: string; zone: string }[]
  add: { level: AddLevel; siteId: string | null; zoneKey: string | null }
  addVal: string
  addType: LocType
  selectedItemId: string | null
  itemRemote: boolean
  notifOpen: boolean
  roleMenuOpen: boolean
  requestModalOpen: boolean
  modalFlow: FlowKey | null
  reqReason: string
  reqItem: string
  reqDest: string
  reqQty: string
  reqName: string
  reqMode: 'new' | 'existing'
  reqStorage: 'warehouse' | 'portable'
  reqDesc: string
  reqExpiry: string
  reqDate: string
  reqImages: string[]
  reqCat: string
  reqFromLoc: string
  reqToLoc: string
  reqFromCity: string
  reqToCity: string
  writeOffOpen: boolean
  writeOffItemId: string | null
  writeOffQty: string
  writeOffReason: string
  addingUser: boolean
  savingUser: boolean
  uName: string
  uEmail: string
  uMobile: string
  uRole: RoleKey
  uAccess: LocationAccess
  editingUserId: string | null
  eUserId: number
  eName: string
  eEmail: string
  eMobile: string
  eRole: RoleKey
  eAccess: LocationAccess
  togglingUserId: string | null
  toast: string | null
  counter: number
  dataNonce: number
  items: Item[]
  requests: PortalRequest[]
  audit: typeof SEED_AUDIT
  notifs: typeof SEED_NOTIFS
  users: PortalUser[]
}

const TYPE_BY_FLOW: Record<FlowKey, RequestType> = {
  inbound: 'store',
  outbound: 'retrieve',
  transfers: 'transfer',
}
export const FLOW_BY_TYPE: Record<RequestType, FlowKey> = {
  store: 'inbound',
  retrieve: 'outbound',
  transfer: 'transfers',
}

const FNB = 'Food & Beverages'

// ---- signed-in session survives a page refresh ------------------------------
const AUTH_KEY = 'wk-ims-auth'
type SavedAuth = Pick<PortalState, 'session' | 'role' | 'screen' | 'selectedItemId' | 'itemRemote' | 'lang'>

function loadAuth(): SavedAuth | null {
  if (!API_ENABLED) return null
  try {
    const saved = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null') as SavedAuth | null
    if (!saved?.session?.token) return null
    // backend sends e.g. "2026-12-17T11:50:46" (UTC, no zone) — drop the session once it's past
    const exp = saved.session.expiresAt
    if (exp && new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(exp) ? exp : `${exp}Z`).getTime() <= Date.now()) {
      localStorage.removeItem(AUTH_KEY)
      return null
    }
    return saved
  } catch {
    return null
  }
}
function saveAuth(a: SavedAuth | null) {
  try {
    if (a?.session) localStorage.setItem(AUTH_KEY, JSON.stringify(a))
    else localStorage.removeItem(AUTH_KEY)
  } catch {
    // storage blocked (private mode etc.) — the app still works, just without restore
  }
}

function initialState(defaultLang: Lang): PortalState {
  const base = freshState(defaultLang)
  const saved = loadAuth()
  if (!saved) return base
  setActiveCompany(saved.session?.companyId ?? null) // API calls are scoped to the restored company
  return {
    ...base,
    session: saved.session,
    role: saved.role,
    lang: saved.lang || base.lang,
    screen: !saved.screen || saved.screen === 'login' ? 'dashboard' : saved.screen,
    selectedItemId: saved.selectedItemId,
    itemRemote: saved.itemRemote,
  }
}

function freshState(defaultLang: Lang): PortalState {
  return {
    screen: 'login',
    // with a real backend the role is derived from the user's account at verify time,
    // so we skip role selection and go straight to email; demo keeps the role picker.
    loginStep: API_ENABLED ? 'email' : 'role',
    pendingLogin: null,
    pendingRole: null,
    loginEmail: '',
    emailError: false,
    authLoading: false,
    loginError: '',
    session: null,
    otpDigits: ['', '', '', '', '', ''],
    otpCode: '',
    otpError: false,
    otpResendLeft: 0,
    role: 'officer',
    lang: defaultLang,
    query: '',
    statusFilter: 'all',
    locFilter: 'all',
    storageFilter: 'all',
    cityFilter: 'all',
    unitFilter: '',
    flowStatusPreset: null,
    extraLocs: {},
    extraSites: [],
    extraZones: [],
    add: { level: null, siteId: null, zoneKey: null },
    addVal: '',
    addType: 'dry',
    selectedItemId: null,
    itemRemote: false,
    notifOpen: false,
    roleMenuOpen: false,
    requestModalOpen: false,
    modalFlow: null,
    reqReason: '',
    reqItem: 'RP-1042',
    reqDest: 'loc-a01',
    reqQty: '1',
    reqName: '',
    reqMode: 'new',
    reqStorage: 'warehouse',
    reqDesc: '',
    reqExpiry: '',
    reqDate: '',
    reqImages: [],
    reqCat: 'Gifts of State',
    reqFromLoc: 'loc-av1',
    reqToLoc: 'loc-j01',
    reqFromCity: 'Riyadh',
    reqToCity: 'Riyadh',
    writeOffOpen: false,
    writeOffItemId: null,
    writeOffQty: '1',
    writeOffReason: '',
    addingUser: false,
    savingUser: false,
    uName: '',
    uEmail: '',
    uMobile: '',
    uRole: 'officer',
    uAccess: OPEN_ACCESS,
    editingUserId: null,
    eUserId: 0,
    eName: '',
    eEmail: '',
    eMobile: '',
    eRole: 'officer',
    eAccess: OPEN_ACCESS,
    togglingUserId: null,
    toast: null,
    counter: 1054,
    dataNonce: 0,
    // the sample dataset is for demo mode only — with a real backend it must never show
    // (not even when a request fails), so live mode starts empty
    items: API_ENABLED ? [] : SEED_ITEMS,
    requests: API_ENABLED ? [] : SEED_REQUESTS,
    audit: API_ENABLED ? [] : SEED_AUDIT,
    notifs: API_ENABLED ? [] : SEED_NOTIFS,
    users: API_ENABLED ? [] : SEED_USERS,
  }
}

type Patch = Partial<PortalState> | ((s: PortalState) => Partial<PortalState>)

const sumBatches = (batches?: Batch[]) => (batches || []).reduce((a, b) => a + (b.qty || 0), 0)

const todayISO = () => new Date().toISOString().slice(0, 10)
// "2026-06-23" → "23 Jun 2026"
const fmtISO = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  return `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}`
}

// Consume `amount` units from batches, earliest expiry first (FEFO).
function fefoConsume(batches: Batch[], amount: number): Batch[] {
  const sorted = batches.slice().sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'))
  let left = amount
  const out: Batch[] = []
  for (const b of sorted) {
    if (left <= 0) { out.push(b); continue }
    if (b.qty <= left) { left -= b.qty }
    else { out.push({ ...b, qty: b.qty - left }); left = 0 }
  }
  return out
}

export function usePortalState(defaultLang: Lang = 'en') {
  const [state, setRaw] = useState<PortalState>(() => initialState(defaultLang))
  const otpTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const viewport = useViewport()

  const patch = useCallback((u: Patch) => {
    setRaw((s) => ({ ...s, ...(typeof u === 'function' ? u(s) : u) }))
  }, [])

  const ar = state.lang === 'ar'
  // backend messages / labels follow the UI language. Set during render, not in an effect:
  // child effects run first and their requests must already carry it.
  setApiLang(ar ? 'ar' : 'en')

  // keep the signed-in session + current page in storage so a refresh lands back here
  useEffect(() => {
    saveAuth(
      state.session && state.screen !== 'login'
        ? { session: state.session, role: state.role, screen: state.screen, selectedItemId: state.selectedItemId, itemRemote: state.itemRemote, lang: state.lang }
        : null,
    )
  }, [state.session, state.role, state.screen, state.selectedItemId, state.itemRemote, state.lang])

  // ---- locations: base + user-created -------------------------------------
  // demo locations only in demo mode (live mode reads them from the backend)
  const locs = useMemo(() => ({ ...(API_ENABLED ? {} : BASE_LOCS), ...state.extraLocs }), [state.extraLocs])
  const sites = useMemo(() => [...(API_ENABLED ? [] : BASE_SITES), ...state.extraSites], [state.extraSites])

  const isPortable = useCallback((locId?: string | null) => !!(locId && PORTABLE[locId]), [])

  const now = useCallback(() => {
    const d = new Date()
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return `${d.getDate()} ${MON[d.getMonth()]}, ${hh}:${mm}`
  }, [])

  const newLotCode = () => `LOT-${Math.floor(1000 + Math.random() * 9000)}`

  const toast = useCallback(
    (msg: string) => {
      patch({ toast: msg })
      if (toastTimer.current) clearTimeout(toastTimer.current)
      toastTimer.current = setTimeout(() => patch({ toast: null }), 3200)
    },
    [patch],
  )

  const go = useCallback(
    (screen: Screen) => patch({ screen, notifOpen: false, roleMenuOpen: false }),
    [patch],
  )

  const toggleLang = useCallback(
    () => patch((s) => ({ lang: s.lang === 'ar' ? 'en' : 'ar' })),
    [patch],
  )

  // ---- login --------------------------------------------------------------
  const startOtpTimer = useCallback(() => {
    if (otpTimer.current) clearInterval(otpTimer.current)
    otpTimer.current = setInterval(() => {
      setRaw((s) => {
        if (s.otpResendLeft <= 1) {
          if (otpTimer.current) clearInterval(otpTimer.current)
          return { ...s, otpResendLeft: 0 }
        }
        return { ...s, otpResendLeft: s.otpResendLeft - 1 }
      })
    }, 1000)
  }, [])

  const focusSel = (sel: string) => {
    setTimeout(() => document.querySelector<HTMLInputElement>(sel)?.focus(), 60)
  }

  const defaultEmail = (role: RoleKey) =>
    `${ROLES[role].userEn.toLowerCase().replace(/ /g, '.')}@rp.gov.sa`

  const enter = useCallback(
    (role: RoleKey) => {
      // demo prefills a sample address; with a real backend the user types their own
      patch({ pendingRole: role, loginStep: 'email', loginEmail: API_ENABLED ? '' : defaultEmail(role), emailError: false, loginError: '' })
      focusSel('input[data-login-email]')
    },
    [patch],
  )

  const setLoginEmail = useCallback((v: string) => patch({ loginEmail: v, emailError: false, loginError: '' }), [patch])

  const submitEmail = useCallback(async () => {
    const email = state.loginEmail.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      patch({ emailError: true })
      return
    }
    if (API_ENABLED) {
      patch({ authLoading: true, emailError: false, loginError: '' })
      const res = await requestLoginOtp(email)
      if (!res.ok) {
        patch({ authLoading: false, emailError: true, loginError: res.error || (ar ? 'تعذّر إرسال الرمز' : 'Could not send code') })
        return
      }
      // staging returns the code in the body — surface it as a hint
      patch({ authLoading: false, loginStep: 'otp', otpDigits: ['', '', '', '', '', ''], otpCode: res.data?.otp ?? '', otpError: false, otpResendLeft: 30, loginError: '' })
      startOtpTimer()
      focusSel('input[data-otp="0"]')
      return
    }
    // demo: generate a code locally
    const code = String(Math.floor(100000 + Math.random() * 900000))
    patch({ loginStep: 'otp', otpDigits: ['', '', '', '', '', ''], otpCode: code, otpError: false, otpResendLeft: 30 })
    startOtpTimer()
    focusSel('input[data-otp="0"]')
  }, [ar, patch, startOtpTimer, state.loginEmail])

  const resendOtp = useCallback(async () => {
    if (API_ENABLED) {
      patch({ authLoading: true, loginError: '' })
      const res = await requestLoginOtp(state.loginEmail.trim())
      patch({ authLoading: false, otpDigits: ['', '', '', '', '', ''], otpCode: res.ok ? res.data?.otp ?? '' : '', otpError: false, otpResendLeft: 30, loginError: res.ok ? '' : res.error || '' })
      startOtpTimer()
      if (res.ok) toast(ar ? 'تم إرسال رمز جديد' : 'New code sent')
      focusSel('input[data-otp="0"]')
      return
    }
    const code = String(Math.floor(100000 + Math.random() * 900000))
    patch({ otpCode: code, otpDigits: ['', '', '', '', '', ''], otpError: false, otpResendLeft: 30 })
    startOtpTimer()
    toast(ar ? 'تم إرسال رمز جديد' : 'New code sent')
    focusSel('input[data-otp="0"]')
  }, [ar, patch, startOtpTimer, state.loginEmail, toast])

  // fill the boxes from a pasted / autofilled code — a full 6-digit code always starts at box 1
  const pasteOtp = useCallback(
    (idx: number, text: string) => {
      const digits = (text || '').replace(/[^0-9]/g, '')
      if (!digits) return
      const start = digits.length >= 6 ? 0 : idx
      const chunk = digits.slice(0, 6 - start).split('')
      patch((s) => {
        const arr = s.otpDigits.slice()
        chunk.forEach((d, i) => (arr[start + i] = d))
        return { otpDigits: arr, otpError: false }
      })
      const next = Math.min(start + chunk.length, 5)
      document.querySelector<HTMLInputElement>(`input[data-otp="${next}"]`)?.focus()
    },
    [patch],
  )

  const setOtpDigit = useCallback(
    (idx: number, val: string) => {
      const all = (val || '').replace(/[^0-9]/g, '')
      // the browser / phone filled the whole code into one box (one-time-code autofill)
      if (all.length >= 6) return pasteOtp(idx, all)
      const d = all.slice(-1)
      patch((s) => {
        const arr = s.otpDigits.slice()
        arr[idx] = d
        return { otpDigits: arr, otpError: false }
      })
      if (d && idx < 5) document.querySelector<HTMLInputElement>(`input[data-otp="${idx + 1}"]`)?.focus()
    },
    [patch, pasteOtp],
  )

  const otpKeyDown = useCallback(
    (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace' && !state.otpDigits[idx] && idx > 0) {
        document.querySelector<HTMLInputElement>(`input[data-otp="${idx - 1}"]`)?.focus()
      }
    },
    [state.otpDigits],
  )

  const verifyOtp = useCallback(async () => {
    const entered = state.otpDigits.join('')
    if (entered.length < 6) return
    const fallbackRole = (state.pendingRole as RoleKey) || state.role
    if (API_ENABLED) {
      patch({ authLoading: true, otpError: false, loginError: '' })
      const res = await verifyLoginOtp(state.loginEmail.trim(), entered)
      if (!res.ok) {
        patch({ authLoading: false, otpError: true, loginError: res.error || (ar ? 'رمز غير صحيح' : 'Incorrect code') })
        return
      }
      if (otpTimer.current) clearInterval(otpTimer.current)
      const role = mapRole(res.data) || fallbackRole
      const d = res.data
      const companies = d?.companies ?? []
      // more than one company → let the user pick before entering the app
      if (d && companies.length > 1) {
        const session = { token: d.session_token, name: d.name, email: d.email, position: d.position_label || d.position, companies, expiresAt: d.expires_at, access: normalizeAccess(d.location_access) ?? undefined }
        patch({ pendingLogin: { role, session, companies }, loginStep: 'company', authLoading: false, loginError: '' })
        return
      }
      // one (or no listed) company → use it straight away
      const only = companies[0]
      const companyId = only?.id ?? d?.company_id
      setActiveCompany(companyId ?? null)
      const session = d
        ? { token: d.session_token, name: d.name, email: d.email, position: d.position_label || d.position, company: only?.name ?? d.company_name, companyId, companies, expiresAt: d.expires_at, access: normalizeAccess(d.location_access) ?? undefined }
        : null
      patch({ role, session, screen: 'dashboard', loginStep: 'email', pendingRole: null, authLoading: false, loginError: '' })
      return
    }
    if (entered !== state.otpCode) {
      patch({ otpError: true })
      return
    }
    if (otpTimer.current) clearInterval(otpTimer.current)
    patch({ role: fallbackRole, screen: 'dashboard', loginStep: 'role', pendingRole: null })
  }, [ar, patch, state.loginEmail, state.otpCode, state.otpDigits, state.pendingRole, state.role])

  const selectCompany = useCallback(
    (id: number) => {
      const pl = state.pendingLogin
      const company = pl?.companies.find((c) => c.id === id)
      if (!pl || !company) return
      setActiveCompany(company.id)
      patch({
        role: pl.role,
        session: { ...pl.session, company: company.name, companyId: company.id },
        pendingLogin: null,
        screen: 'dashboard',
        loginStep: 'email',
        pendingRole: null,
      })
    },
    [patch, state.pendingLogin],
  )

  // switch company while signed in — back to the dashboard with filters cleared;
  // the app shell is keyed on companyId so every screen refetches for the new company
  const switchCompany = useCallback(
    (id: number) => {
      const s = state.session
      const company = s?.companies?.find((c) => c.id === id)
      if (!s || !company || s.companyId === id) return patch({ roleMenuOpen: false })
      setActiveCompany(company.id)
      patch({
        session: { ...s, company: company.name, companyId: company.id },
        screen: 'dashboard',
        roleMenuOpen: false,
        notifOpen: false,
        query: '',
        statusFilter: 'all',
        locFilter: 'all',
        storageFilter: 'all',
        cityFilter: 'all',
        unitFilter: '',
      })
    },
    [patch, state.session],
  )

  const backToRole = useCallback(() => {
    if (otpTimer.current) clearInterval(otpTimer.current)
    patch({ loginStep: 'role', otpError: false, emailError: false })
  }, [patch])

  const backToEmail = useCallback(() => {
    if (otpTimer.current) clearInterval(otpTimer.current)
    patch({ loginStep: 'email', otpError: false, pendingLogin: null })
  }, [patch])

  const logout = useCallback(() => {
    if (otpTimer.current) clearInterval(otpTimer.current)
    setActiveCompany(null)
    patch({ screen: 'login', loginStep: API_ENABLED ? 'email' : 'role', pendingRole: null, pendingLogin: null, roleMenuOpen: false, notifOpen: false, session: null, loginEmail: '' })
  }, [patch])

  const setRole = useCallback(
    (role: RoleKey) => patch({ role, screen: 'dashboard', roleMenuOpen: false, notifOpen: false }),
    [patch],
  )

  const openItem = useCallback(
    (id: string, remote = false) => patch({ screen: 'item', selectedItemId: id, itemRemote: remote, notifOpen: false, roleMenuOpen: false }),
    [patch],
  )

  const itemsAt = useCallback(
    (locId: string) => state.items.filter((i) => i.loc === locId && (i.qty == null || i.qty > 0)),
    [state.items],
  )

  const addImages = useCallback(
    (fileList: FileList | null) => {
      const files = Array.from(fileList || []).slice(0, 5)
      files.forEach((file) => {
        const reader = new FileReader()
        reader.onload = (ev) => patch((s) => ({ reqImages: [...s.reqImages, ev.target?.result as string].slice(0, 6) }))
        reader.readAsDataURL(file)
      })
    },
    [patch],
  )

  const removeImage = useCallback(
    (idx: number) => patch((s) => ({ reqImages: s.reqImages.filter((_, i) => i !== idx) })),
    [patch],
  )

  // ---- audit / notify -----------------------------------------------------
  const logAudit = useCallback(
    (kind: AuditKind, en: string, arText: string, itemId: string | null) => {
      const r = ROLES[state.role]
      const entry = {
        id: Date.now() + Math.random(),
        time: now(),
        actor: ar ? r.userAr : r.userEn,
        role: state.role,
        kind,
        en,
        ar: arText,
        itemId,
      }
      patch((s) => ({ audit: [entry, ...s.audit] }))
    },
    [ar, now, patch, state.role],
  )

  const notify = useCallback(
    (textEn: string, textAr: string, kind: string) => {
      patch((s) => ({
        notifs: [{ id: Date.now(), textEn, textAr, time: now(), read: false, kind, role: 'officer' as RoleKey }, ...s.notifs],
      }))
    },
    [now, patch],
  )

  // ---- location naming helpers --------------------------------------------
  const unitName = useCallback(
    (locId?: string | null) => {
      if (locId && PORTABLE[locId]) return PORTABLE[locId].tag
      const m = locId ? locs[locId] : null
      if (!m) return '—'
      return ar ? m.unitAr : m.unit
    },
    [ar, locs],
  )

  const cityKeyOf = useCallback(
    (locId?: string | null) => {
      if (locId && PORTABLE[locId]) return PORTABLE[locId].cityEn
      const m = locId ? locs[locId] : null
      const site = m ? sites.find((x) => x.id === m.siteId) : undefined
      return site ? site.cityEn : ''
    },
    [locs, sites],
  )

  // ---- add location (admin) -----------------------------------------------
  const startAdd = useCallback(
    (level: AddLevel, siteId?: string | null, zoneKey?: string | null) =>
      patch({ add: { level, siteId: siteId || null, zoneKey: zoneKey || null }, addVal: '', addType: 'dry' }),
    [patch],
  )
  const cancelAdd = useCallback(
    () => patch({ add: { level: null, siteId: null, zoneKey: null }, addVal: '' }),
    [patch],
  )
  const setAddVal = useCallback((v: string) => patch({ addVal: v }), [patch])
  const setAddType = useCallback((tp: LocType) => patch({ addType: tp }), [patch])

  const commitAdd = useCallback(() => {
    const s = state
    const val = (s.addVal || '').trim()
    if (!val) return
    const a = s.add
    if (a.level === 'site') {
      const siteId = `site-${Date.now()}`
      patch({
        extraSites: [...s.extraSites, { id: siteId, en: val, ar: val, metaEn: 'Custom site', metaAr: 'موقع مخصص', cityEn: 'Riyadh', cityAr: 'الرياض' }],
        add: { level: null, siteId: null, zoneKey: null },
        addVal: '',
      })
      toast(ar ? 'تمت إضافة الموقع' : 'Site added')
    } else if (a.level === 'zone') {
      patch({
        extraZones: [...s.extraZones, { siteId: a.siteId as string, zone: val }],
        add: { level: null, siteId: null, zoneKey: null },
        addVal: '',
      })
      toast(ar ? 'تمت إضافة المنطقة' : 'Zone added')
    } else if (a.level === 'shelf') {
      const locId = `loc-${Date.now()}`
      patch({
        extraLocs: {
          ...s.extraLocs,
          [locId]: { siteId: a.siteId as string, zone: a.zoneKey as string, zoneAr: a.zoneKey as string, unit: val, unitAr: val, type: s.addType },
        },
        add: { level: null, siteId: null, zoneKey: null },
        addVal: '',
      })
      const typeLabel = s.addType === 'temp' ? 'Temperature controlled' : 'Dry'
      logAudit('movement', `Location created · ${val} (${a.zoneKey} · ${typeLabel})`, `تم إنشاء موقع · ${val}`, null)
      toast(ar ? 'تمت إضافة الرف' : 'Shelf added')
    }
  }, [ar, logAudit, patch, state, toast])

  // ---- request modal ------------------------------------------------------
  const openFlowRequest = useCallback(
    (flow: FlowKey) => {
      const upd: Partial<PortalState> = {
        requestModalOpen: true,
        modalFlow: flow,
        reqReason: '',
        reqName: '',
        reqQty: '1',
        reqDate: todayISO(),
        selectedItemId: null,
      }
      if (flow === 'inbound') {
        upd.reqDest = 'loc-av1'
        upd.reqFromCity = cityKeyOf('loc-av1')
        upd.reqCat = 'Gifts of State'
        upd.reqMode = 'new'
        upd.reqStorage = 'warehouse'
        upd.reqDesc = ''
        upd.reqExpiry = ''
        upd.reqImages = []
        upd.reqItem = state.items[0]?.id ?? ''
      }
      if (flow === 'outbound') {
        const loc = Object.keys(locs).find((k) => itemsAt(k).length > 0) || 'loc-av1'
        upd.reqFromLoc = loc
        upd.reqFromCity = cityKeyOf(loc)
        upd.reqItem = itemsAt(loc)[0]?.id ?? ''
      }
      if (flow === 'transfers') {
        const loc = Object.keys(locs).find((k) => itemsAt(k).length > 0) || 'loc-av1'
        upd.reqFromLoc = loc
        upd.reqItem = itemsAt(loc)[0]?.id ?? ''
        const toLoc = Object.keys(locs).find((k) => k !== loc) || 'loc-j01'
        upd.reqToLoc = toLoc
        upd.reqFromCity = cityKeyOf(loc)
        upd.reqToCity = cityKeyOf(toLoc)
      }
      patch(upd)
    },
    [cityKeyOf, itemsAt, locs, patch, state.items],
  )

  const closeRequestModal = useCallback(() => patch({ requestModalOpen: false, modalFlow: null }), [patch])

  const submitRequest = useCallback(() => {
    const s = state
    const flow = s.modalFlow
    const n = s.counter + 1
    const id = `REQ-${n}`
    const qty = Math.max(1, parseInt(s.reqQty, 10) || 1)
    let req: PortalRequest
    let enAct: string
    let arAct: string
    let itemId: string | null = null

    if (flow === 'inbound') {
      if (s.reqMode === 'existing') {
        const it = s.items.find((i) => i.id === s.reqItem)
        if (!it) return
        itemId = it.id
        req = { id, type: 'store', itemId: it.id, qty, toLoc: s.reqDest, expiry: it.cat === FNB ? s.reqExpiry : null, role: s.role, status: 'pending', createdAt: now() }
        enAct = `Check-in requested · ${it.nameEn} ×${qty} (restock)`
        arAct = `طلب استلام · ${it.nameAr} ×${qty} (إعادة تخزين)`
      } else {
        const name = (s.reqName || '').trim()
        if (!name) return
        req = {
          id, type: 'store', itemId: null, qty, toLoc: s.reqDest,
          newProduct: { nameEn: name, nameAr: name, cat: s.reqCat, desc: (s.reqDesc || '').trim(), images: s.reqImages.slice(), expiry: s.reqCat === FNB ? s.reqExpiry : null },
          role: s.role, status: 'pending', createdAt: now(),
        }
        enAct = `Check-in requested · ${name} ×${qty}`
        arAct = `طلب استلام · ${name} ×${qty}`
      }
    } else if (flow === 'outbound') {
      const it = s.items.find((i) => i.id === s.reqItem)
      if (!it) return
      if (qty > (it.qty != null ? it.qty : 1)) return
      itemId = it.id
      req = { id, type: 'retrieve', itemId: it.id, qty, fromLoc: it.loc, role: s.role, status: 'pending', createdAt: now() }
      enAct = `Check-out requested · ${it.nameEn} ×${qty}`
      arAct = `طلب تسليم · ${it.nameAr} ×${qty}`
    } else if (flow === 'transfers') {
      const it = s.items.find((i) => i.id === s.reqItem)
      if (!it) return
      if (qty > (it.qty != null ? it.qty : 1)) return
      itemId = it.id
      req = { id, type: 'transfer', itemId: it.id, qty, fromLoc: s.reqFromLoc, toLoc: s.reqToLoc, role: s.role, status: 'pending', createdAt: now() }
      const route = `${unitName(s.reqFromLoc)} → ${unitName(s.reqToLoc)}`
      enAct = `Transfer requested · ${it.nameEn} (${route})`
      arAct = `طلب تحويل · ${it.nameAr}`
    } else {
      const it = s.items.find((i) => i.id === s.selectedItemId)
      if (!it) return
      itemId = it.id
      req = { id, type: 'retrieve', itemId: it.id, qty, fromLoc: it.loc, role: s.role, status: 'pending', createdAt: now() }
      enAct = `Check-out requested · ${it.nameEn} ×${qty}`
      arAct = `طلب تسليم · ${it.nameAr} ×${qty}`
    }

    req.txnDate = s.reqDate ? fmtISO(s.reqDate) : now().split(',')[0]
    const screenByType: Record<RequestType, Screen> = { store: 'inbound', retrieve: 'outbound', transfer: 'transfers' }
    const finalReq = req
    patch((st) => ({
      requests: [finalReq, ...st.requests],
      counter: n,
      requestModalOpen: false,
      modalFlow: null,
      reqReason: '',
      reqName: '',
      reqDesc: '',
      reqExpiry: '',
      reqImages: [],
      reqQty: '1',
      screen: screenByType[finalReq.type],
    }))
    logAudit('request', enAct, arAct, itemId)
    toast(ar ? `تم رفع الطلب ${id}` : `Request ${id} raised`)
  }, [ar, logAudit, now, patch, state, toast, unitName])

  const approveReq = useCallback(
    (id: string) => {
      const req = state.requests.find((r) => r.id === id)
      if (!req) return
      const it = state.items.find((i) => i.id === req.itemId)
      patch((s) => ({ requests: s.requests.map((r) => (r.id === id ? { ...r, status: 'approved' } : r)) }))
      logAudit('approval', `Request ${id} approved · ${it ? it.nameEn : ''}`, `اعتماد الطلب ${id} · ${it ? it.nameAr : ''}`, req.itemId)
      notify(`Your request ${id} was approved`, `تم اعتماد طلبك ${id}`, 'approved')
      toast(ar ? `تم اعتماد ${id}` : `${id} approved`)
    },
    [ar, logAudit, notify, patch, state.items, state.requests, toast],
  )

  const rejectReq = useCallback(
    (id: string) => {
      const req = state.requests.find((r) => r.id === id)
      if (!req) return
      const it = state.items.find((i) => i.id === req.itemId)
      patch((s) => ({ requests: s.requests.map((r) => (r.id === id ? { ...r, status: 'rejected' } : r)) }))
      logAudit('rejection', `Request ${id} rejected · ${it ? it.nameEn : ''}`, `رفض الطلب ${id} · ${it ? it.nameAr : ''}`, req.itemId)
      notify(`Your request ${id} was rejected`, `تم رفض طلبك ${id}`, 'rejected')
      toast(ar ? `تم رفض ${id}` : `${id} rejected`)
    },
    [ar, logAudit, notify, patch, state.items, state.requests, toast],
  )

  const fulfilReq = useCallback(
    (id: string) => {
      const req = state.requests.find((r) => r.id === id)
      if (!req) return
      const qty = req.qty || 1
      let auditEn = ''
      let auditAr = ''
      let auditItemId = req.itemId

      if (req.type === 'store' && !req.itemId && req.newProduct) {
        const newId = `RP-${state.counter + 1}`
        const np = req.newProduct
        const isFnb = np.cat === FNB
        const newItem: Item = {
          id: newId, qty, lot: qty > 1, nameEn: np.nameEn, nameAr: np.nameAr, cat: np.cat,
          status: 'in_storage', loc: req.toLoc as string, custEn: 'Vault Custody', custAr: 'عهدة الخزنة',
          descEn: np.desc || 'Registered via check-in.', descAr: np.desc || 'مُسجَّل عبر الاستلام.',
          images: np.images || [], last: now().split(',')[0],
        }
        if (isFnb) newItem.batches = [{ code: newLotCode(), qty, expiry: np.expiry || null, received: now().split(',')[0] }]
        auditItemId = newId
        auditEn = `Checked in · ${np.nameEn} ×${qty} → ${unitName(req.toLoc)} (new product)`
        auditAr = `استلام · ${np.nameAr} ×${qty} ← ${unitName(req.toLoc)} (منتج جديد)`
        patch((st) => ({
          items: [newItem, ...st.items],
          counter: st.counter + 1,
          requests: st.requests.map((r) => (r.id === id ? { ...r, status: 'fulfilled', itemId: newId } : r)),
        }))
      } else {
        const it = state.items.find((i) => i.id === req.itemId)
        patch((st) => ({
          requests: st.requests.map((r) => (r.id === id ? { ...r, status: 'fulfilled' } : r)),
          items: st.items.map((i) => {
            if (i.id !== req.itemId) return i
            let newQty = i.qty != null ? i.qty : 1
            let newStatus = i.status
            let newLoc = i.loc
            let newBatches = i.batches
            if (req.type === 'store') {
              newStatus = 'in_storage'
              if (req.toLoc) newLoc = req.toLoc
              if (i.batches) {
                newBatches = [{ code: newLotCode(), qty, expiry: req.expiry || null, received: now().split(',')[0] }, ...i.batches]
                newQty = sumBatches(newBatches)
              } else newQty += qty
            } else if (req.type === 'retrieve') {
              if (i.batches) {
                newBatches = fefoConsume(i.batches, qty)
                newQty = sumBatches(newBatches)
              } else newQty = Math.max(0, newQty - qty)
              newStatus = newQty === 0 ? 'checked_out' : 'in_storage'
            } else if (req.type === 'transfer') {
              newStatus = 'in_storage'
              if (req.toLoc) newLoc = req.toLoc
            }
            const patched: Item = { ...i, qty: newQty, status: newStatus, loc: newLoc, last: now().split(',')[0] }
            if (newBatches) patched.batches = newBatches
            return patched
          }),
        }))
        if (it) {
          if (req.type === 'store') { auditEn = `Checked in · ${it.nameEn} ×${qty}`; auditAr = `استلام · ${it.nameAr} ×${qty}` }
          else if (req.type === 'retrieve') { auditEn = `Checked out · ${it.nameEn} ×${qty}`; auditAr = `تسليم · ${it.nameAr} ×${qty}` }
          else if (req.type === 'transfer') { auditEn = `Transferred · ${it.nameEn} → ${unitName(req.toLoc)}`; auditAr = `نقل · ${it.nameAr} ← ${unitName(req.toLoc)}` }
        }
      }
      logAudit('movement', `Request ${id} fulfilled · ${auditEn}`, `تنفيذ الطلب ${id} · ${auditAr}`, auditItemId)
      notify(`Your request ${id} was fulfilled`, `تم تنفيذ طلبك ${id}`, 'fulfilled')
      toast(ar ? `تم تنفيذ ${id}` : `${id} fulfilled`)
    },
    [ar, logAudit, notify, now, patch, state.counter, state.items, state.requests, toast, unitName],
  )

  const toggleNotif = useCallback(() => patch((s) => ({ notifOpen: !s.notifOpen, roleMenuOpen: false })), [patch])
  const toggleRoleMenu = useCallback(() => patch((s) => ({ roleMenuOpen: !s.roleMenuOpen, notifOpen: false })), [patch])
  const markAllRead = useCallback(() => patch((s) => ({ notifs: s.notifs.map((nn) => ({ ...nn, read: true })) })), [patch])
  // bump to make live list screens re-fetch (e.g. after a create) even without a remount
  const refreshData = useCallback(() => patch((s) => ({ dataNonce: s.dataNonce + 1 })), [patch])

  // ---- write-off (admin) ---------------------------------------------------
  const openWriteOff = useCallback(
    (itemId: string) => patch({ writeOffOpen: true, writeOffItemId: itemId, writeOffQty: '1', writeOffReason: '' }),
    [patch],
  )
  const closeWriteOff = useCallback(() => patch({ writeOffOpen: false }), [patch])
  const submitWriteOff = useCallback(() => {
    const it = state.items.find((i) => i.id === state.writeOffItemId)
    if (!it) return
    const qty = Math.max(1, parseInt(state.writeOffQty, 10) || 1)
    const onHand = it.qty != null ? it.qty : 1
    if (qty > onHand) return
    const reason = state.writeOffReason.trim()
    patch((st) => ({
      writeOffOpen: false,
      items: st.items.map((i) => {
        if (i.id !== it.id) return i
        let newQty = i.qty != null ? i.qty : 1
        let newBatches = i.batches
        if (i.batches) {
          newBatches = fefoConsume(i.batches, qty)
          newQty = sumBatches(newBatches)
        } else newQty = Math.max(0, newQty - qty)
        const patched: Item = { ...i, qty: newQty, last: now().split(',')[0] }
        if (newBatches) patched.batches = newBatches
        return patched
      }),
    }))
    logAudit('writeoff', `Written off · ${it.nameEn} ×${qty}${reason ? ` · ${reason}` : ''}`, `إتلاف · ${it.nameAr} ×${qty}${reason ? ` · ${reason}` : ''}`, it.id)
    toast(ar ? 'تم إتلاف المخزون' : 'Inventory written off')
  }, [ar, logAudit, now, patch, state.items, state.writeOffItemId, state.writeOffQty, state.writeOffReason, toast])

  // ---- add user (admin) ----------------------------------------------------
  const startAddUser = useCallback(() => patch({ addingUser: true, uName: '', uEmail: '', uMobile: '', uRole: 'officer', uAccess: OPEN_ACCESS }), [patch])
  const cancelAddUser = useCallback(() => patch({ addingUser: false }), [patch])
  const submitUser = useCallback(async () => {
    if (state.savingUser) return
    const name = state.uName.trim()
    const email = state.uEmail.trim()
    const number = state.uMobile.replace(/\D/g, '') // local part — Saudi mobile: 9 digits starting with 5
    if (!name) {
      toast(ar ? 'الاسم مطلوب' : 'Name is required')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast(ar ? 'بريد إلكتروني غير صالح' : 'Enter a valid email')
      return
    }
    if (!/^5\d{8}$/.test(number)) {
      toast(ar ? 'رقم جوال سعودي غير صالح (5XXXXXXXX)' : 'Enter a valid Saudi mobile (5XXXXXXXX)')
      return
    }
    const token = state.session?.token
    if (API_ENABLED && token) {
      patch({ savingUser: true })
      const res = await createUser(token, {
        name,
        email,
        position: positionFromRole(state.uRole),
        phone: `966${number}`,
        country_code: '966',
        number,
        // only administrators may send location_access (403 otherwise); administrators are
        // never restricted, so it's left out for them, and when the switch is off
        ...(state.role === 'admin' && state.uRole !== 'admin' && state.uAccess.restricted ? { location_access: accessBody(state.uAccess) } : {}),
      })
      patch({ savingUser: false })
      if (res.ok) {
        patch({ addingUser: false, uName: '', uEmail: '', uMobile: '' })
        toast(ar ? 'تمت دعوة المستخدم' : 'User invited')
        refreshData()
      } else {
        toast(res.error || (ar ? 'تعذّر إنشاء المستخدم' : 'Could not create user'))
      }
      return
    }
    // demo: add to the local list
    const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    const user: PortalUser = { id: `u-${Date.now()}`, nameEn: name, nameAr: name, email, role: state.uRole, status: 'invited', initials }
    patch((st) => ({ users: [...st.users, user], addingUser: false, uName: '', uEmail: '', uMobile: '' }))
    logAudit('movement', `User invited · ${name} (${ROLES[state.uRole].en})`, `دعوة مستخدم · ${name} (${ROLES[state.uRole].ar})`, null)
    toast(ar ? 'تمت دعوة المستخدم' : 'User invited')
  }, [ar, logAudit, patch, refreshData, state.savingUser, state.session, state.role, state.uName, state.uEmail, state.uMobile, state.uRole, state.uAccess, toast])

  // ---- edit user -----------------------------------------------------------
  const startEditUser = useCallback(
    (u: { key: string; userId: number; name: string; email: string; number: string; role: RoleKey; access?: LocationAccess | null }) =>
      patch({ editingUserId: u.key, eUserId: u.userId, eName: u.name, eEmail: u.email, eMobile: u.number, eRole: u.role, eAccess: u.access ?? OPEN_ACCESS, addingUser: false }),
    [patch],
  )
  const cancelEditUser = useCallback(() => patch({ editingUserId: null }), [patch])
  const submitEditUser = useCallback(async () => {
    if (state.savingUser) return
    const name = state.eName.trim()
    const email = state.eEmail.trim()
    const number = state.eMobile.replace(/\D/g, '')
    if (!name) {
      toast(ar ? 'الاسم مطلوب' : 'Name is required')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast(ar ? 'بريد إلكتروني غير صالح' : 'Enter a valid email')
      return
    }
    if (!/^5\d{8}$/.test(number)) {
      toast(ar ? 'رقم جوال سعودي غير صالح (5XXXXXXXX)' : 'Enter a valid Saudi mobile (5XXXXXXXX)')
      return
    }
    const token = state.session?.token
    if (API_ENABLED && token && state.eUserId) {
      patch({ savingUser: true })
      const res = await updateUser(token, {
        user_id: state.eUserId,
        name,
        position: positionFromRole(state.eRole),
        email,
        phone: `966${number}`,
        // administrators only (403 otherwise); full selection when on, {restricted:false} when off
        ...(state.role === 'admin' && state.eRole !== 'admin' ? { location_access: accessBody(state.eAccess) } : {}),
      })
      patch({ savingUser: false })
      if (res.ok) {
        patch({ editingUserId: null })
        toast(ar ? 'تم تحديث المستخدم' : 'User updated')
        refreshData()
      } else {
        toast(res.error || (ar ? 'تعذّر تحديث المستخدم' : 'Could not update user'))
      }
      return
    }
    // demo: update the local list
    patch((st) => ({
      users: st.users.map((u) => (u.id === st.editingUserId ? { ...u, nameEn: name, nameAr: name, email, role: st.eRole } : u)),
      editingUserId: null,
    }))
    toast(ar ? 'تم تحديث المستخدم' : 'User updated')
  }, [ar, patch, refreshData, state.savingUser, state.session, state.role, state.eUserId, state.eName, state.eEmail, state.eMobile, state.eRole, state.eAccess, toast])

  // refresh the signed-in user's location access (sent by every dashboard response) —
  // an administrator's change applies from the user's next call, without logging in again
  const setSessionAccess = useCallback(
    (raw: unknown) => {
      const access = normalizeAccess(raw)
      if (!access) return
      patch((st) => {
        if (!st.session) return {}
        const cur = st.session.access
        const same = cur && cur.restricted === access.restricted && cur.warehouseIds.join() === access.warehouseIds.join() && cur.portableIds.join() === access.portableIds.join()
        return same ? {} : { session: { ...st.session, access } }
      })
    },
    [patch],
  )

  const toggleUserActive = useCallback(
    async (key: string, userId: number, nextActive: boolean) => {
      if (state.togglingUserId) return
      const token = state.session?.token
      if (API_ENABLED && token && userId) {
        patch({ togglingUserId: key })
        const res = await setUserActive(token, userId, nextActive)
        patch({ togglingUserId: null })
        if (res.ok) {
          toast(nextActive ? (ar ? 'تم تفعيل المستخدم' : 'User activated') : ar ? 'تم إلغاء تفعيل المستخدم' : 'User deactivated')
          refreshData()
        } else {
          toast(res.error || (ar ? 'تعذّر تغيير الحالة' : 'Could not change status'))
        }
        return
      }
      // demo: flip local status
      patch((st) => ({ users: st.users.map((u) => (u.id === key ? { ...u, status: nextActive ? 'active' : 'inactive' } : u)) }))
      toast(nextActive ? (ar ? 'تم تفعيل المستخدم' : 'User activated') : ar ? 'تم إلغاء تفعيل المستخدم' : 'User deactivated')
    },
    [ar, patch, refreshData, state.togglingUserId, state.session, toast],
  )

  // ---- derived helpers -----------------------------------------------------
  const t = useMemo(() => ({ ...DICT.en, ...DICT[state.lang] }), [state.lang])

  const helpers = useMemo(() => {
    const statusOf = (st: keyof typeof STATUS) => ({
      label: ar ? STATUS[st].ar : STATUS[st].en,
      color: STATUS[st].color,
      bg: STATUS[st].bg,
      dot: STATUS[st].dot,
    })
    const locFull = (locId: string) => {
      if (PORTABLE[locId]) {
        const p = PORTABLE[locId]
        return `${p.tag} · ${ar ? p.nameAr : p.nameEn}`
      }
      const m = locs[locId]
      if (!m) return '—'
      const site = sites.find((x) => x.id === m.siteId)
      return `${site ? (ar ? site.ar : site.en) : ''} · ${ar ? m.unitAr : m.unit}`
    }
    // city derives from the location's site (warehouse) or the portable unit
    const cityMap: Record<string, { en: string; ar: string }> = {}
    sites.forEach((s) => { cityMap[s.cityEn] = { en: s.cityEn, ar: s.cityAr } })
    Object.values(PORTABLE).forEach((pu) => { cityMap[pu.cityEn] = { en: pu.cityEn, ar: pu.cityAr } })
    const cities = Object.values(cityMap).map((c) => ({ key: c.en, label: ar ? c.ar : c.en }))
    const cityOf = (locId: string) => {
      if (PORTABLE[locId]) {
        const pu = PORTABLE[locId]
        return { key: pu.cityEn, label: ar ? pu.cityAr : pu.cityEn }
      }
      const m = locs[locId]
      const site = m ? sites.find((x) => x.id === m.siteId) : undefined
      return site ? { key: site.cityEn, label: ar ? site.cityAr : site.cityEn } : { key: '', label: '—' }
    }
    const locsInCity = (cityKey: string) => {
      const wh = Object.keys(locs).filter((k) => cityOf(k).key === cityKey)
      const pt = Object.keys(PORTABLE).filter((k) => cityOf(k).key === cityKey)
      return [...wh, ...pt]
    }
    const storageOf = (locId: string) => {
      const port = !!PORTABLE[locId]
      return {
        label: port ? t.stPortable : t.stWarehouse,
        bg: port ? '#EFE8FA' : '#E9F1F6',
        color: port ? '#6A4BA8' : '#3A6480',
        portable: port,
      }
    }
    const catLabel = (c: string) => (ar ? CATAR[c] || c : c)
    const tileBgOf = (c: string) => {
      const col = CATCOLOR[c] || '#5b7280'
      return `linear-gradient(135deg, ${col}14, ${col}08)`
    }
    const tileColorOf = (c: string) => CATCOLOR[c] || '#5b7280'
    const dotFor = (kind: string): [string, string] =>
      (({
        request: ['#A9690A', '#FBEFD8'],
        approval: ['#2C6BA8', '#E5EEF7'],
        movement: ['#0F7A52', '#E3F3EB'],
        rejection: ['#C23B3B', '#F8E5E5'],
      }[kind] as [string, string]) || ['#5b7280', '#EEF3F6'])
    const typeLabel = (type: RequestType) =>
      ({ store: t.typeStore, retrieve: t.typeRetrieve, transfer: t.typeTransfer }[type])
    const itemName = (it: Item) => (ar ? it.nameAr : it.nameEn)
    const reqDisplayName = (r: PortalRequest) => {
      const it = state.items.find((i) => i.id === r.itemId)
      if (it) return ar ? it.nameAr : it.nameEn
      if (r.newProduct) return ar ? r.newProduct.nameAr : r.newProduct.nameEn
      return r.itemId || '—'
    }

    const role = state.role
    // viewer = read-only · officer = execute/move/request · supervisor = place & approve · admin = everything + users + write-off
    const permissions = {
      canRequest: role === 'officer' || role === 'supervisor' || role === 'admin',
      canMove: role === 'officer' || role === 'admin',
      canApprove: role === 'supervisor' || role === 'admin',
      readOnly: role === 'viewer',
      canManageLocations: role === 'admin',
      canManageCategories: role === 'admin',
      manageUsers: role === 'admin',
      canWriteOff: role === 'admin',
    }
    const allRoles = true // every role can view these sections
    const navAllowed = {
      dashboard: true,
      catalog: allRoles,
      categories: allRoles,
      inbound: allRoles,
      outbound: allRoles,
      transfers: allRoles,
      locations: allRoles,
      audit: allRoles,
      reports: allRoles,
      system: role === 'admin',
    }
    // sidebar badge = pending requests for that flow (demo fallback; live counts come from the API)
    const flowActionCount = (flowKey: FlowKey) =>
      state.requests.filter((r) => r.type === TYPE_BY_FLOW[flowKey] && r.status === 'pending').length

    return {
      statusOf, locFull, storageOf, cityOf, cities, locsInCity, catLabel, tileBgOf, tileColorOf, dotFor, typeLabel,
      itemName, reqDisplayName, unitName, permissions, navAllowed, flowActionCount, TYPE_BY_FLOW,
    }
  }, [ar, locs, sites, state.items, state.requests, state.role, t, unitName])

  return {
    state,
    patch,
    ar,
    t,
    accent: ACCENT,
    accentDark: ACCENT_DARK,
    REQSTATUS,
    ROLES,
    locs,
    sites,
    portable: API_ENABLED ? {} : PORTABLE,
    isPortable,
    mobile: viewport.mobile,
    phone: viewport.phone,
    apiAuth: API_ENABLED,
    // signed-in identity — real session when present, else the demo persona
    meName: state.session?.name || (ar ? ROLES[state.role].userAr : ROLES[state.role].userEn),
    meEmail: state.session?.email || `${ROLES[state.role].userEn.toLowerCase().replace(/ /g, '.')}@rp.gov.sa`,
    // location access of the signed-in user: restricted users only get their locations' data
    locationAccess: state.session?.access ?? null,
    noLocations: hasNoLocations(state.session?.access),
    ...helpers,
    // actions
    now, toast, go, toggleLang, enter, setLoginEmail, submitEmail, resendOtp, setOtpDigit,
    otpKeyDown, pasteOtp, verifyOtp, selectCompany, switchCompany, backToRole, backToEmail, logout, setRole, openItem, itemsAt,
    addImages, removeImage, openFlowRequest, closeRequestModal, submitRequest,
    approveReq, rejectReq, fulfilReq, toggleNotif, toggleRoleMenu, markAllRead,
    startAdd, cancelAdd, setAddVal, setAddType, commitAdd,
    openWriteOff, closeWriteOff, submitWriteOff,
    startAddUser, cancelAddUser, submitUser, startEditUser, cancelEditUser, submitEditUser, toggleUserActive, refreshData,
    setSessionAccess,
  }
}

export type PortalApi = ReturnType<typeof usePortalState>

export const PortalContext = createContext<PortalApi | null>(null)

export function usePortal(): PortalApi {
  const ctx = useContext(PortalContext)
  if (!ctx) throw new Error('usePortal must be used within PortalProvider')
  return ctx
}
