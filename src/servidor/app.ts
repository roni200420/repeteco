import { createPrivateKey, sign } from 'node:crypto'
import { FalhaDoGitHub } from '@/dominio/falha'

/**
 * O Repeteco é um GitHub App sem nenhuma permissão. Ele só enxerga o que já é público, inclusive as contagens
 * privadas que a própria pessoa decidiu mostrar no perfil. Quem cria o app é scripts/configurar-github.mjs.
 */
export interface AppDoGitHub {
  id: string
  segredo: string
  /** Chave privada em PEM, codificada em base64 para caber em uma variável de ambiente. */
  chave: string
  instalacao: string
}

export function appConfigurado(ambiente: Record<string, string | undefined> = process.env): AppDoGitHub | null {
  const { GITHUB_APP_CLIENT_ID: id, GITHUB_APP_CLIENT_SECRET: segredo } = ambiente
  const { GITHUB_APP_PRIVATE_KEY_B64: chave, GITHUB_APP_INSTALLATION_ID: instalacao } = ambiente
  return id && segredo && chave && instalacao ? { id, segredo, chave, instalacao } : null
}

export const CABECALHOS = {
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2026-03-10',
  'user-agent': 'repeteco',
}

const FOLGA = 5 * 60_000
let guardada: { app: string; valor: string; vence: number } | null = null
let emAndamento: Promise<string> | null = null

/** Credencial de uma hora, renovada sozinha. Vinte pedidos ao mesmo tempo geram uma credencial só. */
export async function credencialDoApp(app = appConfigurado(), agora = Date.now()): Promise<string> {
  if (!app) throw new FalhaDoGitHub('credencial', 'O GitHub App ainda não foi configurado')
  if (guardada?.app === app.id && guardada.vence - agora > FOLGA) return guardada.valor
  emAndamento ??= emitir(app, agora).finally(() => { emAndamento = null })
  return emAndamento
}

async function emitir(app: AppDoGitHub, agora: number): Promise<string> {
  const endereco = `https://api.github.com/app/installations/${app.instalacao}/access_tokens`
  const resposta = await fetch(endereco, {
    method: 'POST',
    headers: { ...CABECALHOS, authorization: `Bearer ${cracha(app, agora)}` },
    signal: AbortSignal.timeout(10_000),
  }).catch((erro) => { throw new FalhaDoGitHub('indisponivel', String(erro)) })
  if (resposta.status !== 201) throw new FalhaDoGitHub('credencial', `Emissão da credencial: HTTP ${resposta.status}`)
  const { token, expires_at } = (await resposta.json()) as { token: string; expires_at: string }
  guardada = { app: app.id, valor: token, vence: Date.parse(expires_at) }
  return token
}

/** JWT de nove minutos que prova que somos o app. O minuto a menos cobre relógio atrasado. */
export function cracha({ id, chave }: Pick<AppDoGitHub, 'id' | 'chave'>, agora: number): string {
  const segundos = Math.floor(agora / 1000)
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const corpo = `${parte({ alg: 'RS256', typ: 'JWT' })}.${parte({ iat: segundos - 60, exp: segundos + 540, iss: id })}`
  const pem = Buffer.from(chave, 'base64').toString()
  return `${corpo}.${sign('RSA-SHA256', Buffer.from(corpo), createPrivateKey(pem)).toString('base64url')}`
}
