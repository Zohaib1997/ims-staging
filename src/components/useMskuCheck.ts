import { useEffect, useState } from 'react'
import { normalizeMskuCheck, validateMskus, type MskuCheck, type MskuCheckParams } from '../portal/api'

export type MskuMode = 'generate' | 'scan' | 'import'
export interface MskuState {
  mode: MskuMode
  codes: string[] // as scanned / typed / read from the file, in order (invalid ones included, to be fixed)
  rows: number[] // file row of each code (import), else empty
  auto: boolean // generate the ones still missing
  filename: string
}
export const MSKU_GENERATE: MskuState = { mode: 'generate', codes: [], rows: [], auto: false, filename: '' }

// The product a check-in's MSKUs belong to, for the backend check
export type MskuProduct = Pick<MskuCheckParams, 'item_id' | 'product_name' | 'serial_number' | 'request_id'>

// Validates the whole list against the backend whenever it (or the quantity) changes, debounced.
// The answer is tagged with what was checked, so a stale one is never used to allow Submit.
export function useMskuCheck(token: string, params: MskuCheckParams | null) {
  const key = params ? JSON.stringify(params) : ''
  const [res, setRes] = useState<{ key: string; check: MskuCheck | null; error: string } | null>(null)
  useEffect(() => {
    if (!key) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const r = await validateMskus(token, JSON.parse(key))
      if (cancelled) return
      const check = r.ok ? normalizeMskuCheck(r.data) : null
      if (!check) console.error('[MSKU] validate failed', r.status, r.error ?? r.data)
      setRes({ key, check, error: check ? '' : r.error || 'Unrecognised validation data' })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [token, key])
  const current = res && res.key === key ? res : null
  return { check: current?.check ?? null, error: current?.error ?? '', checking: !!key && !current, last: res?.check ?? null }
}

