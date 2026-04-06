import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        // Suppress ECONNREFUSED when backend is down — dashboard shows "OFFLINE" state instead
        configure: (proxy) => {
          proxy.on('error', (err, _req, res) => {
            if (err.code === 'ECONNREFUSED' || err.code === 'EPIPE') {
              // Backend not reachable — respond with 503 so UI can show offline state
              if (res && !res.headersSent && res.writeHead) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Backend offline', code: 503 }));
              }
            }
          });
        },
      },
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            // Silently absorb WS proxy errors (EPIPE, ECONNREFUSED)
            // The dashboard's auto-reconnect logic handles the rest
            if (err.code !== 'ECONNREFUSED' && err.code !== 'EPIPE') {
              console.error('[ws proxy]', err.message);
            }
          });
        },
      },
    },
  },
})
