import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'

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

/**
 * The panel only talks to its own origin. Of the API it can reach what it uses and nothing else;
 * the rest of /api answers 404. The address is resolved first, so "/api/panel/../dev" does not pass.
 */
const forward = (target: string, allowed: string[]): Record<string, ProxyOptions> => ({
  '/api': {
    target,
    changeOrigin: false,
    bypass: (request) => {
      const { pathname } = new URL(request.url ?? '/', 'http://panel')
      return allowed.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ? undefined : false
    },
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const api = env.API_INTERNAL_URL || 'http://127.0.0.1:5320'
  return {
    plugins: [react(), tailwindcss(), contentPolicy],
    // The sign-in page of the dev server can fetch the code of the second factor.
    server: { port: 5310, proxy: forward(api, ['/api/panel', '/api/dev/totp']), headers },
    preview: { port: 5310, proxy: forward(api, ['/api/panel']), headers: { ...headers, 'Cache-Control': 'no-store' } },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
  }
})
