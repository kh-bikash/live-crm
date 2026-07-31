import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev the API and the websocket are proxied through Vite, so the browser
// only ever talks to one origin and there is no CORS/cookie friction.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true, changeOrigin: true },
      '/health': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
});
