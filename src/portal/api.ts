// ============================================================================
// API client — Royal Protocol IMS backend (Odoo)
// BASE_URL comes from VITE_API_BASE_URL; when empty the app uses the demo flow.
// All requests use relative paths so they stay same-origin in the browser:
//   - dev:  Vite's `server.proxy` forwards `/inventory/*` to the Odoo backend.
//   - prod: vercel.json routes `/inventory/*` to api/proxy.js, which forwards to
//           the Odoo backend set in VITE_API_BASE_URL for that Vercel environment.
// This avoids CORS entirely (Odoo doesn't send CORS headers) and preserves the
// session cookie which would otherwise be dropped on a cross-origin response.
// ============================================================================
import type { RoleKey } from './data'

export const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')

/** True when a backend base URL is configured — drives real auth vs. demo OTP. */
export const API_ENABLED = BASE_URL.length > 0

// Always relative — the dev server proxy (vite.config.ts) and the production
// host proxy (vercel.json) forward `/inventory/*` to the real backend.
const PREFIX = ''

export interface ApiResult<T = unknown> {
  ok: boolean
  status: number
  data?: T
  error?: string
}

// Backend envelope: { status: 'success' | 'error', message, data, code }
interface Envelope {
  status?: string
  message?: string
  data?: unknown
  code?: number
}

// Company the user picked after login (users can belong to several). Every
// request carries it as `company_id` so the backend scopes data to that company.
let activeCompanyId: number | null = null
export function setActiveCompany(id: number | null) {
  activeCompanyId = id
}
// UI language. In Arabic every call carries `lang: "ar"`, so backend messages, labels, report
// headings and exports come back in Arabic. Codes (e.g. in_storage) don't change — compare those,
// never labels.
let apiLang: 'en' | 'ar' = 'en'
export function setApiLang(lang: 'en' | 'ar') {
  apiLang = lang
}
function withCompany(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body
  return {
    ...(activeCompanyId != null ? { company_id: activeCompanyId } : {}),
    ...(apiLang === 'ar' ? { lang: 'ar' } : {}),
    ...(body as Record<string, unknown>),
  }
}

async function post<T>(path: string, body: unknown, token?: string): Promise<ApiResult<T>> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' }
    if (token) headers.Authorization = token
    const res = await fetch(`${PREFIX}${path}`, {
      method: 'POST',
      headers,
      credentials: 'include', // send/receive the Odoo session cookie
      body: JSON.stringify(withCompany(body)),
    })

    let parsed: unknown = null
    const text = await res.text()
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = text
      }
    }

    const env = (parsed && typeof parsed === 'object' ? parsed : {}) as Envelope
    const envOk = env.status === 'success' && (env.code == null || env.code < 400)

    if (!res.ok || (env.status && !envOk)) {
      return { ok: false, status: env.code ?? res.status, error: env.message || `HTTP ${res.status}` }
    }
    // unwrap the envelope's inner payload when present
    return { ok: true, status: env.code ?? res.status, data: (env.status ? env.data : parsed) as T }
  } catch (e) {
    // network failure / CORS / DNS — no HTTP response reached us
    return { ok: false, status: 0, error: e instanceof Error ? e.message : 'Network error' }
  }
}

// ---- endpoints -------------------------------------------------------------
export interface OtpRequestData {
  otp?: string // staging returns the code directly; absent in production
  expires_in?: number
}

export interface VerifyData {
  user_id: number
  name: string
  email: string
  position: string
  position_label?: string
  company_id?: number
  company_name?: string
  companies?: { id: number; name: string }[] // every company the user can work in
  session_token: string
  refresh_token?: string
  expires_at?: string
  location_access?: unknown // see normalizeAccess
}

export function requestLoginOtp(email: string): Promise<ApiResult<OtpRequestData>> {
  return post('/inventory/request-login-otp', { email })
}

export function verifyLoginOtp(email: string, otp: string): Promise<ApiResult<VerifyData>> {
  return post('/inventory/verify-login-otp', { email, otp })
}

export interface DashboardSummary {
  total_inventory: number
  warehouse_inventory: number
  portable_inventory: number
  number_of_warehouses: number
  number_of_portable_storage: number
  pending_requests: number
}

export interface DashboardActivity {
  request_id?: number
  description?: string
  item_name?: string
  type?: string
  status?: string
  date?: string
}

export interface DashboardData {
  user?: { name: string; position?: string; position_label?: string }
  company?: { id: number; name: string }
  location_access?: unknown // the current user's access — see normalizeAccess
  // any widget's data comes back null when that widget is disabled — all nullable
  summary: DashboardSummary | null
  storage_split: { warehouse: number; portable: number; total: number } | null
  inventory_by_category: { category_id: number; category: string; count: number }[] | null
  requests_by_status: { pending_approval: number; approved: number; fulfilled: number; rejected: number } | null
  ready_to_fulfil: DashboardActivity[] | null
  recent_activity: DashboardActivity[] | null
  expiring_soon:
    | { lot_id?: number; item_name?: string; lot?: string; qty_on_hand?: number; expiry_date?: string; days_to_expiry?: number; status?: string }[]
    | null
  expiry_threshold_days?: number
}

export function getDashboard(token: string): Promise<ApiResult<DashboardData>> {
  return post('/inventory/dashboard', {}, token)
}

// ---- dashboard widget visibility (which home-screen widgets/tiles are shown) ----
export interface DashboardWidgetTile {
  key: string
  label: string
  enabled: boolean
}
export interface DashboardWidget {
  key: string
  label: string
  enabled: boolean
  tiles: DashboardWidgetTile[]
}
export function getDashboardWidgets(token: string): Promise<ApiResult<unknown>> {
  return post('/inventory/dashboard/widgets', {}, token)
}
// update takes a flat map of widget/tile key → enabled
export function updateDashboardWidgets(token: string, widgets: Record<string, boolean>): Promise<ApiResult<unknown>> {
  return post('/inventory/dashboard/widgets/update', { widgets }, token)
}
export function normalizeWidgets(data: unknown): DashboardWidget[] | null {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as Record<string, unknown>).widgets ?? (data as Record<string, unknown>).records)
      : null
  if (!Array.isArray(list)) return null
  return list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    const tiles = Array.isArray(r.tiles)
      ? r.tiles.map((tr) => {
          const tt = (tr || {}) as Record<string, unknown>
          return { key: str(pick(tt, ['key', 'id'])), label: str(pick(tt, ['label', 'name'])) || str(pick(tt, ['key'])), enabled: tt.enabled !== false }
        })
      : []
    return { key: str(pick(r, ['key', 'id'])), label: str(pick(r, ['label', 'name'])) || str(pick(r, ['key'])), enabled: r.enabled !== false, tiles }
  })
}
// flatten widgets → { key: enabled }. A tile is off if its group is off.
export function widgetEnabledMap(widgets: DashboardWidget[]): Record<string, boolean> {
  const m: Record<string, boolean> = {}
  for (const w of widgets) {
    m[w.key] = w.enabled
    for (const tw of w.tiles) m[tw.key] = w.enabled && tw.enabled
  }
  return m
}

// ---- catalog ---------------------------------------------------------------
export interface CatalogParams {
  page?: number
  page_size?: number
  search?: string
  storage?: string
  city_id?: number
  location_id?: number
  shelf_id?: number
  category_id?: number
  portable_storage_id?: number // items in one portable unit
}

export function getCatalog(token: string, params: CatalogParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/catalog', params, token)
}

