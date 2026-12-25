import { cacheLife, cacheTag } from 'next/cache'
import { loginValido } from '@/dominio/login'
import { AUTOR } from '@/dominio/marca'
import { lerAno } from '@/servidor/ano'
import { desenharPrevia } from '@/servidor/previa'

export const maxDuration = 20

export const generateStaticParams = () => [{ login: AUTOR.login }]

async function previa(login: string): Promise<string> {
  'use cache'
  cacheTag(`ano:${login}`)
  const lido = await lerAno(login)
  if (!('ano' in lido)) {
    // Pode ser só falta de cota: a imagem genérica dura o mínimo que uma rota pronta aceita.
    cacheLife({ revalidate: 60, expire: 300 })
    return desenharPrevia(login, null)
  }
  // Quem compartilha espera ver o número do filme. Sem servir a vencida: a rede social guarda a primeira que recebe.
  cacheLife({ revalidate: 3600, expire: 3660 })
  return desenharPrevia(login, lido.ano)
}

export async function GET(_pedido: Request, { params }: RouteContext<'/[login]/og.jpg'>) {
  const login = (await params).login.toLowerCase()
  if (!loginValido(login)) return new Response(null, { status: 404 })
  // A prévia tem a foto e o nome da pessoa: as redes podem mostrar, os buscadores não devem guardar.
  return new Response(Buffer.from(await previa(login), 'base64'), {
    headers: { 'content-type': 'image/jpeg', 'x-robots-tag': 'noindex' },
  })
}
