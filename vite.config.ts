import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'

// The NHL APIs don't send CORS headers, so the browser can't call them directly.
// In dev (and `vite preview`) we forward requests through these proxies instead.
const proxy: Record<string, ProxyOptions> = {
  '/nhl-web': {
    target: 'https://api-web.nhle.com',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/nhl-web/, '/v1'),
  },
  '/nhl-stats': {
    target: 'https://api.nhle.com',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/nhl-stats/, '/stats/rest/en'),
  },
}

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
})
