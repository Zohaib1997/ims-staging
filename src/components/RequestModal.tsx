import type { CSSProperties, ReactNode } from 'react'
import { CATCOLOR } from '../portal/data'
import { usePortal } from '../portal/usePortal'
import { IconPlus } from '../portal/icons'
import InboundCreateForm from './InboundCreateForm'
import OutboundCreateForm from './OutboundCreateForm'
import TransferCreateForm from './TransferCreateForm'

const FNB = 'Food & Beverages'

type Field =
  | { kind: 'segment'; label?: string; options: { label: string; active: boolean; onClick: () => void }[] }
  | { kind: 'text'; label: string; value: string; placeholder: string; onChange: (v: string) => void }
  | { kind: 'select'; label: string; value: string; options: { id: string; label: string }[]; onChange: (v: string) => void; empty?: boolean; emptyNote?: string }
  | { kind: 'number'; label: string; value: string; max: string; hint?: string; hintColor?: string; error?: string; borderColor: string; onChange: (v: string) => void }
  | { kind: 'date'; label: string; value: string; borderColor: string; error?: string; onChange: (v: string) => void }
  | { kind: 'textarea'; label: string; hint?: string; hintColor?: string; value: string; placeholder: string; onChange: (v: string) => void }
  | { kind: 'image'; label: string; hint?: string; hintColor?: string; addLabel: string; thumbs: { bg: string; remove: () => void }[]; onFiles: (f: FileList | null) => void }

