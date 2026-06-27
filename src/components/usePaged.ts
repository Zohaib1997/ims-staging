import { useState } from 'react'

/**
 * View-local pagination. Slices `items` into pages of `pageSize`, resetting to
 * the first page whenever `resetKey` changes (e.g. search query / filter / role).
 * The returned `page` is always clamped to a valid range so a shrinking list
 * never strands you on an empty page.
 */
export function usePaged<T>(items: T[], pageSize: number, resetKey?: unknown) {
  const [page, setPage] = useState(0)
  // Reset to the first page when the filter key changes — adjusting state during
  // render (React's recommended pattern) rather than in an effect.
  const [prevKey, setPrevKey] = useState(resetKey)
  if (prevKey !== resetKey) {
    setPrevKey(resetKey)
    setPage(0)
  }

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const safe = Math.min(page, pageCount - 1)
  const start = safe * pageSize
  const pageItems = items.slice(start, start + pageSize)

  return {
    page: safe,
    setPage,
    pageCount,
    pageItems,
    start,
    end: start + pageItems.length,
    total: items.length,
  }
}
