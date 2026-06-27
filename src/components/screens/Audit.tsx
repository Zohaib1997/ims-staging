import { useEffect, useState } from 'react'
import { ROLES } from '../../portal/data'
import { getAudit, normalizeAudit, type AuditPage } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconLockSmall } from '../../portal/icons'
import Pagination from '../Pagination'
import { usePaged } from '../usePaged'

const GRID = '160px 150px 1fr 130px'
const PAGE_SIZE = 10
const API_PAGE_SIZE = 20

// Format an ISO timestamp ("2026-06-24T18:54:59") to "24 Jun, 18:54".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function fmtTime(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(iso)
  if (!m) return iso
  const [, , mo, da, hh, mm] = m
  return `${Number(da)} ${MONTHS[Number(mo) - 1] || ''}, ${hh}:${mm}`
}

export default function Audit() {
  const p = usePortal()
  const { state, ar, t, apiAuth } = p
  const token = state.session?.token

  const kindMeta: Record<string, [string, string, string]> = {
    request: [t.kRequest, '#FBEFD8', '#A9690A'],
    approval: [t.kApproval, '#E5EEF7', '#2C6BA8'],
    movement: [t.kMovement, '#E3F3EB', '#0F7A52'],
    rejection: [t.kRejection, '#F8E5E5', '#C23B3B'],
    writeoff: [t.kWriteoff, '#F8E5E5', '#C23B3B'],
  }

  // ---- live audit trail (server-side filter + paging) ----
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [apiPage, setApiPage] = useState(1)
  const [remote, setRemote] = useState<AuditPage | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => (apiAuth && token ? 'loading' : 'ready'))
  useEffect(() => {
    if (!apiAuth || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getAudit(token, {
        page: apiPage,
        page_size: API_PAGE_SIZE,
        event_type: typeFilter === 'all' ? undefined : typeFilter,
      })
      if (cancelled) return
      const norm = res.ok ? normalizeAudit(res.data) : null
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
  }, [apiAuth, token, typeFilter, apiPage, state.dataNonce])

  const loading = phase === 'loading'
  const usingRemote = remote !== null

  // ---- demo dataset (fallback / offline) ----
  const demo = typeFilter === 'all' ? state.audit : state.audit.filter((a) => a.kind === typeFilter)
  const paged = usePaged(demo, PAGE_SIZE, `${typeFilter}|${state.lang}`)

  const typeOptions = [
    { id: 'all', label: t.allTypes },
    { id: 'request', label: t.kRequest },
    { id: 'approval', label: t.kApproval },
    { id: 'movement', label: t.kMovement },
    { id: 'rejection', label: t.kRejection },
  ]

  const selectStyle = {
    height: 42, border: '1px solid #E2E9EE', borderRadius: 10, padding: '0 34px 0 13px',
    fontSize: 13.5, color: '#112A38', background: '#fff', cursor: 'pointer', minWidth: 160,
  } as const

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navAudit}</h1>
          <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>{t.auditSub}</p>
        </div>
        <div
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: '#ECF7F1',
            border: '1px solid #D2EADD', borderRadius: 10, color: '#0F7A52', fontSize: 12.5, fontWeight: 600,
          }}
        >
          <IconLockSmall />
          {t.immutable}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <select
          value={typeFilter}
          onChange={(e) => { setTypeFilter(e.target.value); setApiPage(1); paged.setPage(0) }}
          style={selectStyle}
        >
          {typeOptions.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: 720 }}>
        <div
          style={{
            display: 'grid', gridTemplateColumns: GRID, gap: 16, padding: '13px 22px', background: '#F6F9FB',
            borderBottom: '1px solid #E8EEF2', fontSize: 11.5, fontWeight: 700, letterSpacing: '.4px',
            textTransform: 'uppercase', color: '#8195a1',
          }}
        >
          <span>{t.colTime}</span>
          <span>{t.colActor}</span>
          <span>{t.colAction}</span>
          <span>{t.colType}</span>
        </div>

        {loading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: GRID, gap: 16, padding: '15px 22px', borderBottom: '1px solid #F2F5F7', alignItems: 'center' }}>
              <span className="rp-skel" style={{ height: 12, width: '80%' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="rp-skel" style={{ width: 24, height: 24, borderRadius: 6, flexShrink: 0 }} />
                <span className="rp-skel" style={{ height: 12, width: '60%' }} />
              </div>
              <span className="rp-skel" style={{ height: 12, width: '90%' }} />
              <span className="rp-skel" style={{ height: 18, width: 70, borderRadius: 999 }} />
            </div>
          ))
        ) : usingRemote ? (
          remote!.rows.length === 0 ? (
            <div style={{ padding: 56, textAlign: 'center', color: '#9aabb6' }}>{t.noResults}</div>
          ) : (
            remote!.rows.map((a) => {
              const km = kindMeta[a.type] || [a.typeLabel || a.type, '#EEF3F6', '#5b7280']
              return (
                <div
                  key={a.id}
                  style={{
                    display: 'grid', gridTemplateColumns: GRID, gap: 16, padding: '14px 22px',
                    borderBottom: '1px solid #F2F5F7', alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: 12.5, color: '#7e93a0', fontVariantNumeric: 'tabular-nums' }}>{fmtTime(a.time)}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 24, height: 24, borderRadius: 6, background: '#E5EDF2', color: '#3A6480', display: 'flex',
                        alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0,
                      }}
                    >
                      {a.initials || a.actor.slice(0, 1).toUpperCase()}
                    </span>
                    <span style={{ fontSize: 12.5, color: '#1c3a4a', fontWeight: 600 }}>{a.actor}</span>
                  </span>
                  <span style={{ fontSize: 13, color: '#2c4654' }}>{a.action || '—'}</span>
                  <span>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: km[1], color: km[2] }}>
                      {km[0]}
                    </span>
                  </span>
                </div>
              )
            })
          )
        ) : (
          paged.pageItems.map((a) => {
            const r = ROLES[a.role]
            const km = kindMeta[a.kind] || [a.kind, '#EEF3F6', '#5b7280']
            return (
              <div
                key={a.id}
                style={{
                  display: 'grid', gridTemplateColumns: GRID, gap: 16, padding: '14px 22px',
                  borderBottom: '1px solid #F2F5F7', alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 12.5, color: '#7e93a0', fontVariantNumeric: 'tabular-nums' }}>{a.time}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      width: 24, height: 24, borderRadius: 6, background: r.tint, color: r.color, display: 'flex',
                      alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0,
                    }}
                  >
                    {r.initials}
                  </span>
                  <span style={{ fontSize: 12.5, color: '#1c3a4a', fontWeight: 600 }}>{a.actor}</span>
                </span>
                <span style={{ fontSize: 13, color: '#2c4654' }}>{ar ? a.ar : a.en}</span>
                <span>
                  <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: km[1], color: km[2] }}>
                    {km[0]}
                  </span>
                </span>
              </div>
            )
          })
        )}
        </div>
        </div>
        {loading ? null : usingRemote ? (
          <Pagination
            page={Math.max(0, remote!.page - 1)}
            pageCount={remote!.totalPages}
            total={remote!.total}
            start={(remote!.page - 1) * remote!.pageSize}
            end={(remote!.page - 1) * remote!.pageSize + remote!.rows.length}
            onPage={(pp) => setApiPage(pp + 1)}
          />
        ) : (
          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            start={paged.start}
            end={paged.end}
            onPage={paged.setPage}
          />
        )}
      </div>
    </div>
  )
}
