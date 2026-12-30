import { useState, type CSSProperties } from 'react'
import type { SavedPhoto } from '../portal/api'
import { IconCamera, IconPlus } from '../portal/icons'
import { shrinkAll } from '../portal/images'
import { draftProblem, keptPhotos, MAX_CONDITION_PHOTOS, photoCount, type ConditionDraft } from './conditionDraft'
import Spinner from './Spinner'

const thumb = (src: string, size: number): CSSProperties => ({
  position: 'relative', width: size, height: size, borderRadius: 8, overflow: 'hidden', border: '1px solid #E2E9EE',
  backgroundSize: 'cover', backgroundPosition: 'center', backgroundImage: `url(${src})`, flexShrink: 0, display: 'block',
})
const removeBtn: CSSProperties = {
  position: 'absolute', top: 2, insetInlineEnd: 2, width: 17, height: 17, borderRadius: '50%', border: 'none',
  background: 'rgba(11,42,59,0.78)', color: '#fff', fontSize: 11, lineHeight: 1, cursor: 'pointer', padding: 0,
}

// Good / Damaged chip. Unknown ('' — older backend) shows nothing.
export function ConditionBadge({ ar, value, label, photos }: { ar: boolean; value: string; label?: string; photos?: number }) {
  if (value !== 'good' && value !== 'damaged') return null
  const bad = value === 'damaged'
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, whiteSpace: 'nowrap', background: bad ? '#FBEDED' : '#EEF6F1', color: bad ? '#C23B3B' : '#3F8A66' }}>
      {label || (bad ? (ar ? 'تالف' : 'Damaged') : ar ? 'جيد' : 'Good')}
      {bad && photos ? ` · ${photos} 📷` : ''}
    </span>
  )
}

// Saved photos as thumbnails; each opens full size in a new tab
export function PhotoStrip({ photos, size = 56 }: { photos: SavedPhoto[]; size?: number }) {
  if (!photos.length) return null
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {photos.map((ph) => (
        <a key={ph.ref} href={ph.src} target="_blank" rel="noreferrer" style={thumb(ph.src, size)} aria-label="Photo" />
      ))}
    </div>
  )
}

// Set an asset's condition: Good, or Damaged with a note and photos (the client requires both)
export default function ConditionEditor({
  ar,
  value,
  onChange,
  showProblem = true,
}: {
  ar: boolean
  value: ConditionDraft
  onChange: (next: ConditionDraft) => void
  showProblem?: boolean
}) {
  const [adding, setAdding] = useState(false)
  const damaged = value.condition === 'damaged'
  const full = photoCount(value) >= MAX_CONDITION_PHOTOS
  const problem = showProblem ? draftProblem(value, ar) : ''

  const add = async (files: FileList | null) => {
    setAdding(true)
    const urls = await shrinkAll(files)
    setAdding(false)
    const room = MAX_CONDITION_PHOTOS - photoCount(value)
    if (urls.length && room > 0) onChange({ ...value, photos: [...value.photos, ...urls.slice(0, room)] })
  }
  const seg = (active: boolean, bad: boolean): CSSProperties => ({
    flex: 1, border: `1px solid ${active ? (bad ? '#C23B3B' : '#3F8A66') : '#E2E9EE'}`, background: active ? (bad ? '#FBEDED' : '#EEF6F1') : '#fff',
    color: active ? (bad ? '#C23B3B' : '#2F6F50') : '#5b7280', fontWeight: 600, fontSize: 12.5, padding: '7px 6px', borderRadius: 8, cursor: 'pointer',
  })
  const pickBtn: CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', border: '1px solid #D7E0E6', borderRadius: 8,
    fontSize: 12, fontWeight: 600, color: '#1c3a4a', background: '#fff', cursor: full ? 'not-allowed' : 'pointer', opacity: full ? 0.5 : 1,
  }
  const kept = keptPhotos(value)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" onClick={() => onChange({ ...value, condition: 'good' })} style={seg(!damaged, false)}>{ar ? 'جيد' : 'Good'}</button>
        <button type="button" onClick={() => onChange({ ...value, condition: 'damaged' })} style={seg(damaged, true)}>{ar ? 'تالف' : 'Damaged'}</button>
      </div>
      {damaged && (
        <>
          <textarea
            value={value.note}
            onChange={(e) => onChange({ ...value, note: e.target.value })}
            placeholder={ar ? 'ما الضرر؟ مثال: خدش في الساق الأمامية' : "What's damaged? e.g. scratched front leg"}
            rows={2}
            style={{ border: `1px solid ${problem && !value.note.trim() ? '#E8B4B4' : '#E2E9EE'}`, borderRadius: 8, padding: '8px 10px', fontSize: 12.5, fontFamily: 'inherit', resize: 'vertical', outline: 'none' }}
          />
          {(kept.length > 0 || value.photos.length > 0) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {kept.map((ph) => (
                <span key={ph.ref} style={thumb(ph.src, 56)}>
                  <a href={ph.src} target="_blank" rel="noreferrer" style={{ position: 'absolute', inset: 0 }} aria-label="Photo" />
                  <button type="button" onClick={() => onChange({ ...value, removed: [...value.removed, ph.ref] })} aria-label={ar ? 'حذف' : 'Remove'} style={removeBtn}>×</button>
                </span>
              ))}
              {value.photos.map((src, i) => (
                <span key={i} style={thumb(src, 56)}>
                  <button type="button" onClick={() => onChange({ ...value, photos: value.photos.filter((_, j) => j !== i) })} aria-label={ar ? 'حذف' : 'Remove'} style={removeBtn}>×</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* "Take photo" opens the rear camera on phones */}
            <label style={pickBtn}>
              <IconCamera size={14} />
              {ar ? 'التقاط صورة' : 'Take photo'}
              <input type="file" accept="image/*" capture="environment" disabled={full || adding} onChange={(e) => { add(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
            </label>
            <label style={pickBtn}>
              <IconPlus size={14} width={2} />
              {ar ? 'اختيار صور' : 'Choose photos'}
              <input type="file" accept="image/*" multiple disabled={full || adding} onChange={(e) => { add(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
            </label>
            {adding && <Spinner size={12} />}
            <span style={{ fontSize: 11, color: '#93a6b1' }}>{`${photoCount(value)} / ${MAX_CONDITION_PHOTOS}`}</span>
          </div>
          {problem && <div style={{ fontSize: 11.5, color: '#C23B3B' }}>{problem}</div>}
        </>
      )}
    </div>
  )
}
