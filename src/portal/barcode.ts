import JsBarcode from 'jsbarcode'

// Code 128 — the standard 1D format every handheld / phone scanner reads.
const BARCODE_FORMAT = 'CODE128'

/**
 * A check-in's barcode (items not tracked piece by piece — tracked items get one sticker per MSKU), built on the frontend only (nothing is stored on the backend):
 * Serial Number-Product Name-Quantity, e.g. "RP-1051-Product-A-120". Code 128 carries
 * plain ASCII only, so other characters (e.g. Arabic) are dropped; if the name has
 * nothing left, the request reference stands in for it.
 */
export function inboundBarcode(serial: string, name: string, qty: number | string, reference: string): string {
  const part = (v: string, max: number) =>
    v.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '')
  return [part(serial, 20), part(name, 20) || part(reference, 20), part(String(qty), 8)].filter(Boolean).join('-')
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

function barcodeSvg(value: string): string {
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, value, { format: BARCODE_FORMAT, height: 70, width: 2, fontSize: 16, font: 'Arial', textMargin: 4, margin: 6 })
    return new XMLSerializer().serializeToString(svg)
  } catch {
    // a value Code 128 can't carry (e.g. non-ASCII): print it as text so the label isn't lost
    return `<div class="line">${esc(value)}</div>`
  }
}

/** One sticker: the barcode value, with optional text lines above it. */
export type Label = { value: string; lines?: string[] }

/**
 * Opens the print window now, while the click still counts as a user gesture (a window
 * opened after an await is blocked as a pop-up). Fill it with printLabels; null = blocked.
 */
export function openPrintWindow(): Window | null {
  const w = window.open('', '_blank', 'width=420,height=360')
  if (w) w.document.write('<!doctype html><html><body style="font-family:Arial,sans-serif;color:#5b7280;padding:20px">Preparing labels…</body></html>')
  return w
}

/** Writes the labels into the window (one sticker per page) and opens the print dialog. */
export function printLabels(w: Window, labels: Label[], title = 'Labels') {
  const body = labels
    .map((l) => `<div class="label">${(l.lines || []).filter(Boolean).map((x) => `<div class="line">${esc(x)}</div>`).join('')}${barcodeSvg(l.value)}</div>`)
    .join('')
  w.document.open()
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: 60mm 40mm; margin: 2mm; }
  html, body { margin: 0; font-family: 'IBM Plex Sans', Arial, sans-serif; }
  .label { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 6px; text-align: center; break-after: page; page-break-after: always; }
  .label:last-child { break-after: auto; page-break-after: auto; }
  .label svg { max-width: 100%; height: auto; }
  .line { font-size: 12px; color: #112A38; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style></head><body>${body}
<script>
  // a re-opened document may not fire load again, so a timer backs it up
  var done = false
  function go() { if (done) return; done = true; window.focus(); window.print(); setTimeout(function () { window.close() }, 300) }
  window.addEventListener('load', go)
  setTimeout(go, 400)
</script>
</body></html>`)
  w.document.close()
}

/** Opens the browser print dialog with sticker-sized labels; false = pop-up blocked. */
export function printBarcodes(labels: Label[], title?: string) {
  const w = openPrintWindow()
  if (!w) return false
  printLabels(w, labels, title ?? labels[0]?.value)
  return true
}

/** Opens the browser print dialog with a single sticker-sized label. */
export function printBarcode(value: string, lines: string[] = []) {
  return printBarcodes([{ value, lines }])
}
