import type { NextConfig } from 'next'

const DESENVOLVIMENTO = process.env.NODE_ENV === 'development'

/** Tudo é do próprio site. De fora, só a foto de perfil e os dados públicos que o navegador pede ao GitHub. */
const SEGURANCA = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${DESENVOLVIMENTO ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://avatars.githubusercontent.com",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self' blob: data: https://avatars.githubusercontent.com https://api.github.com https://github.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self' https://github.com",
  "frame-ancestors 'none'",
].join('; ')

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  poweredByHeader: false,
  agentRules: false,
  // Com os módulos juntados em um grupo só, o Mediabunny rodava duas vezes e reclamava no console.
  experimental: { agentUpgrade: false, turbopackScopeHoisting: false },
  images: { unoptimized: true },
  // As páginas já são HTML completo e estático: os robôs que montam a prévia do link podem usar a mesma cópia.
  htmlLimitedBots: /repeteco-nenhum-robo/,
  async headers() {
    return [
      {
        source: '/:caminho*',
        headers: [
          { key: 'Content-Security-Policy', value: SEGURANCA },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/fontes/:arquivo*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/vitrine/:arquivo*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ]
  },
}

export default nextConfig
