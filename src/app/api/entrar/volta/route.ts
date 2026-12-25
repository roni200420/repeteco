import { NextResponse, type NextRequest } from 'next/server'
import { appConfigurado } from '@/servidor/app'
import { COOKIE_DA_ENTRADA, concluirEntrada, type ResultadoDaEntrada } from '@/servidor/entrada'
import { SITE, VOLTA_DA_ENTRADA } from '@/servidor/site'

export const maxDuration = 40

/** O GitHub devolve a pessoa aqui. Daqui ela vai direto para o próprio ano, sem sessão e sem cookie. */
export async function GET(pedido: NextRequest) {
  const app = appConfigurado(), retorno = pedido.nextUrl.searchParams, cookie = pedido.cookies.get(COOKIE_DA_ENTRADA)?.value
  const resultado: ResultadoDaEntrada = app ? await concluirEntrada(app, VOLTA_DA_ENTRADA, retorno, cookie) : { erro: 'falhou' }

  const destino = 'login' in resultado ? `/${resultado.login.toLowerCase()}` : `/?entrada=${resultado.erro}`
  const resposta = NextResponse.redirect(new URL(destino, SITE), 303)
  resposta.headers.set('cache-control', 'no-store')
  // Com duas abas abertas, o cookie pode ser da outra entrada, que ainda está no meio.
  if (cookie?.startsWith(`${retorno.get('state')}.`)) resposta.cookies.delete({ name: COOKIE_DA_ENTRADA, path: '/api/entrar' })
  return resposta
}
