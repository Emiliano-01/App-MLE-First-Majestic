import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/App-MLE-First-Majestic/' : '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-fm.png', 'logo-official.png', 'auth-bg.png', 'favicon.ico'],
      manifest: {
        name: 'Portal Minera La Encantada',
        short_name: 'Minera La Encantada',
        description: 'Portal de Pases de Salida, Mantenimiento y Control de Abordaje',
        theme_color: '#051553',
        background_color: '#051553',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'logo-fm.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'logo-fm.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}']
      }
    })
  ]
});
