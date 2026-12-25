import { defineConfig } from 'vite';
import { maxBytes } from './collaboration/match/decode.mjs';
import { replayMp4Plugin } from './server/replayMp4.ts';
import { analysisAssetsPlugin } from './server/analysisAssets.ts';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import opponentMotion from './src/content/opponent-motion.json' with { type: 'json' };
import { projectDrillsPlugin } from './server/projectDrills.ts';
import { projectConfigsPlugin } from './server/projectConfigs.ts';
import { projectShotsPlugin } from './server/projectShots.ts';

export default defineConfig({
  // Show the worker's actual ceiling without loading Ajv on the UI thread.
  define: { __MATCH_ANALYSIS_MIB__: JSON.stringify(maxBytes / (1024 * 1024)) },
  plugins: [
    analysisAssetsPlugin(),
    replayMp4Plugin(),
    projectDrillsPlugin(),
    projectShotsPlugin(),
    projectConfigsPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: 'Tenmulate Tennis Rehearsal',
        short_name: 'Tenmulate',
        description: 'First-person tennis timing, rhythm, and tactical visualization.',
        theme_color: '#080c0f',
        background_color: '#080c0f',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Keep the active 120 Hz library offline; retained review bundles are
        // evidence, not additional downloads required to start practice.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,glb,json,txt}'],
        globIgnores: ['licenses/mediabunny-replay-source.txt', 'assets/analysis/**', 'assets/{analyze,analysis.worker,pose.worker,poseRuntime,tfjs}*', 'assets/venues/**', 'assets/audience/**',
          // A fresh install must not fetch the demo on an ordinary visit.
          'assets/sample-*.js',
          // Optional video tools should not compete with first-page downloads.
          'assets/{renderReplayVideo,encodeReplayAac,verifyRecording.worker,ComparisonExportModal,decodedVideo,nativePlayback,nativeVideo,avcSeek,videoFrames,previewFrames,reviewSession,previewFilmstrip,indexVideo.worker,speed.worker,serve.worker,data.worker}-*'],
        manifestTransforms: [async (entries) => ({
          manifest: entries.filter(({ url }) => !url.startsWith('assets/opponents/')
            || !url.endsWith('.glb') || url === opponentMotion.url.slice(1)),
          warnings: [],
        })],
        runtimeCaching: [{
          urlPattern: /\/assets\/sample-[a-zA-Z0-9_-]+\.js$/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-replay-demo-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 2, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/(?:analysis\/|(?:analyze|analysis\.worker|pose\.worker|poseRuntime|tfjs)[^/]*\.(?:js|css)$)/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-analysis-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 16, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/(?:renderReplayVideo|verifyRecording\.worker|ComparisonExportModal|decodedVideo|nativePlayback|nativeVideo|avcSeek|videoFrames|previewFrames|reviewSession|previewFilmstrip|indexVideo\.worker|speed\.worker|serve\.worker|data\.worker)-[a-zA-Z0-9_-]+\.(?:js|css)$/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-video-tools-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 24, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/audio\/[a-z0-9-]+\.[a-f0-9]{12}\.(?:wav|mp3)$/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-audio-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 20, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/venues\/room-(?:128|256)\.[a-f0-9]{12}\.bin$/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-room-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 2, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/venues\/(hard-open-arena|clay-sunset-arena|grass-center-court|timber-hall|clay-stadium|covered-grass-arena)\/\1(?:\.performance)?\.[a-f0-9]{12}\.glb$/,
          handler: 'CacheFirst',
          options: { cacheName: 'tenmulate-venues-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 12, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }, {
          urlPattern: /\/assets\/venues\/(hard-open-arena|clay-sunset-arena|grass-center-court|timber-hall|clay-stadium|covered-grass-arena)\/manifest\.json$/,
          handler: 'NetworkFirst',
          options: { cacheName: 'tenmulate-venue-manifests-v1', networkTimeoutSeconds: 3,
            cacheableResponse: { statuses: [200] } },
        }, {
          urlPattern: /\/assets\/(?:audience\/spectators-(?:front|back)-(?:512|1024)\.webp|venues\/[a-z-]+\/audience-seats\.[a-f0-9]{12}\.json)$/,
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'tenmulate-audience-v1', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 10, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } },
        }],
        cleanupOutdatedCaches: true,
        // Review queries select client-side state, not a different HTML shell.
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^(camera|version|venue|quality|audience|timeOfDay|lighting)$/],
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^\/(?:quick-practice|drills|editor|video-analysis|video-comparison|match-replay|index\.html)\/?(?:\?|$)/, /^\/(?:\?|$)/],
        navigateFallbackDenylist: [/^\/venue-review\.html/, /^\/__tenmulate\//],
      },
    }),
  ],
  worker: { format: 'es' },
  server: {
    host: '127.0.0.1',
    port: 4173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    rolldownOptions: {
      input: { app: 'index.html', venueReview: 'venue-review.html' },
      // Keep the large, stable Three modules independently cacheable
      // when stroke, venue and session code changes between releases.
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.core\.js$/ },
            // Cache the always-loaded sky and mesh helpers with WebGL.
            // Leave the model loader and mesh decoder on their lazy paths.
            { name: 'three-webgl', includeDependenciesRecursively: false,
              test: /[\\/]three[\\/](?:build[\\/]three\.module|examples[\\/]jsm[\\/](?:environments|objects|utils)[\\/]\w+)\.js$/ },
          ],
        },
      },
    },
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 550,
  },
});
