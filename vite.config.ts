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
      // Plus de clé en dur ici : la clé doit venir de .env.local (VITE_GEMINI_API_KEY),
      // jamais d'un secret codé en clair dans un fichier versionné.
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || env.VITE_API_KEY || ""),
      'process.env.VITE_API_KEY': JSON.stringify(env.VITE_API_KEY || env.VITE_GEMINI_API_KEY || ""),
      '__API_KEY__': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || "")
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