// ---- categories ------------------------------------------------------------
export interface Category {
  id: string
  name: string
  trackExpiry: boolean
  trackPieces: boolean // every piece gets its own serial (exclusive with trackExpiry)
}
export function getCategories(token: string): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/categories', {}, token)
}
export function createCategory(token: string, body: { name: string; track_expiry: boolean; track_pieces?: boolean }): Promise<ApiResult<unknown>> {
  return post('/inventory/categories/create', body, token)
}
export function updateCategory(token: string, body: { category_id: number; name: string; track_expiry?: boolean; track_pieces?: boolean }): Promise<ApiResult<unknown>> {
  return post('/inventory/categories/update', body, token)
}
export function deleteCategory(token: string, categoryId: number): Promise<ApiResult<unknown>> {
  return post('/inventory/categories/delete', { category_id: categoryId }, token)
}
export function normalizeCategories(data: unknown): Category[] | null {
  if (!data || typeof data !== 'object') return null
  const list = (data as Record<string, unknown>).categories
  if (!Array.isArray(list)) return null
  return list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    return {
      id: str(pick(r, ['id'])),
      name: str(pick(r, ['name', 'display_name'])) || '—',
      trackExpiry: !!(r.track_expiry ?? r.tracks_expiry),
      trackPieces: !!r.track_pieces,
    }
  })
}

export function getCatalogItem(token: string, itemId: string | number): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/catalog/item', { item_id: Number(itemId) }, token)
}

// ---- flow lists (inbound / outbound / transfers share this contract) -------
export interface FlowListParams {
  page?: number
  page_size?: number
  status?: string
  search?: string
}
export interface FlowRowData {
  id: string
  reference: string
  product: string
  productDetail: string
  requestedBy: string
  detail: string
  from: string // source location name (shelf), when present
  to: string // destination location name (shelf), when present
  storage: string
  qty: number
  statusValue: string
  statusLabel: string
  date: string
  photos: SavedPhoto[] // inbound: photos attached to the check-in
  // inbound product details — used to pre-fill the edit form (blank when not returned)
  itemId: string
  categoryId: string
  category: string
  color: string
  serial: string
  lotNumber: string
  lotExpiry: string
  shelfId: string
  portableId: string
  locationDetails: string
  fromShelfId: string // transfer source shelf, when present
  // piece tracking: serials on this request (`pieces` holds at most the first 50)
  trackPieces: boolean
  pieceCount: number
  pieces: PieceRef[]
}
// a photo already stored on the backend — `ref` identifies it for removal (its id, else its URL)
export interface SavedPhoto {
  ref: string
  src: string
}
export interface FlowListPage {
  counts: { total: number; pending: number; approved: number; fulfilled: number; rejected: number }
  rows: FlowRowData[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export function getInbound(token: string, params: FlowListParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/inbound', params, token)
}

export function getOutbound(token: string, params: FlowListParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/outbound', params, token)
}

export function getTransfers(token: string, params: FlowListParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/transfer', params, token)
}

// ---- transfer create (move stock between shelves) --------------------------
// Each end is a warehouse shelf OR a portable unit: send exactly one from_* and one to_* id.
// item_id is the item at the From end (a product has one item for the warehouses and one per unit).
export interface TransferCreateBody {
  item_id: number
  from_shelf_id?: number
  from_portable_storage_id?: number
  to_shelf_id?: number
  to_portable_storage_id?: number
  lot_id?: number // expiry-tracked item with a portable unit on either end
  quantity?: number // may be left out when piece_ids is sent (must equal their count if sent)
  piece_ids?: number[] // the exact pieces to move — required for piece-tracked items
  mskus?: string[] // or the pieces by their MSKU (scanned)
  note?: string
}
export function createTransfer(token: string, body: TransferCreateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/transfer/create', body, token)
}

// ---- reports + shared filter options ---------------------------------------
export interface FilterOption {
  id: string
  label: string
}
export interface CatalogFilters {
  cities: FilterOption[]
  categories: FilterOption[]
  storage: FilterOption[]
  locations: FilterOption[]
}
export function getCatalogFilters(token: string): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/catalog/filters', {}, token)
}
export function normalizeFilters(data: unknown): CatalogFilters | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  // entries may be {id, name}, {value, label} or {<kind>_id, <kind>_name}; ones without an
  // id are dropped (the report filters by id), so accept every shape the backend uses
  const opt = (arr: unknown, kind: string, valKey = 'id'): FilterOption[] =>
    Array.isArray(arr)
      ? arr
          .map((raw) => {
            const r = (raw || {}) as Record<string, unknown>
            return {
              id: str(pick(r, [valKey, 'value', 'id', `${kind}_id`])),
              label: displayCity(str(pick(r, ['name', 'label', 'display_name', `${kind}_name`]))) || '—',
            }
          })
          .filter((o) => o.id)
      : []
  return {
    cities: opt(d.cities ?? d.city, 'city'),
    categories: opt(d.categories ?? d.category, 'category'),
    storage: opt(d.storage, 'storage', 'value'),
    locations: opt(d.locations ?? d.location, 'location'),
  }
}

export interface ReportParams {
  dataset: string
  city_id?: number
  storage?: string
  category_id?: number
  status?: string
  condition?: string // pieces dataset: good | damaged
  location_id?: number
  date_from?: string // yyyy-mm-dd
  date_to?: string // yyyy-mm-dd
}
export interface ReportColumn {
  key: string
  label: string
}
export interface ReportData {
  columns: ReportColumn[]
  headers: string[]
  rows: string[][]
  count: number
}
export function getReport(token: string, params: ReportParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/reports', params, token)
}

