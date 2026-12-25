import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { loginValido } from '@/dominio/login'
import { AUTOR, EDICAO } from '@/dominio/marca'
import { Sala } from '@/telas/filme/Sala'

/** A página é igual para todo mundo até o navegador buscar o ano, então cada endereço vira um arquivo pronto. */
export const ensureStatic = 'navigation'

/** Endereços que robôs procuram em qualquer site. Nenhum é de gente. */
const DE_ROBO = /^(?:wp-(?:admin|content|includes|json|login)|wordpress|phpmyadmin|cgi-bin)$/

export const generateStaticParams = () => [{ login: AUTOR.login }]

export async function generateMetadata({ params }: PageProps<'/[login]'>): Promise<Metadata> {
  const login = (await params).login.toLowerCase()
  if (!loginValido(login) || DE_ROBO.test(login)) notFound()
  const titulo = `O ${EDICAO} de @${login} no GitHub`, descricao = 'Um filme de até 45 segundos, com as cores da foto e uma música feita com os dias de código.'
  const imagem = { url: `/${login}/og.jpg`, width: 1200, height: 630, alt: titulo }
  return {
    title: titulo,
    description: descricao,
    // O filme é de quem compartilha o endereço. Ele não precisa aparecer em buscas.
    robots: { index: false },
    alternates: { canonical: `/${login}` },
    openGraph: { title: titulo, description: descricao, url: `/${login}`, type: 'website', locale: 'pt_BR', images: [imagem] },
    twitter: { card: 'summary_large_image', images: [imagem] },
  }
}

export default async function PaginaDoFilme({ params }: PageProps<'/[login]'>) {
  const { login } = await params, minusculo = login.toLowerCase()
  if (!loginValido(login) || DE_ROBO.test(minusculo)) notFound()
  if (login !== minusculo) permanentRedirect(`/${minusculo}`)
  return (
    <>
      {/* O ano é pedido assim que o HTML chega, e não só depois do código. Com <link rel="preload"> o Safari pediria duas vezes. */}
      <script dangerouslySetInnerHTML={{ __html: `anoAdiantado=fetch('/api/ano/${login}').catch(()=>{})` }} />
      <Sala login={login} />
    </>
  )
}
