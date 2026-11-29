// Vercel function: forwards /inventory/* to the Odoo backend for this environment.
// vercel.json rewrites can't read environment variables, so the backend address lives
// here instead — VITE_API_BASE_URL is set per environment (Production / Preview) in Vercel.
// Same-origin proxying keeps CORS out of the picture and lets the session cookie through.

const HOP_BY_HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', 'content-length']

async function handler(request) {
  const base = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
  if (!base) {
    return Response.json({ status: 'error', message: 'Backend URL is not configured (VITE_API_BASE_URL).', data: {}, code: 500 }, { status: 500 })
  }

  // vercel.json rewrites /inventory/:path* → /api/proxy?__path=:path* (other query params pass through)
  const url = new URL(request.url)
  const path = url.searchParams.get('__path') || ''
  url.searchParams.delete('__path')
  const target = `${base}/inventory/${path}${url.search}`

  const headers = new Headers(request.headers)
  for (const h of HOP_BY_HOP) headers.delete(h)
  const hasBody = !['GET', 'HEAD'].includes(request.method)

  let upstream
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: 'manual',
    })
  } catch (e) {
    return Response.json({ status: 'error', message: `Backend unreachable: ${e instanceof Error ? e.message : e}`, data: {}, code: 502 }, { status: 502 })
  }

  // fetch already decoded the body, so drop encoding/length; keep every Set-Cookie separately
  const out = new Headers()
  upstream.headers.forEach((value, key) => {
    if (key === 'set-cookie' || key === 'content-encoding' || HOP_BY_HOP.includes(key)) return
    out.set(key, value)
  })
  for (const cookie of upstream.headers.getSetCookie?.() ?? []) out.append('set-cookie', cookie)

  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out })
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const PATCH = handler
export const DELETE = handler
export const OPTIONS = handler