// POST that answers with a file (or an error envelope). `accept` tells a file content type apart.
async function fetchFile(path: string, body: unknown, token: string, accept: RegExp): Promise<{ ok: boolean; blob?: Blob; filename?: string; error?: string }> {
  try {
    const res = await fetch(`${PREFIX}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token },
      credentials: 'include',
      body: JSON.stringify(withCompany(body)),
    })
    const ct = res.headers.get('content-type') || ''
    if (!res.ok || !accept.test(ct)) {
      const text = await res.text()
      let msg = `HTTP ${res.status}`
      try {
        const j = JSON.parse(text)
        msg = (j && (j.message || j.error)) || msg
      } catch {
        /* not JSON */
      }
      return { ok: false, error: msg }
    }
    const cd = res.headers.get('content-disposition') || ''
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
    return { ok: true, blob: await res.blob(), filename: m ? decodeURIComponent(m[1]) : '' }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Network error' }
  }
}

// Returns the backend-generated CSV as a Blob (the endpoint streams text/csv directly).
export async function exportReport(
  token: string,
  params: ReportParams,
): Promise<{ ok: boolean; blob?: Blob; filename?: string; error?: string }> {
  try {
    const res = await fetch(`${PREFIX}/inventory/reports/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/csv', Authorization: token },
      credentials: 'include',
      body: JSON.stringify(withCompany(params)),
    })
    const ct = res.headers.get('content-type') || ''
    if (!res.ok || !/csv|octet-stream|excel|spreadsheet/i.test(ct)) {
      // backend returned an error envelope instead of a file
      const text = await res.text()
      let msg = `HTTP ${res.status}`
      try {
        const j = JSON.parse(text)
        msg = (j && (j.message || j.error)) || msg
      } catch {
        /* not JSON */
      }
      return { ok: false, error: msg }
    }
    const cd = res.headers.get('content-disposition') || ''
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
    const filename = m ? decodeURIComponent(m[1]) : ''
    // Without a byte-order mark Excel reads UTF-8 as Windows-1252 and shows "·" as "Â·" (and
    // garbles Arabic). The server now sends one; add it only when missing, so there's never two.
    const bytes = new Uint8Array(await res.arrayBuffer())
    const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
    const type = ct.includes('csv') ? 'text/csv;charset=utf-8' : ct
    const blob = new Blob(hasBom || !ct.includes('csv') ? [bytes] : [new Uint8Array([0xef, 0xbb, 0xbf]), bytes], { type })
    return { ok: true, blob, filename }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Network error' }
  }
}
const REPORT_DATE_KEYS = ['date', 'created', 'created_at', 'txn_date', 'movement_date', 'datetime']
// columns shown as dates too (not used to detect the row date)
const REPORT_DATE_FMT_KEYS = [...REPORT_DATE_KEYS, 'checked_in_date', 'checked_out_date', 'last_movement_date']
const REPORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Render a backend date/datetime as "30 Jun 2026"; leaves unparseable values as-is.
function fmtReportDate(v: unknown): string {
  const s = str(v)
  if (!s) return ''
  const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s)
  if (isNaN(d.getTime())) return s
  return `${d.getDate()} ${REPORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
export function normalizeReport(data: unknown, dateLabel = 'Date'): ReportData | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const cols = Array.isArray(d.columns) ? d.columns : []
  const columns: ReportColumn[] = cols.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    const key = str(pick(r, ['key', 'field']))
    return { key, label: str(pick(r, ['label', 'name'])) || key }
  })
  const rawRows = Array.isArray(d.rows) ? d.rows : []
  // the backend sends a per-row `date` that isn't always declared as a column — surface it
  if (!columns.some((c) => REPORT_DATE_KEYS.includes(c.key))) {
    const sample = (rawRows.find((r) => r && typeof r === 'object') || {}) as Record<string, unknown>
    const dateKey = REPORT_DATE_KEYS.find((k) => sample[k] != null)
    if (dateKey) columns.push({ key: dateKey, label: dateLabel })
  }
  const rows: string[][] = rawRows.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    return columns.map((c) => (REPORT_DATE_FMT_KEYS.includes(c.key) ? fmtReportDate(r[c.key]) : displayCity(str(r[c.key]))))
  })
  return { columns, headers: columns.map((c) => c.label), rows, count: Number(pick(d, ['count', 'total']) ?? rows.length) || rows.length }
}

// ---- audit trail -----------------------------------------------------------
export interface AuditParams {
  page?: number
  page_size?: number
  event_type?: string // request | approval | movement | rejection (omit for all)
}
export interface AuditRowData {
  id: string
  time: string
  actor: string
  initials: string
  action: string
  type: string
  typeLabel: string
  reference: string
}
export interface AuditPage {
  rows: AuditRowData[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}
export function getAudit(token: string, params: AuditParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/audit', params, token)
}
export function normalizeAudit(data: unknown): AuditPage | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const list = (d.entries || d.records || d.items) as unknown
  if (!Array.isArray(list)) return null
  const rows: AuditRowData[] = list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    return {
      id: str(pick(r, ['id', 'reference'])),
      time: str(pick(r, ['time', 'date', 'created'])),
      actor: str(pick(r, ['actor', 'user', 'created_by'])) || '—',
      initials: str(pick(r, ['actor_initials', 'initials'])),
      action: str(pick(r, ['action', 'description', 'detail'])),
      type: str(pick(r, ['type', 'event_type', 'kind'])),
      typeLabel: str(pick(r, ['type_label', 'type'])),
      reference: str(pick(r, ['reference', 'ref'])),
    }
  })
  const pg = (d.pagination && typeof d.pagination === 'object' ? d.pagination : d) as Record<string, unknown>
  const pageSize = Number(pick(pg, ['page_size', 'pageSize', 'limit']) ?? rows.length) || rows.length || 20
  const total = Number(pick(pg, ['total', 'total_count', 'count']) ?? rows.length) || rows.length
  return {
    rows,
    page: Number(pick(pg, ['page', 'current_page']) ?? 1) || 1,
    pageSize,
    total,
    totalPages: Number(pick(pg, ['total_pages', 'pages', 'page_count']) ?? Math.max(1, Math.ceil(total / (pageSize || 1)))) || 1,
  }
}

// ---- request actions (inbound + outbound share these) ----------------------
export function rejectRequest(token: string, requestId: number): Promise<ApiResult> {
  return post('/inventory/requests/reject', { request_id: requestId }, token)
}
// piece_ids: only for a check-out / transfer of a tracked item raised before tracking was on
export function fulfillRequest(token: string, requestId: number, pieceIds?: number[]): Promise<ApiResult> {
  return post('/inventory/requests/fulfill', { request_id: requestId, ...(pieceIds?.length ? { piece_ids: pieceIds } : {}) }, token)
}

// ---- inbound create (check-in) ---------------------------------------------
export interface InboundCreateBody {
  // new product
  product_name?: string
  product_category_id?: number
  serial_number?: string
  color?: string
  photos?: string[]
  // existing product
  item_id?: number
  // common
  quantity: number
  // destination — a warehouse shelf OR a portable storage unit.
  // storage_type tells the backend which to read (defaults to warehouse otherwise).
  storage_type?: 'warehouse' | 'portable'
  shelf_id?: number
  portable_storage_id?: number
  // required when the category tracks expiry
  lot_number?: string
  lot_expiry?: string
  // free-text note on where exactly the item is placed (e.g. "top shelf, left side")
  location_details?: string
  // piece-tracked item: pieces coming back keep their serial (the rest are numbered as new)
  piece_ids?: number[]
  // piece-tracked item: the assets' own codes (scanned / typed / imported). Must match quantity
  // unless auto_generate is true, which generates the missing ones. Leave out to generate all.
  mskus?: string[]
  auto_generate?: boolean
  // per-MSKU condition, applied on fulfilment; unlisted MSKUs are good. Damaged needs a note and
  // at least one photo (data URLs). On update the list is replaced; an MSKU listed again keeps its
  // saved photos and adds the new ones.
  conditions?: InboundCondition[]
}
export interface InboundCondition {
  msku: string
  condition: ConditionValue
  note?: string
  photos?: string[]
}
export function createInbound(token: string, body: InboundCreateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/inbound/create', body, token)
}

// ---- inbound update (edit a check-in before it's fulfilled) ----------------
// same fields as create, plus which request to change. `photos` carries only newly added ones;
// `removed_photos` lists saved photos to delete (photo id, or its URL when no id is known).
export type InboundUpdateBody = InboundCreateBody & { request_id: number; removed_photos?: (number | string)[]; removed_condition_photos?: number[] }
// photo ids go out as numbers, URLs as-is
export const photoRefsOut = (refs: string[]) => refs.map((r) => (/^\d+$/.test(r) ? Number(r) : r))
export function updateInbound(token: string, body: InboundUpdateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/inbound/update', body, token)
}

// attach photos to a check-in (e.g. the item with its barcode label stuck on) — data URLs.
// There's no dedicated endpoint: the update endpoint accepts `photos` on its own.
export function uploadInboundPhotos(token: string, requestId: number, photos: string[], removed: string[] = []): Promise<ApiResult<unknown>> {
  return post(
    '/inventory/inbound/update',
    { request_id: requestId, ...(photos.length ? { photos } : {}), ...(removed.length ? { removed_photos: photoRefsOut(removed) } : {}) },
    token,
  )
}

// ---- outbound create (check-out) -------------------------------------------
export interface OutboundCreateBody {
  item_id: number
  quantity?: number // may be left out when piece_ids is sent
  piece_ids?: number[] // the exact pieces to check out — required for piece-tracked items
  mskus?: string[] // or the pieces by their MSKU (scanned)
  shelf_id?: number // which location to pull from (when the item is in several)
  lot_id?: number // required for expiry-tracked items (which batch to pull)
}
export function createOutbound(token: string, body: OutboundCreateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/outbound/create', body, token)
}

// ---- pieces (numbered serials under one SKU) --------------------------------
export type PieceStatus = 'in_storage' | 'checked_out' | 'expected' // expected: on a pending check-in
export type ConditionValue = 'good' | 'damaged'
// a piece's condition and dates — on pieces, history, validate entries and request rows' pieces
export interface PieceCondition {
  condition: string // good | damaged ('' when the backend didn't say)
  conditionLabel: string
  conditionNote: string
  conditionPhotos: SavedPhoto[]
  checkedInDate: string // ISO UTC
  checkedOutDate: string // ISO UTC; '' while in storage
}
export interface PieceRef extends PieceCondition {
  id: string
  serial: string
}
// photos as the backend lists them ([{id, url}] or plain URLs) — ref is the id, else the URL
export function savedPhotos(v: unknown): SavedPhoto[] {
  return (Array.isArray(v) ? v : [])
    .map((el) => {
      const src = photoSrc(el)
      const id = el && typeof el === 'object' ? idOf((el as Record<string, unknown>).id) : ''
      return { ref: id || src, src }
    })
    .filter((ph) => ph.src)
}
function conditionOf(r: Record<string, unknown>): PieceCondition {
  const co = (r.condition && typeof r.condition === 'object' ? r.condition : {}) as Record<string, unknown>
  return {
    condition: codeOf(r.condition),
    conditionLabel: str(co.label) || codeOf(r.condition),
    conditionNote: str(r.condition_note),
    conditionPhotos: savedPhotos(r.condition_photos),
    checkedInDate: str(r.checked_in_date),
    checkedOutDate: str(r.checked_out_date),
  }
}
export const NO_CONDITION: PieceCondition = { condition: '', conditionLabel: '', conditionNote: '', conditionPhotos: [], checkedInDate: '', checkedOutDate: '' }
export interface Piece extends PieceRef {
  itemId: string
  statusValue: string // in_storage | checked_out
  statusLabel: string
  storage: string
  location: string // for a checked-out piece: where it was last stored
  shelfId: string
  portableId: string
  openRequestId: string // the pending / approved request holding it, if any
}
export interface PiecesParams {
  // one of these is required; serial_number_id covers the SKU in all its locations
  item_id?: number
  request_id?: number
  serial_number_id?: number
  status?: PieceStatus // omit for all
  condition?: ConditionValue // omit for all
  available?: boolean // true leaves out pieces already on a pending or approved request
  shelf_id?: number
  search?: string
  page?: number
  page_size?: number // default 100, max 500
}
export interface PiecesPage {
  pieces: Piece[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}
export function getPieces(token: string, params: PiecesParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/pieces', params, token)
}
function pieceRefs(v: unknown): PieceRef[] {
  return (Array.isArray(v) ? v : [])
    .map((raw) => {
      const r = (raw || {}) as Record<string, unknown>
      return { id: idOf(r.id), serial: str(pick(r, ['msku', 'serial', 'name'])), ...conditionOf(r) }
    })
    .filter((x) => x.id || x.serial)
}
export function normalizePieces(data: unknown): PiecesPage | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (!Array.isArray(d.pieces)) return null
  const pieces: Piece[] = d.pieces.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    const so = (r.status && typeof r.status === 'object' ? r.status : {}) as Record<string, unknown>
    return {
      id: idOf(r.id),
      serial: str(pick(r, ['msku', 'serial', 'name'])) || `#${idOf(r.id)}`,
      itemId: idOf(r.item_id),
      statusValue: str(so.value) || str(r.status),
      statusLabel: str(so.label) || str(so.value) || str(r.status),
      storage: str(r.storage),
      location: displayCity(str(r.location)),
      shelfId: idOf(r.shelf_id),
      portableId: idOf(r.portable_storage_id),
      openRequestId: idOf(r.open_request_id),
      ...conditionOf(r),
    }
  })
  const pg = (d.pagination && typeof d.pagination === 'object' ? d.pagination : d) as Record<string, unknown>
  const pageSize = Number(pick(pg, ['page_size']) ?? pieces.length) || pieces.length || 100
  const total = Number(pick(pg, ['total']) ?? pieces.length) || pieces.length
  return {
    pieces,
    page: Number(pick(pg, ['page']) ?? 1) || 1,
    pageSize,
    total,
    totalPages: Number(pick(pg, ['total_pages']) ?? Math.max(1, Math.ceil(total / (pageSize || 1)))) || 1,
  }
}
// Every piece matching `params`, page by page (500 a page, stops at 10,000). For pickers, which
// filter and select across the whole list. `error` is set when the first page fails; a later
// page failing returns what was gathered.
export async function getAllPieces(token: string, params: Omit<PiecesParams, 'page' | 'page_size'>): Promise<{ pieces: Piece[]; error: string }> {
  const all: Piece[] = []
  for (let page = 1; page <= 20; page++) {
    const res = await getPieces(token, { ...params, page, page_size: 500 })
    const norm = res.ok ? normalizePieces(res.data) : null
    if (!norm) {
      if (page > 1) return { pieces: all, error: '' }
      if (res.ok) console.error('[pieces] unrecognised payload', res.data)
      return { pieces: [], error: res.ok ? 'Unrecognised serial data' : res.error || `HTTP ${res.status}` }
    }
    all.push(...norm.pieces)
    if (norm.pieces.length === 0 || page >= norm.totalPages || all.length >= norm.total) break
  }
  return { pieces: all, error: '' }
}
// Change one piece's condition (officer and above). Damaged needs a note and at least one photo
// (max 10); omitted condition / note are kept; back to good clears the note and photos.
export interface PieceConditionBody {
  piece_id?: number
  msku?: string
  condition?: ConditionValue
  note?: string
  photos?: string[] // new photos, data URLs
  removed_photos?: number[] // saved photo ids
}
export function setPieceCondition(token: string, body: PieceConditionBody): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/pieces/condition', body, token)
}
// ---- MSKUs: the assets' own codes (scan / type / Excel import) -----------------
export type MskuOperation = 'inbound' | 'outbound' | 'transfer'
export interface MskuCheckParams {
  mskus: string[] // up to 5,000; send the whole list each time so repeats in it are found
  // the product: one of these (product_name for a new product)
  item_id?: number
  serial_number_id?: number
  serial_number?: string
  product_name?: string
  quantity?: number
  auto_generate?: boolean // fewer MSKUs than the quantity is fine; the rest are generated
  operation?: MskuOperation // default inbound
  shelf_id?: number // check-out: the shelf the assets must be on
  from_shelf_id?: number // transfer
  request_id?: number // editing a pending check-in: its own MSKUs aren't duplicates
}
export interface MskuEntry {
  row: number // position in the list, or the row in the file
  msku: string
  status: string // new | returning | available | duplicate_in_list | in_storage | on_open_request | other_product | invalid | checked_out | not_found | not_at_location
  valid: boolean
  message: string
  pieceId: string
  itemId: string
  product: string
  location: string
  condition: string // a known asset's current condition (good | damaged)
  conditionNote: string
}
export interface MskuCheck {
  entries: MskuEntry[]
  mskus: string[] // the cleaned, valid codes to submit
  summary: { total: number; valid: number; errors: number; newCount: number; returning: number; duplicates: number; invalid: number; quantity: number; quantityMatches: boolean; missing: number; toGenerate: number }
  canSubmit: boolean
  filename: string
}
export function validateMskus(token: string, body: MskuCheckParams): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/mskus/validate', body, token)
}
// Excel / CSV import, sent as base64 JSON. Nothing is saved; the answer is the same as validate.
export function importMskus(token: string, body: Omit<MskuCheckParams, 'mskus'> & { file: string; filename: string }): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/mskus/import', body, token)
}
export function normalizeMskuCheck(data: unknown): MskuCheck | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (!Array.isArray(d.entries)) return null
  const sm = (d.summary && typeof d.summary === 'object' ? d.summary : {}) as Record<string, unknown>
  const n = (v: unknown) => Number(v ?? 0) || 0
  return {
    entries: d.entries.map((raw, i) => {
      const r = (raw || {}) as Record<string, unknown>
      return {
        row: n(r.row) || i + 1,
        msku: str(r.msku),
        status: codeOf(r.status),
        valid: r.valid === true,
        message: str(r.message),
        pieceId: idOf(r.piece_id),
        itemId: idOf(r.item_id),
        product: str(r.product),
        location: displayCity(str(r.location)),
        condition: codeOf(r.condition),
        conditionNote: str(r.condition_note),
      }
    }),
    mskus: Array.isArray(d.mskus) ? d.mskus.map(str).filter(Boolean) : [],
    summary: {
      total: n(sm.total), valid: n(sm.valid), errors: n(sm.errors), newCount: n(sm.new), returning: n(sm.returning),
      duplicates: n(sm.duplicates), invalid: n(sm.invalid), quantity: n(sm.quantity), quantityMatches: sm.quantity_matches === true,
      missing: n(sm.missing), toGenerate: n(sm.to_generate),
    },
    canSubmit: d.can_submit === true,
    filename: str(d.filename),
  }
}
// the empty .xlsx template (its MSKU column is text, so Excel keeps leading zeros)
export function downloadMskuTemplate(token: string): Promise<{ ok: boolean; blob?: Blob; filename?: string; error?: string }> {
  return fetchFile('/inventory/mskus/template', {}, token, /sheet|excel|octet-stream|zip/i)
}
export interface MskuMovement {
  type: string // check_in | transfer | check_out | return | registered | condition
  typeLabel: string
  condition: string // condition movements: the new condition
  conditionLabel: string
  note: string
  photos: SavedPhoto[]
  date: string // UTC
  reference: string
  requestId: string
  from: string
  to: string
  by: string
}
export interface MskuHistory {
  pieceId: string
  msku: string
  sku: string
  itemId: string
  product: string
  category: string
  statusValue: string
  statusLabel: string
  storage: string
  location: string
  openRequestId: string
  cond: PieceCondition
  movements: MskuMovement[] // newest first
}
export function getMskuHistory(token: string, ref: { msku: string } | { piece_id: number }): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/mskus/history', ref, token)
}
export function normalizeMskuHistory(data: unknown): MskuHistory | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.msku == null && d.piece_id == null) return null
  const so = (d.status && typeof d.status === 'object' ? d.status : {}) as Record<string, unknown>
  return {
    pieceId: idOf(d.piece_id),
    msku: str(d.msku),
    sku: str(d.sku),
    itemId: idOf(d.item_id),
    product: str(d.product),
    category: str(d.category),
    statusValue: codeOf(d.status),
    statusLabel: str(so.label) || codeOf(d.status),
    storage: codeOf(d.storage),
    location: displayCity(str(d.location)),
    openRequestId: idOf(d.open_request_id),
    cond: conditionOf(d),
    movements: (Array.isArray(d.movements) ? d.movements : []).map((raw) => {
      const r = (raw || {}) as Record<string, unknown>
      const to = (r.type && typeof r.type === 'object' ? r.type : {}) as Record<string, unknown>
      return {
        type: codeOf(r.type),
        typeLabel: str(to.label) || codeOf(r.type),
        date: str(r.date),
        reference: str(r.reference),
        requestId: idOf(r.request_id),
        from: displayCity(str(r.from)),
        to: displayCity(str(r.to)),
        by: str(r.by),
        condition: codeOf(r.condition),
        conditionLabel: str(r.condition && typeof r.condition === 'object' ? (r.condition as Record<string, unknown>).label : '') || codeOf(r.condition),
        note: str(r.note),
        photos: savedPhotos(r.photos),
      }
    }),
  }
}

