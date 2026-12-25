import type { MetadataRoute } from 'next'
import { SITE } from '@/servidor/site'

/** As páginas de cada pessoa já pedem para não aparecer em buscas. Bloquear aqui impediria a prévia do link nas redes. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${SITE}/sitemap.xml` }
}
