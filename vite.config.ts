import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3001,          // ton port React
      host: '0.0.0.0',     // pour accepter les connexions externes
      allowedHosts: [
        'unphysiological-unweariedly-hailee.ngrok-free.dev' // ton URL Ngrok
      ]
    },
    plugins: [react()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || env.VITE_API_KEY || "AIzaSyDX8yiUmGbamVuGU_MjsapAUXduoPprX8s"),
      'process.env.VITE_API_KEY': JSON.stringify(env.VITE_API_KEY || env.VITE_GEMINI_API_KEY || "AIzaSyDX8yiUmGbamVuGU_MjsapAUXduoPprX8s"),
      '__API_KEY__': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || "AIzaSyDX8yiUmGbamVuGU_MjsapAUXduoPprX8s")
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
