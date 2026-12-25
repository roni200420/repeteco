import { loginValido } from '@/dominio/login'
import { lerAno, type AnoLido } from '@/servidor/ano'

export const maxDuration = 20

const QUINZE_MINUTOS = 'public, s-maxage=900'
const CINCO_MINUTOS = 'public, s-maxage=300'

export async function GET(_pedido: Request, { params }: RouteContext<'/api/ano/[login]'>) {
  const login = (await params).login.toLowerCase()
  const lido: AnoLido = loginValido(login) ? await lerAno(login) : { motivo: 'inexistente' }
  if ('ano' in lido) return responder(lido.ano, 200, QUINZE_MINUTOS)

  const { motivo } = lido
  const temporario = motivo === 'indisponivel'
  return responder({ motivo }, temporario ? 503 : 404, temporario || motivo === 'vazio' ? 'no-store' : CINCO_MINUTOS)
}

const responder = (corpo: object, status: number, cache: string) =>
  Response.json(corpo, { status, headers: { 'cache-control': cache } })