// piece_count + pieces (first 50) from a create / fulfil response
export function piecesOf(data: unknown): { count: number; pieces: PieceRef[] } {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  const pieces = pieceRefs(d.pieces)
  return { count: Number(d.piece_count ?? pieces.length) || 0, pieces }
}

// ---- locations -------------------------------------------------------------
export interface LocShelf {
  id: string
  name: string
  type: string
  typeLabel: string
  itemCount: number
}
export interface LocZone {
  id: string
  name: string
  itemCount: number
  shelves: LocShelf[]
}
export interface LocSite {
  id: string
  name: string
  features: string
  city: string
  displayName: string
  zoneCount: number
  itemCount: number
  zones: LocZone[]
}
export interface LocPortable {
  id: string
  tag: string
  name: string
  type: string
  typeLabel: string
  itemCount: number
  city: string
  size: string
}
export interface LocationsData {
  warehouses: LocSite[]
  portable: LocPortable[]
}

export function getLocations(token: string): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/locations', {}, token)
}

// ---- cities (a site is created against one of these) ----
export interface City {
  id: string
  name: string
}
export function getCities(token: string): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/locations/cities', {}, token)
}
export function createCity(token: string, body: { name: string }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/city/create', body, token)
}
export function updateCity(token: string, body: { city_id: number; name: string }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/city/update', body, token)
}
export function deleteCity(token: string, cityId: number): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/city/delete', { city_id: cityId }, token)
}
export function normalizeCities(data: unknown): City[] | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const list = (d.cities || d.records || d.items || (Array.isArray(d) ? d : null)) as unknown
  if (!Array.isArray(list)) return null
  return list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    return { id: str(pick(r, ['id', 'city_id'])), name: str(pick(r, ['name', 'display_name', 'city', 'city_name'])) || '—' }
  })
}
export function createSite(token: string, body: { name: string; features: string; city: string }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/site/create', body, token)
}
export function createZone(token: string, body: { site_id: number; name: string }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/zone/create', body, token)
}
export function createShelf(token: string, body: { zone_id: number; name: string; type: string }): Promise<ApiResult<unknown>> {
  // backend expects `shelf_type` with 'dry' | 'temperature_controlled'
  const shelf_type = body.type === 'dry' ? 'dry' : 'temperature_controlled'
  return post('/inventory/locations/shelf/create', { zone_id: body.zone_id, name: body.name, shelf_type }, token)
}

