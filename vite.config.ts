/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Jamais de rechargement automatique : la mise à jour attend un appui volontaire.
      registerType: 'prompt',
      injectRegister: false,
      // Cloudflare Access : le manifeste doit être demandé avec le cookie de session.
      useCredentials: true,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'ChefSync',
        short_name: 'ChefSync',
        description: 'Poste chaud : bons, garnitures et stocks pendant le service.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0d1416',
        theme_color: '#0d1416',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
        // /v4/ : maquette de repli, servie telle quelle (jamais remplacée par ChefSync).
        // /connexion : passe par le réseau, pour que Cloudflare Access puisse demander la connexion.
        navigateFallbackDenylist: [/^\/v4\//, /^\/connexion/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { port: 5187, strictPort: true },
  preview: { port: 4187, strictPort: true },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
})
