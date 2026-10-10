import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    server: {
      port: 3001,          // ton port React
      host: '0.0.0.0',     // pour accepter les connexions externes
      allowedHosts: [
        'unphysiological-unweariedly-hailee.ngrok-free.dev' // ton URL Ngrok
      ],
      // Test mobile via tunnel ngrok (2026-10-02) : le compte ngrok gratuit ne permet
      // qu'UN SEUL tunnel actif (ERR_NGROK_334 si on essaie d'en ouvrir un 2e pour le
      // backend) — un téléphone en 4G ne peut de toute façon jamais joindre
      // "localhost:8000" (ça désigne le téléphone lui-même, pas la machine de dev).
      // Plutôt qu'un 2e tunnel, Vite relaie lui-même /api/* vers le vrai backend —
      // un seul tunnel (le frontend) suffit. Actif avec VITE_API_BASE_URL='' dans
      // .env.local (voir pages/*.tsx::API_BASE_URL, ?? au lieu de || pour que la
      // chaîne vide soit respectée au lieu de retomber sur localhost:8000).
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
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
          // Terrain souvent hors-ligne : on garde l'app shell et assets en cache, et on
          // met en cache les reponses SoilGrids/Open-Meteo/Supabase deja vues (network
          // first, avec repli sur le cache si la connexion tombe pendant une mesure).
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webp}'],
          // Le bundle JS principal (non code-splitte, ~3.3MB) depasse la limite par
          // defaut de Workbox (2MB) et faisait echouer le build de production. Releve
          // a 5MB en attendant un vrai code-splitting (build.rollupOptions.manualChunks)
          // - hors scope ici, pas lie au bug corrige dans ce commit.
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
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
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    },
    build: {
      rollupOptions: {
        output: {
          // Bundle unique de 3.3MB avant ce découpage — tout le monde téléchargeait
          // TensorFlow.js + Teachable Machine (lourds, utilisés seulement par
          // l'ancienne page /analyse-sol) même pour visiter la page d'accueil. Isole
          // les grosses libs tierces dans leurs propres chunks, mis en cache par le
          // navigateur indépendamment du code applicatif (qui change plus souvent).
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('@tensorflow') || id.includes('@teachablemachine')) return 'vendor-ml';
            if (id.includes('leaflet')) return 'vendor-leaflet';
            if (id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('react-router') || id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
            return 'vendor';
          },
        },
      },
    },
  };
});
