import JsBarcode from 'jsbarcode'

// Code 128 — the standard 1D format every handheld / phone scanner reads.
const BARCODE_FORMAT = 'CODE128'

/**
 * A check-in's barcode, built on the frontend only (nothing is stored on the backend):
 * Serial Number-Product Name-Quantity, e.g. "RP-1051-Product-A-120". Code 128 carries
 * plain ASCII only, so other characters (e.g. Arabic) are dropped; if the name has
 * nothing left, the request reference stands in for it.
 */
export function inboundBarcode(serial: string, name: string, qty: number | string, reference: string): string {
  const part = (v: string, max: number) =>
    v.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '')
  return [part(serial, 20), part(name, 20) || part(reference, 20), part(String(qty), 8)].filter(Boolean).join('-')
}

function barcodeSvg(value: string): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, value, { format: BARCODE_FORMAT, height: 70, width: 2, fontSize: 16, font: 'Arial', textMargin: 4, margin: 6 })
  return new XMLSerializer().serializeToString(svg)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/** Opens the browser print dialog with a single sticker-sized label. */
export function printBarcode(value: string, lines: string[] = []) {
  const w = window.open('', '_blank', 'width=420,height=360')
  if (!w) return false // popup blocked
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(value)}</title>
<style>
  @page { size: 60mm 40mm; margin: 2mm; }
  html, body { margin: 0; font-family: 'IBM Plex Sans', Arial, sans-serif; }
  .label { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 6px; text-align: center; }
  .label svg { max-width: 100%; height: auto; }
  .line { font-size: 12px; color: #112A38; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style></head><body>
<div class="label">${lines.filter(Boolean).map((l) => `<div class="line">${esc(l)}</div>`).join('')}${barcodeSvg(value)}</div>
<script>window.onload = function () { window.focus(); window.print(); setTimeout(function () { window.close() }, 300) }</script>
</body></html>`)
  w.document.close()
  return true
}
