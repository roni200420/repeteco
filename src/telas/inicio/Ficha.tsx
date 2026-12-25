import { AUTOR, CODIGO, EDICAO, ENDERECO, MARCA } from '@/dominio/marca'
import { SITE } from '@/servidor/site'

const FICHA = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: MARCA, alternateName: ENDERECO, inLanguage: 'pt-BR' },
    {
      '@type': 'WebApplication',
      '@id': `${SITE}/#app`,
      url: `${SITE}/`,
      name: MARCA,
      description: `Retrospectiva de ${EDICAO} no GitHub em um filme de até 45 segundos, com a foto da pessoa e uma música feita com os dias de código dela.`,
      image: `${SITE}/opengraph-image.jpg`,
      sameAs: CODIGO,
      applicationCategory: 'EntertainmentApplication',
      operatingSystem: 'Web',
      inLanguage: 'pt-BR',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
      author: { '@type': 'Person', name: AUTOR.nome, url: AUTOR.perfil },
    },
  ],
}

/** O que os buscadores leem para saber o nome do site, o que ele faz e que é de graça. Não aparece na página. */
export const Ficha = () => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FICHA) }} />