// ---- location update / delete (only send the fields you want to change) ----
export function updateSite(token: string, body: { site_id: number; name?: string; features?: string; city?: string }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/site/update', body, token)
}
export function deleteSite(token: string, siteId: number): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/site/delete', { site_id: siteId }, token)
}
export function updateZone(token: string, body: { zone_id: number; name?: string; site_id?: number }): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/zone/update', body, token)
}
export function deleteZone(token: string, zoneId: number): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/zone/delete', { zone_id: zoneId }, token)
}
export function updateShelf(token: string, body: { shelf_id: number; name?: string; type?: string; zone_id?: number }): Promise<ApiResult<unknown>> {
  // map the app's 'dry' | 'temp' onto the backend's shelf_type when a type is provided
  const shelf_type = body.type == null ? undefined : body.type === 'dry' ? 'dry' : 'temperature_controlled'
  return post('/inventory/locations/shelf/update', { shelf_id: body.shelf_id, name: body.name, zone_id: body.zone_id, ...(shelf_type ? { shelf_type } : {}) }, token)
}
export function deleteShelf(token: string, shelfId: number): Promise<ApiResult<unknown>> {
  return post('/inventory/locations/shelf/delete', { shelf_id: shelfId }, token)
}

export function normalizeLocations(data: unknown): LocationsData | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const wh = (d.warehouses || d.sites) as unknown
  if (!Array.isArray(wh)) return null
  const warehouses: LocSite[] = wh.map((raw) => {
    const s = (raw || {}) as Record<string, unknown>
    const zones = Array.isArray(s.zones) ? s.zones : []
    return {
      id: str(pick(s, ['id'])),
      name: str(pick(s, ['name', 'display_name'])) || '—',
      features: str(pick(s, ['features', 'meta'])),
      city: displayCity(str(pick(s, ['city', 'city_name']))),
      displayName: displayCity(str(pick(s, ['display_name', 'name']))),
      zoneCount: Number(pick(s, ['zone_count']) ?? zones.length) || 0,
      itemCount: Number(pick(s, ['item_count', 'count']) ?? 0) || 0,
      zones: zones.map((zr) => {
        const z = (zr || {}) as Record<string, unknown>
        const shelves = Array.isArray(z.shelves) ? z.shelves : []
        return {
          id: str(pick(z, ['id'])),
          name: str(pick(z, ['name'])) || '—',
          itemCount: Number(pick(z, ['item_count', 'count']) ?? 0) || 0,
          shelves: shelves.map((hr) => {
            const h = (hr || {}) as Record<string, unknown>
            return {
              id: str(pick(h, ['id'])),
              name: str(pick(h, ['name'])) || '—',
              type: str(pick(h, ['type'])) || 'dry',
              typeLabel: str(pick(h, ['type_label', 'type'])),
              itemCount: Number(pick(h, ['item_count', 'count']) ?? 0) || 0,
            }
          }),
        }
      }),
    }
  })
  const ptRaw = Array.isArray(d.portable_storage) ? d.portable_storage : Array.isArray(d.portable) ? d.portable : []
  const portable: LocPortable[] = ptRaw.map((raw) => {
    const u = (raw || {}) as Record<string, unknown>
    return {
      id: str(pick(u, ['id'])),
      tag: str(pick(u, ['tag', 'code', 'reference', 'name'])),
      name: str(pick(u, ['name', 'display_name', 'tag'])),
      type: str(pick(u, ['type'])) || 'dry',
      typeLabel: str(pick(u, ['type_label', 'type'])),
      itemCount: Number(pick(u, ['item_count', 'count']) ?? 0) || 0,
      city: displayCity(str(pick(u, ['city', 'city_name']))),
      size: str(pick(u, ['size', 'size_label'])),
    }
  })
  return { warehouses, portable }
}

