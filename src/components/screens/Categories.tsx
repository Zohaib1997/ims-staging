import { useEffect, useState } from 'react'
import { CATAR, CATCOLOR } from '../../portal/data'
import { createCategory, deleteCategory, getCategories, normalizeCategories, updateCategory, type Category } from '../../portal/api'
import { usePortal } from '../../portal/usePortal'
import { IconPencil, IconPlus, IconTag, IconTrash } from '../../portal/icons'
import Spinner from '../Spinner'

export default function Categories() {
  const p = usePortal()
  const { ar, t, accent, accentDark, apiAuth, permissions } = p
  const token = p.state.session?.token
  const canManage = permissions.canManageCategories

  const liveCat = apiAuth && !!token
  const [remote, setRemote] = useState<Category[] | null>(null)
  const [loading, setLoading] = useState(liveCat)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [track, setTrack] = useState(false)
  const [busy, setBusy] = useState(false)
  // inline rename + delete-confirm, keyed by category id (live + manage only)
  const [editId, setEditId] = useState('')
  const [editName, setEditName] = useState('')
  const [editTrack, setEditTrack] = useState(false)
  const [confirmDel, setConfirmDel] = useState('')
  const [actBusy, setActBusy] = useState(false)

  const refetch = async () => {
    if (!token) return
    const res = await getCategories(token)
    if (res.ok) {
      const n = normalizeCategories(res.data)
      if (n) setRemote(n)
    }
  }
  useEffect(() => {
    if (!liveCat || !token) return
    let cancelled = false
    ;(async () => {
      const res = await getCategories(token)
      if (cancelled) return
      if (res.ok) {
        const n = normalizeCategories(res.data)
        if (n) setRemote(n)
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [liveCat, token])

  const using = liveCat && remote !== null

  // unified list
  const list: Category[] = using
    ? remote!
    : Object.keys(CATCOLOR).map((c) => ({ id: c, name: ar ? CATAR[c] || c : c, trackExpiry: c === 'Food & Beverages' }))

  const colorOf = (catName: string) => CATCOLOR[catName.replace(/\s+/g, ' ').trim()] || '#5b7280'
  const tint = (hex: string) => `${hex}1f`

  const submit = async () => {
    const n = name.trim()
    if (!n || busy) return
    if (liveCat && token) {
      setBusy(true)
      const res = await createCategory(token, { name: n, track_expiry: track })
      setBusy(false)
      if (res.ok) {
        setAdding(false)
        setName('')
        setTrack(false)
        await refetch()
        p.toast(ar ? 'تم إنشاء الفئة' : 'Category created')
      } else {
        p.toast(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
      }
    } else {
      // demo: no-op persistence, just acknowledge
      setAdding(false)
      setName('')
      setTrack(false)
      p.toast(ar ? 'تم إنشاء الفئة' : 'Category created')
    }
  }

  const startEdit = (c: Category) => { setConfirmDel(''); setEditId(c.id); setEditName(c.name); setEditTrack(c.trackExpiry) }
  const saveEdit = async () => {
    const n = editName.trim()
    if (!n || actBusy || !token) return
    setActBusy(true)
    const res = await updateCategory(token, { category_id: Number(editId), name: n, track_expiry: editTrack })
    setActBusy(false)
    if (res.ok) {
      setEditId('')
      await refetch()
      p.toast(t.updated)
    } else {
      p.toast(res.error || (ar ? 'تعذّر الحفظ' : 'Could not save'))
    }
  }
  const doDelete = async (id: string) => {
    if (!token || actBusy) return
    setActBusy(true)
    const res = await deleteCategory(token, Number(id))
    setActBusy(false)
    setConfirmDel('')
    if (res.ok) {
      await refetch()
      p.toast(t.deleted)
    } else {
      // 409 (category in use by items) surfaces its message here
      p.toast(res.error || (ar ? 'تعذّر الحذف' : 'Could not delete'))
    }
  }

  const inputStyle = { width: '100%', height: 42, border: '1px solid #E2E9EE', borderRadius: 9, padding: '0 13px', fontSize: 13.5, color: '#112A38', background: '#fff', outline: 'none' } as const
  const ghostBtn = { border: '1px solid #E2E9EE', background: '#fff', fontSize: 11.5, fontWeight: 600, padding: '5px 10px', borderRadius: 7, cursor: 'pointer', whiteSpace: 'nowrap' } as const
  const iconBtn = { width: 30, height: 30, borderRadius: 7, border: '1px solid #E2E9EE', background: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 } as const

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', animation: 'rpFadeUp .25s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0 }}>{t.navCategories}</h1>
          <p style={{ color: '#5E7686', fontSize: 14, margin: '5px 0 0' }}>{t.categoriesSub}</p>
        </div>
        {canManage && !adding && (
          <button
            onClick={() => { setName(''); setTrack(false); setAdding(true) }}
            style={{ border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 14, padding: '11px 18px', borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <IconPlus />
            {t.addCategory}
          </button>
        )}
      </div>

      <div style={{ background: '#fff', border: '1px solid #E8EEF2', borderRadius: 14, overflow: 'hidden' }}>
        {canManage && adding && (
          <div style={{ padding: '16px 22px', borderBottom: '1px solid #EEF2F5', background: '#F4FBFE', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.categoryName}</label>
              <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder={t.categoryNamePlaceholder} autoFocus style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5b7280', marginBottom: 6 }}>{t.trackExpiryLabel}</label>
              <button
                onClick={() => setTrack((v) => !v)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 9, height: 42, padding: '0 13px', border: '1px solid #E2E9EE', borderRadius: 9, background: '#fff', cursor: 'pointer' }}
              >
                <span style={{ width: 40, height: 23, borderRadius: 999, background: track ? accent : '#dde6eb', position: 'relative', flexShrink: 0, transition: 'background .15s' }}>
                  <span style={{ position: 'absolute', top: 3, width: 17, height: 17, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', ...(track ? (ar ? { right: 3 } : { left: 20 }) : ar ? { right: 20 } : { left: 3 }) }} />
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, color: track ? accentDark : '#7e93a0' }}>{track ? t.tracksExpiry : t.noExpiry}</span>
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={submit} disabled={busy} style={{ flex: 1, border: 'none', background: accent, color: '#042331', fontWeight: 700, fontSize: 13.5, padding: '11px', borderRadius: 9, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
                {busy && <Spinner size={14} />}
                {t.createCategory}
              </button>
              <button onClick={() => setAdding(false)} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#5b7280', fontSize: 13.5, padding: '11px 14px', borderRadius: 9, cursor: 'pointer' }}>
                {t.cancel}
              </button>
            </div>
          </div>
        )}

        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '15px 22px', borderBottom: '1px solid #F2F5F7' }}>
                <span className="rp-skel" style={{ width: 38, height: 38, borderRadius: 10 }} />
                <span className="rp-skel" style={{ height: 13, width: '40%' }} />
                <span className="rp-skel" style={{ height: 20, width: 90, borderRadius: 999, marginInlineStart: 'auto' }} />
              </div>
            ))
          : list.map((c) => {
              const col = colorOf(c.name)
              const editing = editId === c.id
              const manage = using && canManage
              return (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 22px', borderBottom: '1px solid #F2F5F7' }}>
                  <span style={{ width: 38, height: 38, borderRadius: 10, background: tint(col), color: col, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <IconTag size={18} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {editing ? (
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditId('') }}
                        autoFocus
                        style={{ ...inputStyle, height: 36, maxWidth: 320 }}
                      />
                    ) : (
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#1c3a4a' }}>{c.name}</div>
                    )}
                  </div>
                  {manage && editing ? (
                    <button
                      onClick={() => setEditTrack((v) => !v)}
                      title={t.trackExpiryLabel}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px', border: '1px solid #E2E9EE', borderRadius: 999, background: '#fff', cursor: 'pointer', flexShrink: 0 }}
                    >
                      <span style={{ width: 34, height: 20, borderRadius: 999, background: editTrack ? accent : '#dde6eb', position: 'relative', flexShrink: 0, transition: 'background .15s' }}>
                        <span style={{ position: 'absolute', top: 3, width: 14, height: 14, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,0.2)', ...(editTrack ? (ar ? { right: 3 } : { left: 17 }) : ar ? { right: 17 } : { left: 3 }) }} />
                      </span>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: editTrack ? accentDark : '#7e93a0', whiteSpace: 'nowrap' }}>{editTrack ? t.tracksExpiry : t.noExpiry}</span>
                    </button>
                  ) : (
                    <span
                      style={{
                        fontSize: 11.5, fontWeight: 600, padding: '4px 11px', borderRadius: 999,
                        background: c.trackExpiry ? '#E3F3EB' : '#EEF2F5',
                        color: c.trackExpiry ? '#0F7A52' : '#7e93a0',
                      }}
                    >
                      {c.trackExpiry ? t.tracksExpiry : t.noExpiry}
                    </span>
                  )}
                  {manage && editing ? (
                    <span style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                      <button onClick={saveEdit} disabled={actBusy || !editName.trim()} style={{ ...ghostBtn, border: 'none', background: accent, color: '#042331', opacity: actBusy || !editName.trim() ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {actBusy && <Spinner size={11} />}
                        {t.save}
                      </button>
                      <button onClick={() => setEditId('')} style={ghostBtn}>{t.cancel}</button>
                    </span>
                  ) : manage && confirmDel === c.id ? (
                    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                      <button onClick={() => doDelete(c.id)} disabled={actBusy} style={{ ...ghostBtn, border: 'none', background: '#C23B3B', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {actBusy && <Spinner size={11} />}
                        {t.delete}
                      </button>
                      <button onClick={() => setConfirmDel('')} style={ghostBtn}>{t.cancel}</button>
                    </span>
                  ) : manage ? (
                    <span style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                      <button onClick={() => startEdit(c)} title={t.edit} aria-label={t.edit} className="rp-icon-btn" style={iconBtn}>
                        <IconPencil size={14} stroke="#5b7280" />
                      </button>
                      <button onClick={() => { setEditId(''); setConfirmDel(c.id) }} title={t.delete} aria-label={t.delete} className="rp-icon-btn" style={iconBtn}>
                        <IconTrash size={14} stroke="#C23B3B" />
                      </button>
                    </span>
                  ) : null}
                </div>
              )
            })}
        {!loading && list.length === 0 && <div style={{ padding: 56, textAlign: 'center', color: '#9aabb6' }}>{t.noResults}</div>}
      </div>
    </div>
  )
}
