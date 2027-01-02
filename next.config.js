/** @type {import('next').NextConfig} */
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  // app-build-manifest.json is an internal Next.js App Router file that
  // isn't actually served as a static asset — precaching it 404s and fails
  // the whole service worker install (which then never activates), so it
  // must be excluded from the precache list.
  buildExcludes: [/app-build-manifest\.json$/],
  // Everything else in public/ is downloaded by every visitor on their first visit. Keep out what few people need:
  // the Jira proxy bundles (14 MB) and artwork of single tools, which is cached when that tool is opened instead.
  publicExcludes: ['!noprecache/**/*', '!*.zip', '!jira-*.js', '!games/**/*', '!wallpapers/**/*', '!meme-party/**/*'],
  runtimeCaching: [
    {
      // Asks "is the server there, and which version?" — an answer from cache would be wrong by definition.
      urlPattern: /\/api\/version$/i,
      handler: 'NetworkOnly',
    },
    {
      // A Meme Khó Đỡ room depends on a per-user token header, which cache keys ignore — never cache it.
      urlPattern: /\/api\/meme-party\//i,
      handler: 'NetworkOnly',
    },
    {
      urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'google-fonts',
        expiration: { maxEntries: 4, maxAgeSeconds: 365 * 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /\.(?:eot|otf|ttc|ttf|woff|woff2|font\.css)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-font-assets',
        expiration: { maxEntries: 4, maxAgeSeconds: 7 * 24 * 60 * 60 },
      },
    },
    {
      urlPattern: ({ url }) => url.origin === self.origin && /^\/(?:games|wallpapers|meme-party)\//.test(url.pathname),
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'tool-artwork',
        expiration: { maxEntries: 450, maxAgeSeconds: 30 * 24 * 60 * 60 },
      },
    },
    {
      // The AR engine, 6.5 MB: kept apart from the other scripts, which would push it out within a day.
      urlPattern: ({ url }) => url.origin === self.origin && url.pathname.startsWith('/noprecache/xr8/'),
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'ar-engine',
        expiration: { maxEntries: 4, maxAgeSeconds: 60 * 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-image-assets',
        expiration: { maxEntries: 64, maxAgeSeconds: 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /\.(?:js)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-js-assets',
        expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /\.(?:css|less)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-style-assets',
        expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /^https:\/\/.*\/api\/.*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'apis',
        expiration: { maxEntries: 16, maxAgeSeconds: 24 * 60 * 60 },
        networkTimeoutSeconds: 10,
      },
    },
    {
      // Pages: always the latest when online; offline, the last copy seen or the one saved by worker/index.js.
      urlPattern: ({ request, url }) => request.mode === 'navigate' && url.origin === self.origin && !url.pathname.startsWith('/api/'),
      handler: 'NetworkFirst',
      options: {
        cacheName: 'pages',
        expiration: { maxEntries: 32, maxAgeSeconds: 7 * 24 * 60 * 60 },
        networkTimeoutSeconds: 10,
        plugins: [{ handlerDidError: async ({ request }) => self.offlinePage(request) }],
      },
    },
    {
      // Exclude local proxy (http://127.0.0.1:*) — let browser's native fetch handle PNA preflight
      urlPattern: /^(?!http:\/\/127\.0\.0\.1).*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'others',
        expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
        networkTimeoutSeconds: 10,
      },
    },
  ],
})

const nextConfig = {
  // Ships newer syntax than the browsers inside TVs up to about 2021 can read, and Real Action meets them through it.
  transpilePackages: ['@supabase/supabase-js', '@supabase/realtime-js', '@supabase/phoenix', '@supabase/auth-js', '@supabase/postgrest-js', '@supabase/storage-js', '@supabase/functions-js', 'iceberg-js'],
  // Typed letter by letter with a TV remote: keep it short.
  redirects: async () => [{ source: '/tv', destination: '/tools/games/real-action/tv', permanent: false }],
  env: {
    // Short commit of the running build, shown in Settings → Phiên bản.
    NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7),
  },
  api: {
    bodyParser: {
      sizeLimit: '500mb', // Allow large folder uploads
    },
  },
}

module.exports = withPWA(nextConfig)