export function normalizeFlowList(data: unknown): FlowListPage | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const list = (d.requests || d.items || d.records) as unknown
  if (!Array.isArray(list)) return null
  const rows: FlowRowData[] = list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    const so = (r.status && typeof r.status === 'object' ? r.status : {}) as Record<string, unknown>
    return {
      id: str(pick(r, ['id'])),
      reference: str(pick(r, ['reference', 'ref', 'name', 'id'])),
      product: str(pick(r, ['product', 'product_name', 'name'])) || '—',
      productDetail: str(pick(r, ['product_detail', 'detail'])),
      requestedBy: str(pick(r, ['requested_by', 'requester', 'created_by'])),
      detail: displayCity(str(pick(r, ['route', 'store_at', 'from_location', 'to_location', 'location']))),
      from: displayCity(str(pick(r, ['from_location', 'from_shelf', 'source_location']))),
      to: displayCity(str(pick(r, ['to_location', 'store_at', 'destination_location', 'to_shelf']))),
      storage: str(pick(r, ['storage', 'storage_type'])),
      qty: Number(pick(r, ['req_qty', 'qty', 'quantity']) ?? 0) || 0,
      statusValue: str(so.value) || str(r.status),
      statusLabel: str(so.label) || str(so.value) || str(r.status),
      date: str(pick(r, ['date', 'created', 'createdAt'])),
      photos: savedPhotos(Array.isArray(r.photos) ? r.photos : r.images),
      itemId: idOf(pick(r, ['item_id', 'product_id', 'item', 'product'])),
      categoryId: idOf(pick(r, ['product_category_id', 'category_id'])) || idOf(pick(r, ['category', 'product_category'])),
      category: str(pick(r, ['category', 'product_category', 'category_name'])),
      color: str(pick(r, ['color', 'colour'])),
      serial: str(pick(r, ['serial_number', 'serial'])),
      lotNumber: str(pick(r, ['lot_number', 'lot_name', 'lot'])),
      lotExpiry: str(pick(r, ['lot_expiry', 'expiry_date', 'expiry'])).slice(0, 10),
      shelfId: idOf(pick(r, ['shelf_id', 'to_shelf_id', 'location_id'])),
      portableId: idOf(pick(r, ['portable_storage_id', 'portable_id', 'portable_unit_id', 'portable_storage', 'portable_unit'])),
      locationDetails: str(pick(r, ['location_details', 'location_detail'])),
      fromShelfId: idOf(pick(r, ['from_shelf_id', 'source_shelf_id'])),
      trackPieces: !!r.track_pieces,
      pieceCount: Number(r.piece_count ?? 0) || 0,
      pieces: pieceRefs(r.pieces),
    }
  })
  const counts =(d.counts && typeof d.counts === 'object' ? d.counts : {}) as Record<string, unknown>
  const pg = (d.pagination && typeof d.pagination === 'object' ? d.pagination : d) as Record<string, unknown>
  const pageSize = Number(pick(pg, ['page_size', 'pageSize', 'limit']) ?? rows.length) || rows.length || 20
  const total = Number(pick(pg, ['total', 'total_count', 'count']) ?? rows.length) || rows.length
  return {
    counts: {
      total: Number(counts.total ?? total) || 0,
      pending: Number(counts.pending ?? 0) || 0,
      approved: Number(counts.approved ?? 0) || 0,
      fulfilled: Number(counts.fulfilled ?? 0) || 0,
      rejected: Number(counts.rejected ?? 0) || 0,
    },
    rows,
    page: Number(pick(pg, ['page', 'current_page']) ?? 1) || 1,
    pageSize,
    total,
    totalPages: Number(pick(pg, ['total_pages', 'pages', 'page_count']) ?? Math.max(1, Math.ceil(total / (pageSize || 1)))) || 1,
  }
}

export interface ItemLot {
  id: string
  code: string
  qty: number
  expiry: string
  received: string
  shelfId: string // shelf the lot sits on, when the backend reports it
}
export interface ItemActivity {
  type: string
  status: string
  qty: number
  date: string
}
export interface ItemDetail {
  id: string
  code: string
  name: string
  photos: string[]
  description: string
  category: string
  statusValue: string
  statusLabel: string
  qty: number
  uom: string
  assetType: string
  storage: string
  location: string
  city: string
  custodian: string
  lastMovement: string
  shelfId: string
  trackExpiry: boolean
  trackPieces: boolean
  mskuCounts: { inStorage: number; checkedOut: number; expected: number; damaged: number } | null
  sku: string // the SKU the pieces are numbered under (e.g. GDC-CHAIR → GDC-CHAIR-001)
  lots: ItemLot[]
  portableUnit: string // backend reference of the portable unit (e.g. W12213), when storage is portable
  stockByLocation: { shelfId: string; shelf: string; zone: string; site: string; city: string; full: string; qty: number }[]
  activity: ItemActivity[]
}

