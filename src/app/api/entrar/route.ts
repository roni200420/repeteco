import { NextResponse, type NextRequest } from 'next/server'
import { appConfigurado } from '@/servidor/app'
import { comecarEntrada } from '@/servidor/entrada'
import { SITE, VOLTA_DA_ENTRADA } from '@/servidor/site'

export async function GET(pedido: NextRequest) {
  const app = appConfigurado()
  if (!app) return irPara('/')
  // O GitHub só devolve a pessoa para o endereço principal, e o cookie precisa nascer lá.
  if (pedido.headers.get('host') !== new URL(SITE).host) return irPara('/api/entrar')

  const { endereco, cookie } = comecarEntrada(app, VOLTA_DA_ENTRADA)
  const resposta = irPara(endereco)
  resposta.cookies.set(cookie)
  return resposta
}

function irPara(endereco: string) {
  const resposta = NextResponse.redirect(new URL(endereco, SITE), 303)
  resposta.headers.set('cache-control', 'no-store')
  return resposta
}
