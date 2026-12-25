import type { MetadataRoute } from 'next'
import { SITE } from '@/servidor/site'

/** Só as páginas do próprio site. O filme é de quem compartilha o endereço, então nenhum entra aqui. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE}/` }, { url: `${SITE}/r/privacidade` }]
}