// Tolerant normaliser — the backend field names aren't finalised on staging yet,
// so we read the most likely keys and degrade gracefully.
export interface CatalogItem {
  id: string
  name: string
  code: string
  category: string
  categoryId: string
  city: string
  location: string
  storage: string
  qty: number
  uom: string
  status: string
  trackExpiry: boolean
  trackPieces: boolean
  portableId: string // the unit this item is in; blank for warehouse items
  expiry: string // nearest lot expiry (yyyy-mm-dd), when the backend supplies it
  expired: boolean // backend-provided expired flag, when present
}
export interface CatalogPage {
  items: CatalogItem[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

// Coerce any value (string / number / false / {name|label} object) to a display string.
function str(v: unknown): string {
  if (v == null || v === false) return ''
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    return str(o.name ?? o.label ?? o.display_name ?? o.value ?? '')
  }
  return String(v)
}
// Display-only fixes for city names misspelled in the backend data (e.g. "Riyad Tuwaiq").
// Applied when backend text is read for display. Never apply it to a value that is sent
// back to the backend by name (the Locations city list keeps the raw name for that).
// Whole words only, so a correct "Riyadh" is left alone.
const CITY_FIXES: [RegExp, string][] = [[/\bRiyad\b/gi, 'Riyadh']]
export function displayCity(text: string): string {
  return CITY_FIXES.reduce((s, [re, to]) => s.replace(re, to), text)
}

// Does an item's location text name this portable unit? The catalog API can't filter by
// unit, so match the unit's code (e.g. "120014", "W12281") as a whole token in the
// location ("W12281 · Large Portable Storage") — a substring match would let "W1228"
// or an item code containing the digits slip through.
export function inPortableUnit(location: string, unitRef: string): boolean {
  const ref = unitRef.trim()
  if (!ref) return false
  const esc = ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, 'i').test(location)
}

// A machine code (e.g. "in_storage") from a bare string or a {value, label} object — never the
// label, which is translated when the app is in Arabic.
function codeOf(v: unknown): string {
  if (v == null || v === false) return ''
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    return codeOf(o.value ?? o.code ?? o.key ?? o.name ?? '')
  }
  return String(v)
}
// an id from a bare number/string or from an {id, name} object
function idOf(v: unknown): string {
  if (v == null || v === false) return ''
  if (typeof v === 'object') return idOf((v as Record<string, unknown>).id)
  return typeof v === 'number' || /^\d+$/.test(String(v)) ? String(v) : ''
}
function pick(o: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (o[k] != null && o[k] !== false) return o[k]
  return undefined
}

// True when an item's stock is past expiry. Uses the backend `expired` flag when
// present, else compares the nearest expiry date to `today` (local yyyy-mm-dd).
export function isExpired(i: { expired?: boolean; expiry?: string }, today: string): boolean {
  if (i.expired) return true
  return !!i.expiry && i.expiry < today
}

// Every catalog item matching `params`, fetched page by page. For client-side filters the
// backend can't do (e.g. by portable unit), which must see the whole list, not one page.
// Returns null when the first page fails; a later page failing returns what was gathered.
export async function getAllCatalog(token: string, params: Omit<CatalogParams, 'page' | 'page_size'>): Promise<CatalogItem[] | null> {
  const PAGE = 100
  const MAX_PAGES = 50 // safety stop: 5,000 items
  const all: CatalogItem[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await getCatalog(token, { ...params, page, page_size: PAGE })
    const norm = res.ok ? normalizeCatalog(res.data) : null
    if (!norm) return page === 1 ? null : all
    all.push(...norm.items)
    if (norm.items.length === 0 || page >= norm.totalPages || all.length >= norm.total) break
  }
  return all
}

export function normalizeCatalog(data: unknown): CatalogPage | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const list = (d.items || d.records || d.results || d.products) as unknown
  if (!Array.isArray(list)) return null
  const items: CatalogItem[] = list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    return {
      id: str(pick(r, ['id', 'product_id', 'reference', 'code'])),
      name: str(pick(r, ['name', 'product_name', 'display_name'])) || '—',
      code: str(pick(r, ['reference', 'code', 'ref', 'default_code', 'id'])),
      category: str(pick(r, ['category', 'category_name', 'categ'])),
      categoryId: str((r.category && typeof r.category === 'object' ? (r.category as Record<string, unknown>).id : pick(r, ['category_id', 'categ_id']))),
      city: displayCity(str(pick(r, ['city', 'city_name']))),
      location: displayCity(str(pick(r, ['location', 'location_name', 'shelf', 'shelf_name']))),
      storage: str(pick(r, ['storage', 'storage_type'])),
      qty: Number(pick(r, ['qty_on_hand', 'qty', 'quantity', 'on_hand', 'available']) ?? 0) || 0,
      uom: str(pick(r, ['uom', 'unit', 'uom_name'])),
      status: codeOf(pick(r, ['status', 'state'])),
      trackExpiry: !!(r.track_expiry ?? r.tracks_expiry),
      trackPieces: !!r.track_pieces,
      portableId: idOf(r.portable_storage_id),
      expiry: str(pick(r, ['nearest_expiry_date', 'expiry_date', 'expiry', 'nearest_expiry'])),
      expired: !!(r.is_expired ?? r.expired),
    }
  })
  // pagination may be nested under `pagination` or live at the top level
  const pg = (d.pagination && typeof d.pagination === 'object' ? d.pagination : d) as Record<string, unknown>
  const page = Number(pick(pg, ['page', 'current_page']) ?? 1) || 1
  const pageSize = Number(pick(pg, ['page_size', 'pageSize', 'limit']) ?? items.length) || items.length || 20
  const total = Number(pick(pg, ['total', 'total_count', 'count']) ?? items.length) || items.length
  const totalPages = Number(pick(pg, ['total_pages', 'pages', 'page_count']) ?? Math.max(1, Math.ceil(total / (pageSize || 1)))) || 1
  return { items, page, pageSize, total, totalPages }
}

// Photos may arrive as data-URLs, http(s)/relative URLs, bare base64, or {url|image} objects.
function photoSrc(el: unknown): string {
  if (!el) return ''
  if (typeof el === 'string') {
    if (/^(data:|https?:|\/)/i.test(el)) return el
    return `data:image/png;base64,${el}` // bare base64 — browsers sniff the real type
  }
  if (typeof el === 'object') {
    const o = el as Record<string, unknown>
    return photoSrc(o.url ?? o.image ?? o.src ?? o.image_url ?? o.data ?? o.thumbnail ?? '')
  }
  return ''
}