export default function RequestModal() {
  const p = usePortal()
  const { state, t, accent, accentDark, apiAuth, locs, portable, cities, cityOf, locsInCity, itemName, catLabel, locFull } = p
  if (!state.requestModalOpen) return null

  // live check-in / check-out go through dedicated create forms
  if (apiAuth && state.session?.token) {
    if (state.modalFlow === 'inbound') return <InboundCreateForm />
    if (state.modalFlow === 'outbound') return <OutboundCreateForm />
    if (state.modalFlow === 'transfers') return <TransferCreateForm />
  }

  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)
  const mflow = state.modalFlow
  const categoryOptions = Object.keys(CATCOLOR).map((c) => ({ id: c, label: catLabel(c) }))
  const cityOpts = cities.map((c) => ({ id: c.key, label: c.label }))
  const locOptsInCity = (cityKey: string) => locsInCity(cityKey).map((k) => ({ id: k, label: locFull(k) }))
  // first location in a city (optionally one that holds items) — for resetting on city change
  const firstLocInCity = (cityKey: string, needItems: boolean) => {
    const ids = locsInCity(cityKey)
    if (needItems) {
      const withItems = ids.find((k) => p.itemsAt(k).length > 0)
      if (withItems) return withItems
    }
    return ids[0] || ''
  }
  // inbound destinations: warehouse units or portable units, narrowed to the chosen city
  const inbKeysInCity = (cityKey: string, portableStorage: boolean) =>
    (portableStorage ? Object.keys(portable) : Object.keys(locs)).filter((k) => cityOf(k).key === cityKey)

  const segStyle = (active: boolean): CSSProperties => ({
    flex: 1,
    border: active ? `1px solid ${accent}` : '1px solid #E2E9EE',
    background: active ? 'rgba(0,174,239,0.10)' : '#fff',
    color: active ? accentDark : '#5b7280',
    fontWeight: 600, fontSize: 13, padding: 10, borderRadius: 9, cursor: 'pointer',
  })

  const dateField: Field = { kind: 'date', label: t.txnDate, value: state.reqDate, borderColor: '#E2E9EE', onChange: (v) => p.patch({ reqDate: v }) }

  let fields: Field[]
  let invalid: boolean
  const selItem = state.items.find((i) => i.id === state.selectedItemId)
  const fmSub: Record<string, string> = { inbound: t.inboundSub, outbound: t.outboundSub, transfers: t.transfersSub }
  const fmLabel: Record<string, string> = { inbound: t.newInbound, outbound: t.newOutbound, transfers: t.newTransfer }

  if (mflow === 'inbound') {
    const modeField: Field = {
      kind: 'segment',
      options: [
        { label: t.modeNew, active: state.reqMode === 'new', onClick: () => p.patch({ reqMode: 'new' }) },
        { label: t.modeExisting, active: state.reqMode === 'existing', onClick: () => p.patch({ reqMode: 'existing' }) },
      ],
    }
    const portableStorage = state.reqStorage === 'portable'
    const storageField: Field = {
      kind: 'segment',
      label: t.storageType,
      options: [
        { label: t.stWarehouse, active: !portableStorage, onClick: () => p.patch({ reqStorage: 'warehouse', reqDest: inbKeysInCity(state.reqFromCity, false)[0] || Object.keys(locs)[0] }) },
        { label: t.stPortable, active: portableStorage, onClick: () => p.patch({ reqStorage: 'portable', reqDest: inbKeysInCity(state.reqFromCity, true)[0] || Object.keys(portable)[0] }) },
      ],
    }
    const destLabel = portableStorage ? t.rentedUnit : t.location
    const destKeys = inbKeysInCity(state.reqFromCity, portableStorage)
    const destOptions = destKeys.map((k) => ({ id: k, label: locFull(k) }))
    const cityField: Field = {
      kind: 'select',
      label: t.city,
      value: state.reqFromCity,
      options: cityOpts,
      onChange: (v) => p.patch({ reqFromCity: v, reqDest: inbKeysInCity(v, portableStorage)[0] || state.reqDest }),
    }
    const destField: Field = { kind: 'select', label: destLabel, value: state.reqDest, options: destOptions, empty: destOptions.length === 0, emptyNote: t.noItemsHere, onChange: (v) => p.patch({ reqDest: v }) }
    const expiryField: Field = { kind: 'date', label: t.expiryDate, value: state.reqExpiry, borderColor: state.reqExpiry ? '#E2E9EE' : '#E0A6A6', error: state.reqExpiry ? '' : t.expiryRequired, onChange: (v) => p.patch({ reqExpiry: v }) }

    if (state.reqMode === 'existing') {
      const sel = state.items.find((i) => i.id === state.reqItem) || state.items[0]
      const isFnb = !!sel && sel.cat === FNB
      fields = [
        modeField,
        { kind: 'select', label: t.selectItem, value: sel ? sel.id : '', options: state.items.map((i) => ({ id: i.id, label: `${i.id} · ${itemName(i)} · ${i.qty != null ? i.qty : 1} ${t.onHand}` })), onChange: (v) => p.patch({ reqItem: v }) },
        storageField,
        cityField,
        destField,
        { kind: 'number', label: t.quantity, value: state.reqQty, max: '9999', hint: t.restockNote, hintColor: '#7e93a0', borderColor: '#E2E9EE', onChange: (v) => p.patch({ reqQty: v }) },
        dateField,
      ]
      if (isFnb) fields.push(expiryField)
      invalid = !sel || num(state.reqQty) < 1 || (isFnb && !state.reqExpiry)
    } else {
      const isFnb = state.reqCat === FNB
      fields = [
        modeField,
        { kind: 'text', label: t.productName, value: state.reqName, placeholder: t.productNamePlaceholder, onChange: (v) => p.patch({ reqName: v }) },
        { kind: 'select', label: t.category, value: state.reqCat, options: categoryOptions, onChange: (v) => p.patch({ reqCat: v }) },
        { kind: 'textarea', label: t.description, hint: t.optional, hintColor: '#aab9c2', value: state.reqDesc, placeholder: t.descPlaceholder, onChange: (v) => p.patch({ reqDesc: v }) },
        { kind: 'image', label: t.photos, hint: t.optional, hintColor: '#aab9c2', addLabel: t.addPhoto, thumbs: state.reqImages.map((src, i) => ({ bg: `url(${src})`, remove: () => p.removeImage(i) })), onFiles: (f) => p.addImages(f) },
        storageField,
        cityField,
        destField,
        { kind: 'number', label: t.quantity, value: state.reqQty, max: '9999', borderColor: '#E2E9EE', onChange: (v) => p.patch({ reqQty: v }) },
        dateField,
      ]
      if (isFnb) fields.push(expiryField)
      invalid = !state.reqName.trim() || num(state.reqQty) < 1 || (isFnb && !state.reqExpiry)
    }
  } else if (mflow === 'transfers') {
    const here = p.itemsAt(state.reqFromLoc)
    const sel = here.find((i) => i.id === state.reqItem) || here[0]
    const onHand = sel ? (sel.qty != null ? sel.qty : 1) : 0
    const over = !!sel && num(state.reqQty) > onHand
    const sameLoc = state.reqFromLoc === state.reqToLoc
    fields = [
      { kind: 'select', label: t.fromCity, value: state.reqFromCity, options: cityOpts, onChange: (v) => { const loc = firstLocInCity(v, true); const first = p.itemsAt(loc)[0]; p.patch({ reqFromCity: v, reqFromLoc: loc, reqItem: first ? first.id : '' }) } },
      { kind: 'select', label: t.fromLocation, value: state.reqFromLoc, options: locOptsInCity(state.reqFromCity), onChange: (v) => { const first = p.itemsAt(v)[0]; p.patch({ reqFromLoc: v, reqItem: first ? first.id : '' }) } },
      { kind: 'select', label: t.toCity, value: state.reqToCity, options: cityOpts, onChange: (v) => p.patch({ reqToCity: v, reqToLoc: firstLocInCity(v, false) }) },
      { kind: 'select', label: t.toLocation, value: state.reqToLoc, options: locOptsInCity(state.reqToCity), onChange: (v) => p.patch({ reqToLoc: v }) },
      { kind: 'select', label: t.availableAt, value: sel ? sel.id : '', options: here.map((i) => ({ id: i.id, label: `${itemName(i)} · ${i.qty != null ? i.qty : 1} ${t.onHand}` })), empty: here.length === 0, emptyNote: t.noItemsHere, onChange: (v) => p.patch({ reqItem: v }) },
      { kind: 'number', label: t.quantity, value: state.reqQty, max: String(onHand), hint: sel ? `${onHand} ${t.onHand}` : '', hintColor: '#7e93a0', error: over ? t.maxExceeded : '', borderColor: over ? '#C23B3B' : '#E2E9EE', onChange: (v) => p.patch({ reqQty: v }) },
      dateField,
    ]
    invalid = !sel || num(state.reqQty) < 1 || over || sameLoc
  } else if (mflow === 'outbound') {
    const here = p.itemsAt(state.reqFromLoc)
    const sel = here.find((i) => i.id === state.reqItem) || here[0]
    const onHand = sel ? (sel.qty != null ? sel.qty : 1) : 0
    const over = !!sel && num(state.reqQty) > onHand
    fields = [
      { kind: 'select', label: t.fromCity, value: state.reqFromCity, options: cityOpts, onChange: (v) => { const loc = firstLocInCity(v, true); const first = p.itemsAt(loc)[0]; p.patch({ reqFromCity: v, reqFromLoc: loc, reqItem: first ? first.id : '' }) } },
      { kind: 'select', label: t.fromLocation, value: state.reqFromLoc, options: locOptsInCity(state.reqFromCity), onChange: (v) => { const first = p.itemsAt(v)[0]; p.patch({ reqFromLoc: v, reqItem: first ? first.id : '' }) } },
      { kind: 'select', label: t.availableAt, value: sel ? sel.id : '', options: here.map((i) => ({ id: i.id, label: `${itemName(i)} · ${i.qty != null ? i.qty : 1} ${t.onHand}` })), empty: here.length === 0, emptyNote: t.noItemsHere, onChange: (v) => p.patch({ reqItem: v }) },
      { kind: 'number', label: t.quantity, value: state.reqQty, max: String(onHand), hint: sel ? `${onHand} ${t.onHand}` : '', hintColor: '#7e93a0', error: over ? t.maxExceeded : '', borderColor: over ? '#C23B3B' : '#E2E9EE', onChange: (v) => p.patch({ reqQty: v }) },
      dateField,
    ]
    invalid = !sel || num(state.reqQty) < 1 || over
  } else {
    const it = selItem
    const onHand = it ? (it.qty != null ? it.qty : 1) : 0
    const over = !!it && num(state.reqQty) > onHand
    fields = [
      { kind: 'number', label: t.quantity, value: state.reqQty, max: String(onHand), hint: it ? `${onHand} ${t.onHand}` : '', hintColor: '#7e93a0', error: over ? t.maxExceeded : '', borderColor: over ? '#C23B3B' : '#E2E9EE', onChange: (v) => p.patch({ reqQty: v }) },
    ]
    invalid = !it || num(state.reqQty) < 1 || over
  }

  const title = mflow ? fmLabel[mflow] : t.raiseRequest
  const sub = selItem && !mflow ? `${selItem.id} · ${itemName(selItem)}` : mflow ? fmSub[mflow] : ''

  const inputBase: CSSProperties = {
    width: '100%', border: '1px solid #E2E9EE', borderRadius: 10, fontSize: 13.5, color: '#112A38',
    background: '#F8FAFB', outline: 'none',
  }

  return (
    <div
      onClick={p.closeRequestModal}
      style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 18, width: 480, maxWidth: '92vw', padding: 28, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{title}</h2>
          <button onClick={p.closeRequestModal} style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17 }}>×</button>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '0 0 20px' }}>{sub}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
          {fields.map((fld, idx) => (
            <FieldRow key={idx} fld={fld} segStyle={segStyle} inputBase={inputBase} />
          ))}
        </div>

        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#5b7280', marginBottom: 9 }}>{t.reason}</label>
        <textarea
          value={state.reqReason}
          onChange={(e) => p.patch({ reqReason: e.target.value })}
          placeholder={t.reasonPlaceholder}
          className="rp-input"
          style={{ ...inputBase, minHeight: 72, borderRadius: 11, padding: 12, resize: 'vertical', marginBottom: 22 }}
        />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={p.closeRequestModal} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>
            {t.cancel}
          </button>
          <button
            onClick={() => !invalid && p.submitRequest()}
            disabled={invalid}
            style={{ border: 'none', background: invalid ? '#cfdbe2' : accent, color: invalid ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, cursor: invalid ? 'not-allowed' : 'pointer' }}
          >
            {t.submitRequest}
          </button>
        </div>
      </div>
    </div>
  )
}

