import { useRef, useState } from 'react'
import { downloadMskuTemplate, importMskus, normalizeMskuCheck, type MskuCheck } from '../portal/api'
import type { MskuMode, MskuProduct, MskuState } from './useMskuCheck'
import Spinner from './Spinner'

const MAX_SHOWN = 300

// split pasted text (one per line, or comma / tab separated) into codes
const splitCodes = (text: string) => text.split(/[\r\n,\t;]+/).map((c) => c.trim()).filter(Boolean)

export default function MskuEntry({
  ar,
  accent,
  token,
  value,
  onChange,
  quantity,
  product,
  checked,
  checking,
  checkError,
}: {
  ar: boolean
  accent: string
  token: string
  value: MskuState
  onChange: (next: MskuState) => void
  quantity: number
  product: MskuProduct
  checked: MskuCheck | null // the latest answer (may be for a previous list while a new check runs)
  checking: boolean
  checkError: string
}) {
  const [scan, setScan] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [templBusy, setTemplBusy] = useState(false)
  const scanRef = useRef<HTMLInputElement>(null)

  const setMode = (mode: MskuMode) => onChange({ ...value, mode, ...(mode === 'generate' ? { codes: [], rows: [], filename: '' } : {}) })
  const add = (codes: string[]) => {
    if (!codes.length) return
    onChange({ ...value, codes: [...value.codes, ...codes], rows: value.rows.length ? [...value.rows, ...codes.map(() => 0)] : [] })
  }
  const removeAt = (idxs: number[]) => {
    const drop = new Set(idxs)
    onChange({ ...value, codes: value.codes.filter((_, i) => !drop.has(i)), rows: value.rows.filter((_, i) => !drop.has(i)) })
  }

  const onScanKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    add(splitCodes(scan))
    setScan('')
  }

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    setImportError('')
    setImporting(true)
    const b64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(file)
    }).catch(() => '')
    if (!b64) {
      setImporting(false)
      setImportError(ar ? 'تعذّرت قراءة الملف' : "Couldn't read the file")
      return
    }
    const res = await importMskus(token, { ...product, quantity, auto_generate: value.auto || undefined, file: b64, filename: file.name })
    setImporting(false)
    const chk = res.ok ? normalizeMskuCheck(res.data) : null
    if (!chk) {
      setImportError(res.error || (ar ? 'تعذّر استيراد الملف' : 'Could not import the file'))
      return
    }
    // the file's rows become the list; the regular check then keeps validating it as it's edited
    onChange({ ...value, mode: 'import', codes: chk.entries.map((x) => x.msku), rows: chk.entries.map((x) => x.row), filename: chk.filename || file.name })
  }

  const getTemplate = async () => {
    setTemplBusy(true)
    const res = await downloadMskuTemplate(token)
    setTemplBusy(false)
    if (!res.ok || !res.blob) {
      setImportError(res.error || (ar ? 'تعذّر تنزيل القالب' : 'Could not download the template'))
      return
    }
    const url = URL.createObjectURL(res.blob)
    const a = document.createElement('a')
    a.href = url
    a.download = res.filename || 'msku_template.xlsx'
    a.click()
    URL.revokeObjectURL(url)
  }

  // entries line up with the codes by position (the check keeps the list's order)
  const entries = checked && checked.entries.length === value.codes.length ? checked.entries : null
  const s = checked?.summary
  const errIdx = entries ? entries.map((x, i) => (x.valid ? -1 : i)).filter((i) => i >= 0) : []
  const listed = value.codes.map((code, i) => ({ code, i, entry: entries?.[i] ?? null, row: value.rows[i] || i + 1 }))
  const shown = errorsOnly ? listed.filter((x) => x.entry && !x.entry.valid) : listed
  const validCount = s?.valid ?? 0
  const countOk = s ? (value.auto ? validCount <= quantity : validCount === quantity) : false

  const seg = (active: boolean) => ({
    flex: 1, border: active ? `1px solid ${accent}` : '1px solid #E2E9EE', background: active ? 'rgba(0,174,239,0.10)' : '#fff',
    color: active ? '#0b6f99' : '#5b7280', fontWeight: 600, fontSize: 12.5, padding: '8px 6px', borderRadius: 8, cursor: 'pointer',
  } as const)
  const chip = (x: { valid: boolean; status: string }) =>
    !x.valid ? { bg: '#FBEDED', color: '#C23B3B' } : x.status === 'returning' ? { bg: '#EFE8FA', color: '#6A4BA8' } : { bg: '#E3F3EB', color: '#0F7A52' }

  return (
    <div style={{ border: '1px solid #E2E9EE', borderRadius: 10, background: '#fff', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: '#3c5666' }}>{ar ? 'رموز الأصول (MSKU)' : 'Asset codes (MSKU)'}</span>
        {value.mode !== 'generate' && quantity > 0 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: !s ? '#93a6b1' : countOk && s.errors === 0 ? '#0F7A52' : '#C23B3B' }}>
            {checking && <Spinner size={11} />} {ar ? `${validCount} من ${quantity}` : `${validCount} of ${quantity}`}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" onClick={() => setMode('generate')} style={seg(value.mode === 'generate')}>{ar ? 'توليد تلقائي' : 'Generate'}</button>
        <button type="button" onClick={() => { setMode('scan'); setTimeout(() => scanRef.current?.focus(), 0) }} style={seg(value.mode === 'scan')}>{ar ? 'مسح أو كتابة' : 'Scan or type'}</button>
        <button type="button" onClick={() => setMode('import')} style={seg(value.mode === 'import')}>{ar ? 'استيراد ملف' : 'Import file'}</button>
      </div>

      {value.mode === 'generate' ? (
        <div style={{ fontSize: 12, color: '#7e93a0' }}>{ar ? 'تُولَّد الرموز عند تنفيذ الطلب.' : 'Codes are generated when the request is fulfilled.'}</div>
      ) : (
        <>
          {value.mode === 'scan' ? (
            <input
              ref={scanRef}
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              onKeyDown={onScanKey}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text')
                if (/[\r\n,\t;]/.test(text.trim())) {
                  e.preventDefault()
                  add(splitCodes(text))
                }
              }}
              placeholder={ar ? 'امسح الباركود أو اكتبه ثم Enter' : 'Scan a barcode, or type it and press Enter'}
              style={{ height: 40, border: `1px solid ${accent}`, borderRadius: 8, padding: '0 12px', fontSize: 13.5, outline: 'none' }}
            />
          ) : (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 36, padding: '0 12px', border: `1px solid ${accent}`, borderRadius: 8, fontSize: 12.5, fontWeight: 600, color: '#0b6f99', cursor: importing ? 'wait' : 'pointer' }}>
                {importing && <Spinner size={12} />}
                {value.filename ? (ar ? 'ملف آخر' : 'Choose another file') : ar ? 'اختر ملف Excel أو CSV' : 'Choose Excel or CSV file'}
                <input type="file" accept=".xlsx,.csv" disabled={importing} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = '' }} style={{ display: 'none' }} />
              </label>
              <button type="button" onClick={getTemplate} disabled={templBusy} style={{ border: 'none', background: 'none', color: '#2C6BA8', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {templBusy && <Spinner size={11} />}
                {ar ? 'تنزيل القالب' : 'Download template'}
              </button>
              {value.filename && <span style={{ fontSize: 12, color: '#7e93a0' }}>{value.filename}</span>}
            </div>
          )}
          {value.mode === 'import' && !value.filename && (
            <div style={{ fontSize: 11.5, color: '#93a6b1' }}>
              {ar ? 'منتج واحد لكل ملف، حتى 5000 صف. استخدم القالب كي يحتفظ Excel بالأصفار في البداية.' : 'One product per file, up to 5,000 rows. Use the template so Excel keeps leading zeros.'}
            </div>
          )}
          {importError && <div style={{ fontSize: 12, color: '#C23B3B' }}>{importError}</div>}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#3c5666', cursor: 'pointer' }}>
            <input type="checkbox" checked={value.auto} onChange={(e) => onChange({ ...value, auto: e.target.checked })} style={{ accentColor: accent, width: 15, height: 15 }} />
            {ar ? 'توليد الرموز الناقصة تلقائيًا' : 'Generate the missing codes'}
          </label>

          {value.codes.length > 0 && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, color: '#7e93a0' }}>
                  {s
                    ? [
                        ar ? `${s.newCount} جديد` : `${s.newCount} new`,
                        s.returning ? (ar ? `${s.returning} عائد` : `${s.returning} returning`) : '',
                        s.errors ? (ar ? `${s.errors} خطأ` : `${s.errors} with errors`) : '',
                        s.missing > 0 && !value.auto ? (ar ? `ينقص ${s.missing}` : `${s.missing} missing`) : '',
                        s.toGenerate > 0 ? (ar ? `${s.toGenerate} ستُولَّد` : `${s.toGenerate} to generate`) : '',
                      ].filter(Boolean).join(' · ')
                    : checking ? (ar ? 'جارٍ التحقق…' : 'Checking…') : ''}
                </span>
                <span style={{ display: 'inline-flex', gap: 12 }}>
                  {errIdx.length > 0 && (
                    <>
                      <button type="button" onClick={() => setErrorsOnly((v) => !v)} style={linkBtn}>{errorsOnly ? (ar ? 'عرض الكل' : 'Show all') : ar ? 'الأخطاء فقط' : 'Errors only'}</button>
                      <button type="button" onClick={() => { removeAt(errIdx); setErrorsOnly(false) }} style={{ ...linkBtn, color: '#C23B3B' }}>{ar ? 'حذف الصفوف الخاطئة' : 'Remove rows with errors'}</button>
                    </>
                  )}
                  <button type="button" onClick={() => onChange({ ...value, codes: [], rows: [], filename: '' })} style={linkBtn}>{ar ? 'مسح الكل' : 'Clear all'}</button>
                </span>
              </div>
              <div style={{ border: '1px solid #EDF1F4', borderRadius: 8, maxHeight: 240, overflowY: 'auto' }}>
                {shown.slice(0, MAX_SHOWN).map(({ code, i, entry, row }) => {
                  const c = entry ? chip(entry) : null
                  return (
                    <div key={`${i}-${code}`} style={{ display: 'grid', gridTemplateColumns: '34px minmax(0,1fr) auto 22px', gap: 8, alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid #F2F5F7' }}>
                      <span style={{ fontSize: 11, color: '#aab9c2', fontVariantNumeric: 'tabular-nums' }}>{row}</span>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#1c3a4a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{code || (ar ? '(فارغ)' : '(empty)')}</span>
                        {entry && !entry.valid && <span style={{ display: 'block', fontSize: 11, color: '#C23B3B' }}>{entry.message}</span>}
                        {entry?.valid && entry.status === 'returning' && <span style={{ display: 'block', fontSize: 11, color: '#6A4BA8' }}>{entry.message}</span>}
                      </span>
                      {c ? (
                        <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: c.bg, color: c.color, whiteSpace: 'nowrap' }}>
                          {entry!.valid ? (entry!.status === 'returning' ? (ar ? 'عائد' : 'Returning') : ar ? 'جديد' : 'New') : ar ? 'خطأ' : 'Error'}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button type="button" onClick={() => removeAt([i])} aria-label={ar ? 'حذف' : 'Remove'} style={{ border: 'none', background: 'none', color: '#93a6b1', fontSize: 15, cursor: 'pointer', padding: 0 }}>×</button>
                    </div>
                  )
                })}
                {shown.length > MAX_SHOWN && (
                  <div style={{ fontSize: 11.5, color: '#93a6b1', padding: '6px 10px' }}>
                    {ar ? `يُعرض ${MAX_SHOWN} من ${shown.length}` : `Showing ${MAX_SHOWN} of ${shown.length}`}
                  </div>
                )}
              </div>
            </>
          )}
          {checkError && <div style={{ fontSize: 12, color: '#C23B3B' }}>{(ar ? 'تعذّر التحقق من الرموز · ' : "Couldn't check the codes · ") + checkError}</div>}
        </>
      )}
    </div>
  )
}

const linkBtn = { border: 'none', background: 'none', color: '#2C6BA8', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', padding: 0 } as const
