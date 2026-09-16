import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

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
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'AgriScan+',
          short_name: 'AgriScan+',
          description: "Diagnostic sol et itineraire technique cultural pour l'agriculture de precision au Senegal",
          theme_color: '#16a34a',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        },
        workbox: {
          // Terrain souvent hors-ligne : on garde l'app shell + assets en cache, et on
          // met en cache les reponses SoilGrids/Open-Meteo/Supabase deja vues (network
          // first, avec repli sur le cache si la connexion tombe pendant une mesure).
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/(rest\.soilgrids\.org|api\.open-meteo\.com|.*\.supabase\.co)\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'agriscan-api-cache',
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 },
                networkTimeoutSeconds: 8,
              },
            },
          ],
        },
      }),
    ],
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
