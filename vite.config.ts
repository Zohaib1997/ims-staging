import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_BASE_URL?.replace(/\/+$/, '')

  return {
    plugins: [react()],
    server: target
      ? {
          // Proxy API calls in dev so the browser stays same-origin (the Odoo
          // backend sends no CORS headers). The session cookie then works too.
          proxy: {
            '/inventory': {
              target,
              changeOrigin: true,
              secure: true,
            },
          },
        }
      : undefined,
  }
})
