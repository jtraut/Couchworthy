import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The client talks to the Node proxy under /api. In dev, Vite forwards those
// requests to the proxy so there are no CORS hoops and no TMDB key in the browser.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
