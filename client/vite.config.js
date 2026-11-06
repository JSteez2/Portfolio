// vite.config.js
// Vite runs the React dev server on port 5173. Any request to /api is forwarded
// ("proxied") to the Express server on port 3001, so the browser thinks it's all one site.

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
