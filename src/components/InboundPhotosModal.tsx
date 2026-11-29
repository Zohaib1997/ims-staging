import { useState, type CSSProperties } from 'react'
import { uploadInboundPhotos, type SavedPhoto } from '../portal/api'
import { usePortal } from '../portal/usePortal'
import { IconCamera, IconPlus } from '../portal/icons'
import Spinner from './Spinner'

export interface PhotoTarget {
  requestId: number
  reference: string
  product: string
  photos: SavedPhoto[] // already attached
}

const MAX_PHOTOS = 6
const MAX_SIDE = 1600 // phone photos are huge — downscale before sending

// read an image file and re-encode it as a ≤1600px JPEG data URL
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => resolve(reader.result as string) // not decodable here — send as-is
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export default function InboundPhotosModal({ target, onClose }: { target: PhotoTarget; onClose: () => void }) {
  const p = usePortal()
  const { ar, t, accent } = p
  const token = p.state.session?.token as string
  const [photos, setPhotos] = useState<string[]>([])
  const [removed, setRemoved] = useState<string[]>([]) // saved photos marked for deletion (refs)
  const kept = target.photos.filter((ph) => !removed.includes(ph.ref))
  const changed = photos.length > 0 || removed.length > 0
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const add = async (files: FileList | null) => {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'))
    const urls = await Promise.all(list.map(shrink))
    setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS))
  }

  const submit = async () => {
    if (!changed || busy) return
    setBusy(true)
    setError('')
    const res = await uploadInboundPhotos(token, target.requestId, photos, removed)
    setBusy(false)
    if (res.ok) {
      onClose()
      p.toast(photos.length ? t.photosUploaded : ar ? 'تم تحديث الصور' : 'Photos updated')
      p.refreshData()
    } else {
      setError(res.error || (ar ? 'تعذّر الرفع' : 'Upload failed'))
    }
  }

  const pickBtn: CSSProperties = {
    flex: 1, border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 13,
    padding: 11, borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
  }
  const thumb = (src: string): CSSProperties => ({
    position: 'relative', width: 72, height: 72, borderRadius: 10, overflow: 'hidden', border: '1px solid #E2E9EE',
    backgroundSize: 'cover', backgroundPosition: 'center', backgroundImage: `url(${src})`, flexShrink: 0,
  })
  const full = photos.length >= MAX_PHOTOS
  const removeBtn: CSSProperties = {
    position: 'absolute', top: 3, insetInlineEnd: 3, width: 19, height: 19, borderRadius: '50%', border: 'none',
    background: 'rgba(11,42,59,0.78)', color: '#fff', fontSize: 12, lineHeight: 1, cursor: 'pointer',
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(2px)' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, width: 460, maxWidth: '92vw', padding: 28, animation: 'rpFadeUp .2s ease', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{`${t.uploadPhotos} · ${target.reference}`}</h2>
          <button onClick={onClose} style={{ border: 'none', background: '#F1F5F7', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', color: '#5b7280', fontSize: 17 }}>×</button>
        </div>
        <p style={{ fontSize: 13.5, color: '#7e93a0', margin: '0 0 20px' }}>{target.product}</p>

        {kept.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#5b7280', marginBottom: 8 }}>{t.currentPhotos}</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {kept.map((ph) => (
                <div key={ph.ref} style={thumb(ph.src)}>
                  {/* click opens full size; × marks it for removal (applied on save) */}
                  <a href={ph.src} target="_blank" rel="noreferrer" style={{ position: 'absolute', inset: 0 }} />
                  <button onClick={() => setRemoved((prev) => [...prev, ph.ref])} title={t.remove} aria-label={t.remove} style={removeBtn}>×</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* "Take photo" opens the rear camera on phones; "Choose files" opens the gallery / file picker */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <label style={{ ...pickBtn, opacity: full ? 0.5 : 1, cursor: full ? 'not-allowed' : 'pointer' }}>
            <IconCamera size={16} />
            {t.takePhoto}
            <input type="file" accept="image/*" capture="environment" disabled={full} onChange={(e) => { add(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
          </label>
          <label style={{ ...pickBtn, opacity: full ? 0.5 : 1, cursor: full ? 'not-allowed' : 'pointer' }}>
            <IconPlus size={16} width={2} />
            {t.chooseFiles}
            <input type="file" accept="image/*" multiple disabled={full} onChange={(e) => { add(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
          </label>
        </div>

        {photos.length > 0 && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            {photos.map((src, i) => (
              <div key={i} style={thumb(src)}>
                <button onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} title={t.remove} aria-label={t.remove} style={removeBtn}>×</button>
              </div>
            ))}
          </div>
        )}

        {error && <p style={{ color: '#C23B3B', fontSize: 12.5, fontWeight: 600, margin: '0 0 12px' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{ border: '1px solid #D7E0E6', background: '#fff', color: '#1c3a4a', fontWeight: 600, fontSize: 14, padding: '11px 20px', borderRadius: 10, cursor: 'pointer' }}>{t.cancel}</button>
          <button onClick={submit} disabled={!changed || busy} style={{ border: 'none', background: !changed || busy ? '#cfdbe2' : accent, color: !changed || busy ? '#8aa0ad' : '#042331', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, cursor: !changed || busy ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {busy && <Spinner />}
            {photos.length ? t.upload : t.saveChanges}
            {photos.length > 0 && ` (${photos.length})`}
          </button>
        </div>
      </div>
    </div>
  )
}
