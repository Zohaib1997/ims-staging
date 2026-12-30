// Backend dates are UTC; some carry a zone marker ("…Z"), older ones don't. Shown in local time.
export function parseUtc(iso: string): Date | null {
  if (!iso) return null
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) || iso.length <= 10 ? iso : `${iso}Z`)
  return isNaN(d.getTime()) ? null : d
}

// "29 Dec 2026, 13:15" (local time)
export function fmtDateTime(iso: string, ar: boolean): string {
  const d = parseUtc(iso)
  return d ? d.toLocaleString(ar ? 'ar-SA-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : iso
}

// "29 Dec 2026" (local date)
export function fmtDay(iso: string, ar: boolean): string {
  const d = parseUtc(iso)
  return d ? d.toLocaleDateString(ar ? 'ar-SA-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : iso
}