export function normalizeItem(data: unknown): ItemDetail | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.id == null && d.name == null) return null
  const status = (d.status || {}) as Record<string, unknown>
  const assetType = (d.asset_type || {}) as Record<string, unknown>
  const loc = (d.location || {}) as Record<string, unknown>
  const locDisplay = displayCity(str(loc.display) || [str(loc.city), str(loc.site), str(loc.zone), str(loc.shelf)].filter(Boolean).join(' · '))
  const photos = (Array.isArray(d.photos) ? d.photos : []).map(photoSrc).filter(Boolean)
  const lotsRaw = Array.isArray(d.lots) ? d.lots : []
  const sblRaw = Array.isArray(d.stock_by_location) ? d.stock_by_location : []
  const actRaw = Array.isArray(d.activity) ? d.activity : []
  return {
    id: str(pick(d, ['id', 'product_id', 'reference'])),
    code: str(pick(d, ['reference', 'code', 'id'])),
    name: str(pick(d, ['name', 'display_name'])) || '—',
    photos,
    description: str(d.description),
    category: str(d.category),
    statusValue: str(status.value) || str(d.status),
    statusLabel: str(status.label) || str(status.value) || str(d.status),
    qty: Number(pick(d, ['quantity_on_hand', 'qty_on_hand', 'qty', 'quantity']) ?? 0) || 0,
    uom: str(pick(d, ['unit_label', 'uom', 'unit'])),
    assetType: str(assetType.label) || str(assetType.value),
    storage: str(d.storage),
    location: locDisplay,
    city: displayCity(str(loc.city)),
    custodian: str(d.custodian),
    lastMovement: str(d.last_movement),
    shelfId: str(pick(loc, ['shelf_id', 'shelfId'])),
    portableUnit: str(pick(loc, ['portable_unit', 'reference', 'portable_reference'])),
    trackExpiry: !!d.track_expiry,
    trackPieces: !!d.track_pieces,
    mskuCounts:
      d.msku_counts && typeof d.msku_counts === 'object'
        ? (() => {
            const c = d.msku_counts as Record<string, unknown>
            return { inStorage: Number(c.in_storage ?? 0) || 0, checkedOut: Number(c.checked_out ?? 0) || 0, expected: Number(c.expected ?? 0) || 0, damaged: Number(c.damaged ?? 0) || 0 }
          })()
        : null,
    sku: str(pick(d, ['sku', 'serial_number'])),
    stockByLocation: sblRaw.map((raw) => {
      const r = (raw || {}) as Record<string, unknown>
      return {
        shelfId: str(pick(r, ['shelf_id', 'shelfId'])),
        shelf: str(pick(r, ['shelf', 'location', 'name', 'display'])),
        zone: str(pick(r, ['zone', 'zone_name'])),
        site: str(pick(r, ['site', 'site_name'])),
        city: displayCity(str(pick(r, ['city', 'city_name']))),
        full: displayCity(str(pick(r, ['shelf_complete_name', 'complete_name', 'display']))),
        qty: Number(pick(r, ['quantity', 'qty', 'qty_on_hand']) ?? 0) || 0,
      }
    }),
    lots: lotsRaw.map((raw) => {
      const r = (raw || {}) as Record<string, unknown>
      return {
        id: str(pick(r, ['id', 'lot_id'])),
        code: str(pick(r, ['code', 'lot', 'name', 'reference', 'lot_name', 'lot_number'])),
        qty: Number(pick(r, ['qty', 'quantity', 'qty_on_hand']) ?? 0) || 0,
        expiry: str(pick(r, ['expiry', 'expiry_date', 'expiration', 'nearest_expiry_date'])),
        received: str(pick(r, ['received', 'received_date', 'date', 'created'])),
        shelfId: str(pick(r, ['shelf_id', 'shelfId'])),
      }
    }),
    activity: actRaw.map((raw) => {
      const r = (raw || {}) as Record<string, unknown>
      return {
        type: codeOf(pick(r, ['type', 'kind'])),
        status: codeOf(pick(r, ['status', 'state'])),
        qty: Number(pick(r, ['quantity', 'qty']) ?? 0) || 0,
        date: str(pick(r, ['date', 'created', 'time'])),
      }
    }),
  }
}

// Map a backend `position` string onto our 4-tier role model.
export function roleFromPosition(position: unknown): RoleKey | null {
  const raw = (position ?? '').toString().toLowerCase()
  if (!raw) return null
  if (raw.includes('admin') || raw.includes('مدير')) return 'admin'
  if (raw.includes('super') || raw.includes('مشرف')) return 'supervisor'
  if (raw.includes('officer') || raw.includes('أمين') || raw.includes('امين')) return 'officer'
  if (raw.includes('view') || raw.includes('مطّلع') || raw.includes('مطلع')) return 'viewer'
  return null
}
export function mapRole(data: VerifyData | undefined): RoleKey | null {
  return roleFromPosition(data?.position)
}

// Inverse of roleFromPosition: the exact backend `position` string to send when
// creating / updating a user. The backend matches on these full labels, not the
// short role keys (e.g. admin must be "Administrator Full", not "admin").
const ROLE_POSITION: Record<RoleKey, string> = {
  admin: 'Administrator',
  supervisor: 'Supervisor',
  officer: 'Officer',
  viewer: 'Viewer',
}
export function positionFromRole(role: RoleKey): string {
  return ROLE_POSITION[role]
}

// ---- location access (limit a user to assigned warehouses / portable units) ----
// restricted:false = sees the whole company (always so for administrators).
// restricted:true  = sees only the ids listed; both empty = sees nothing (empty ≠ "all").
// Ids come from /inventory/locations: warehouses[].id and portable_storage[].id.
export interface LocationAccess {
  restricted: boolean
  warehouseIds: number[]
  portableIds: number[]
}
export const OPEN_ACCESS: LocationAccess = { restricted: false, warehouseIds: [], portableIds: [] }

export function normalizeAccess(v: unknown): LocationAccess | null {
  if (!v || typeof v !== 'object') return null
  const a = v as Record<string, unknown>
  const ids = (x: unknown) => (Array.isArray(x) ? x.map((n) => Number(idOf(n))).filter((n) => n > 0) : [])
  return { restricted: a.restricted === true, warehouseIds: ids(a.warehouse_ids), portableIds: ids(a.portable_storage_ids) }
}

// The location_access body to save. Each list replaces the saved one, and a bare
// {restricted:true} would revive old assignments — so when on, always send all three keys.
export function accessBody(a: LocationAccess) {
  return a.restricted
    ? { restricted: true, warehouse_ids: a.warehouseIds, portable_storage_ids: a.portableIds }
    : { restricted: false }
}

// a restricted user with nothing assigned gets empty lists everywhere
export function hasNoLocations(a: LocationAccess | null | undefined): boolean {
  return !!a?.restricted && a.warehouseIds.length === 0 && a.portableIds.length === 0
}

// ---- users -----------------------------------------------------------------
export interface RemoteUser {
  id: string
  name: string
  email: string
  mobile: string
  role: RoleKey | null
  positionLabel: string
  status: string
  initials: string
  access: LocationAccess | null // null when the backend doesn't send it
}
export function getUsers(token: string): Promise<ApiResult<Record<string, unknown>>> {
  return post('/inventory/users', {}, token)
}
export interface UserCreateBody {
  name: string
  email: string
  position: string
  phone: string // full international form, e.g. "966500000000"
  country_code: string // "966"
  number: string // local part, e.g. "500000000"
  location_access?: ReturnType<typeof accessBody> // administrators only; leave out otherwise (403)
}
export function createUser(token: string, body: UserCreateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/users/create', body, token)
}
export interface UserUpdateBody {
  user_id: number
  name: string
  position: string
  email: string
  phone: string // full international form, e.g. "966500000000"
  location_access?: ReturnType<typeof accessBody> // administrators only; leave out otherwise (403)
}
export function updateUser(token: string, body: UserUpdateBody): Promise<ApiResult<unknown>> {
  return post('/inventory/users/update', body, token)
}
export function setUserActive(token: string, userId: number, active: boolean): Promise<ApiResult<unknown>> {
  return post('/inventory/users/set-active', { user_id: userId, active }, token)
}
export function normalizeUsers(data: unknown): RemoteUser[] | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const list = (d.users || d.records || d.items || (Array.isArray(d) ? d : null)) as unknown
  if (!Array.isArray(list)) return null
  return list.map((raw) => {
    const r = (raw || {}) as Record<string, unknown>
    const name = str(pick(r, ['name', 'display_name', 'full_name'])) || '—'
    const position = pick(r, ['position', 'role', 'position_label', 'job_title'])
    const initials =
      str(pick(r, ['initials'])) ||
      name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    const activeFlag = r.active ?? r.is_active
    const statusStr = str(pick(r, ['status', 'state']))
    const status =
      activeFlag === false ? 'inactive' : activeFlag === true ? 'active' : statusStr || 'active'
    return {
      id: str(pick(r, ['id', 'user_id', 'partner_id'])),
      name,
      email: str(pick(r, ['email', 'login', 'work_email'])),
      mobile: str(pick(r, ['mobile', 'phone', 'mobile_number', 'phone_number'])),
      role: roleFromPosition(position),
      positionLabel: str(pick(r, ['position_label', 'position', 'role_label', 'role'])),
      status,
      initials: initials || '—',
      access: normalizeAccess(r.location_access),
    }
  })
}
