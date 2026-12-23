import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The panel only talks to its own origin; /api is forwarded to the API server.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const api = env.API_INTERNAL_URL || 'http://127.0.0.1:5320'
  const proxy = { '/api': { target: api, changeOrigin: false } }
  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5310, proxy },
    preview: { port: 5310, proxy },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'], passWithNoTests: true },
  }
})