function FieldLabel({ label, hint, hintColor }: { label: string; hint?: string; hintColor?: string }) {
  if (!label && !hint) return null
  return (
    <label style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, color: '#5b7280', marginBottom: 8 }}>
      <span>{label}</span>
      {hint && <span style={{ fontSize: 11.5, fontWeight: 600, color: hintColor }}>{hint}</span>}
    </label>
  )
}

function FieldRow({ fld, segStyle, inputBase }: { fld: Field; segStyle: (active: boolean) => CSSProperties; inputBase: CSSProperties }) {
  let body: ReactNode = null

  if (fld.kind === 'segment') {
    body = (
      <div style={{ display: 'flex', gap: 8 }}>
        {fld.options.map((o) => (
          <button key={o.label} onClick={o.onClick} style={segStyle(o.active)}>{o.label}</button>
        ))}
      </div>
    )
  } else if (fld.kind === 'text') {
    body = <input value={fld.value} onChange={(e) => fld.onChange(e.target.value)} placeholder={fld.placeholder} className="rp-input" style={{ ...inputBase, height: 44, padding: '0 13px' }} />
  } else if (fld.kind === 'select') {
    body = (
      <>
        <select value={fld.value} onChange={(e) => fld.onChange(e.target.value)} style={{ ...inputBase, height: 44, padding: '0 12px', cursor: 'pointer' }}>
          {fld.options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        {fld.empty && <div style={{ fontSize: 11.5, color: '#C28B3B', marginTop: 6 }}>{fld.emptyNote}</div>}
      </>
    )
  } else if (fld.kind === 'number') {
    body = (
      <>
        <input type="number" value={fld.value} onChange={(e) => fld.onChange(e.target.value)} min={1} max={fld.max} className="rp-input" style={{ ...inputBase, height: 44, padding: '0 13px', border: `1px solid ${fld.borderColor}` }} />
        {fld.error && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{fld.error}</div>}
      </>
    )
  } else if (fld.kind === 'date') {
    body = (
      <>
        <input type="date" value={fld.value} onChange={(e) => fld.onChange(e.target.value)} className="rp-input" style={{ ...inputBase, height: 44, padding: '0 13px', border: `1px solid ${fld.borderColor}` }} />
        {fld.error && <div style={{ fontSize: 11.5, color: '#C23B3B', marginTop: 6 }}>{fld.error}</div>}
      </>
    )
  } else if (fld.kind === 'textarea') {
    body = <textarea value={fld.value} onChange={(e) => fld.onChange(e.target.value)} placeholder={fld.placeholder} className="rp-input" style={{ ...inputBase, minHeight: 78, padding: '11px 13px', resize: 'vertical' }} />
  } else if (fld.kind === 'image') {
    body = (
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {fld.thumbs.map((im, i) => (
          <div key={i} style={{ position: 'relative', width: 68, height: 68, borderRadius: 10, overflow: 'hidden', border: '1px solid #E2E9EE', backgroundSize: 'cover', backgroundPosition: 'center', backgroundImage: im.bg }}>
            <button onClick={im.remove} style={{ position: 'absolute', top: 3, insetInlineEnd: 3, width: 19, height: 19, borderRadius: '50%', border: 'none', background: 'rgba(11,42,59,0.78)', color: '#fff', fontSize: 12, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
          </div>
        ))}
        <label className="rp-upload" style={{ width: 68, height: 68, borderRadius: 10, border: '1.5px dashed #C3D2DC', background: '#F8FAFB', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: '#7e93a0' }}>
          <IconPlus size={20} width={2} />
          <span style={{ fontSize: 10, fontWeight: 600 }}>{fld.addLabel}</span>
          <input type="file" accept="image/*" multiple onChange={(e) => fld.onFiles(e.target.files)} style={{ display: 'none' }} />
        </label>
      </div>
    )
  }

  const label = fld.kind === 'segment' ? fld.label : 'label' in fld ? fld.label : ''
  const hint = 'hint' in fld ? fld.hint : undefined
  const hintColor = 'hintColor' in fld ? fld.hintColor : undefined

  return (
    <div>
      {label ? <FieldLabel label={label} hint={hint} hintColor={hintColor} /> : null}
      {body}
    </div>
  )
}
