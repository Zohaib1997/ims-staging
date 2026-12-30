import type { ConditionValue, PieceCondition, SavedPhoto } from '../portal/api'

// the backend's limit per MSKU
export const MAX_CONDITION_PHOTOS = 10

// A condition being set or edited: new photos are data URLs; saved ones can be marked for removal.
export interface ConditionDraft {
  condition: ConditionValue
  note: string
  photos: string[] // new, data URLs
  saved: SavedPhoto[] // already stored on the backend
  removed: string[] // refs of saved photos to remove
}
export const GOOD_DRAFT: ConditionDraft = { condition: 'good', note: '', photos: [], saved: [], removed: [] }

export function draftFrom(c: PieceCondition): ConditionDraft {
  return c.condition === 'damaged'
    ? { condition: 'damaged', note: c.conditionNote, photos: [], saved: c.conditionPhotos, removed: [] }
    : { ...GOOD_DRAFT, saved: c.conditionPhotos }
}

export const keptPhotos = (d: ConditionDraft) => d.saved.filter((ph) => !d.removed.includes(ph.ref))
export const photoCount = (d: ConditionDraft) => keptPhotos(d).length + d.photos.length

// what's missing before a damaged condition can be saved ('' = fine)
export function draftProblem(d: ConditionDraft, ar: boolean): string {
  if (d.condition !== 'damaged') return ''
  const noNote = !d.note.trim()
  const noPhoto = photoCount(d) < 1
  if (noNote && noPhoto) return ar ? 'أضف ملاحظة وصورة واحدة على الأقل' : 'Add a note and at least one photo'
  if (noNote) return ar ? 'أضف ملاحظة عن الضرر' : 'Add a note about the damage'
  if (noPhoto) return ar ? 'أضف صورة واحدة على الأقل' : 'Add at least one photo'
  return ''
}

// saved photo refs go out as numeric ids (URL-only refs can't be removed by id)
export const removedIds = (d: ConditionDraft) => d.removed.filter((r) => /^\d+$/.test(r)).map(Number)

// MSKUs compare without case or surrounding spaces (as the backend does)
export const mskuKey = (code: string) => code.trim().toUpperCase()
