import type { Metadata, Viewport } from 'next'
import { EDICAO, MARCA } from '@/dominio/marca'
import { SITE } from '@/servidor/site'
import './globals.css'

const DESCRICAO = `Suas contribuições de ${EDICAO} no GitHub viram um filme de até 45 segundos, com a sua foto na capa, as cores dela em cada cena e uma música feita com os seus dias de código.`

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${MARCA}: aperta o play no seu ${EDICAO}`, template: `%s | ${MARCA}` },
  description: DESCRICAO,
  applicationName: MARCA,
  authors: [{ name: 'Ronier Ferreira', url: 'https://github.com/roni200420' }],
  openGraph: { siteName: MARCA, locale: 'pt_BR', type: 'website', url: '/', title: `Aperta o play no seu ${EDICAO}`, description: DESCRICAO },
  twitter: { card: 'summary_large_image' },
}

export const viewport: Viewport = { themeColor: '#000b30', viewportFit: 'cover' }

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR">
      <head>
        {['special-gothic-expanded-one', 'special-gothic'].map((nome) => (
          <link key={nome} rel="preload" href={`/fontes/${nome}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body>{children}</body>
    </html>
  )
}
