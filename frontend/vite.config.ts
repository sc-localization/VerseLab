import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendHost = env.VITE_BACKEND_HOST || 'backend';
  const backendUrl = `http://${backendHost}:8000`;

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      watch: {
        usePolling: true,
      },
      proxy: {
        '/api': backendUrl,
        '/ws': {
          target: backendUrl,
          ws: true,
        },
        '/health': backendUrl,
      },
    },
  };
});
