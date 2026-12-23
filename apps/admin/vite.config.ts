import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Everything the panel loads comes from its own origin. Styles need `unsafe-inline` for the
 * positions React writes into style attributes; scripts do not. The dev server injects inline
 * scripts, so the policy is part of the build only.
 */
const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

const contentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
  ],
}

// The headers a real host has to send as well; see README.
const headers = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
}

// The panel only talks to its own origin; /api is forwarded to the API server.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const api = env.API_INTERNAL_URL || 'http://127.0.0.1:5320'
  const proxy = { '/api': { target: api, changeOrigin: false } }
  return {
    plugins: [react(), tailwindcss(), contentPolicy],
    server: { port: 5310, proxy, headers },
    preview: { port: 5310, proxy, headers: { ...headers, 'Cache-Control': 'no-store' } },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
  }
})
