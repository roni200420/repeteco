import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { CABECALHOS, type AppDoGitHub } from './app'

/**
 * Entrar com o GitHub serve para uma coisa só: descobrir o usuário da pessoa sem ela digitar.
 * Não existe sessão. A autorização é usada em uma consulta e apagada em seguida.
 */
export const COOKIE_DA_ENTRADA = 'repeteco_entrada'
const DEZ_MINUTOS = 600

const aleatorio = () => randomBytes(32).toString('base64url')

export function comecarEntrada(app: AppDoGitHub, volta: string) {
  const estado = aleatorio(), prova = aleatorio()
  const endereco = new URL('https://github.com/login/oauth/authorize')
  endereco.search = new URLSearchParams({
    client_id: app.id,
    redirect_uri: volta,
    state: estado,
    code_challenge: createHash('sha256').update(prova).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  return {
    endereco: endereco.href,
    cookie: {
      name: COOKIE_DA_ENTRADA,
      value: `${estado}.${prova}`,
      httpOnly: true,
      secure: volta.startsWith('https:'),
      sameSite: 'lax' as const,
      path: '/api/entrar',
      maxAge: DEZ_MINUTOS,
    },
  }
}

export type ResultadoDaEntrada = { login: string } | { erro: 'cancelada' | 'expirada' | 'falhou' }

export async function concluirEntrada(
  app: AppDoGitHub, volta: string, retorno: URLSearchParams, cookie: string | undefined,
): Promise<ResultadoDaEntrada> {
  const [estado = '', prova = ''] = (cookie ?? '').split('.')
  if (!estado || !iguais(estado, retorno.get('state') ?? '')) return { erro: 'expirada' }
  const recusa = retorno.get('error')
  if (recusa === 'access_denied') return { erro: 'cancelada' }

  try {
    // Qualquer um escreve no endereço, então só entra no registro o que tem cara de código de erro.
    if (recusa) throw new Error(`O GitHub recusou a entrada: ${/^\w{1,60}$/.test(recusa) ? recusa : 'sem motivo conhecido'}`)
    const autorizacao = await trocarCodigo(app, volta, retorno.get('code') ?? '', prova)
    if (!autorizacao) return { erro: 'expirada' }
    try {
      const login = await quemE(autorizacao)
      if (!login) throw new Error('O GitHub não disse quem entrou')
      return { login }
    } finally {
      await esquecer(app, autorizacao)
    }
  } catch (erro) {
    console.error(erro)
    return { erro: 'falhou' }
  }
}

function iguais(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

async function trocarCodigo(app: AppDoGitHub, volta: string, codigo: string, prova: string): Promise<string | null> {
  const resposta = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'user-agent': 'repeteco' },
    body: new URLSearchParams({
      client_id: app.id, client_secret: app.segredo, code: codigo, redirect_uri: volta, code_verifier: prova,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  // O GitHub responde 200 também quando recusa: quem decide é o corpo.
  const { access_token, error } = (await resposta.json()) as { access_token?: string; error?: string }
  // Código vencido ou repetido é de quem demorou. Qualquer outra recusa é problema do site, como um segredo trocado.
  if (!access_token && error !== 'bad_verification_code') throw new Error(`O GitHub recusou a troca do código: ${error}`)
  return access_token ?? null
}

async function quemE(autorizacao: string): Promise<string | undefined> {
  const resposta = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...CABECALHOS, authorization: `Bearer ${autorizacao}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: '{ viewer { login } }' }),
    signal: AbortSignal.timeout(10_000),
  })
  const { data } = (await resposta.json()) as { data?: { viewer: { login: string } } }
  return data?.viewer.login
}

/**
 * Apaga a autorização inteira: o app some da lista de aplicativos autorizados da pessoa. Se não der, ela entra do mesmo
 * jeito, mas o registro avisa: a página de privacidade promete isto.
 */
async function esquecer(app: AppDoGitHub, autorizacao: string) {
  await fetch(`https://api.github.com/applications/${app.id}/grant`, {
    method: 'DELETE',
    headers: {
      ...CABECALHOS,
      authorization: `Basic ${Buffer.from(`${app.id}:${app.segredo}`).toString('base64')}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ access_token: autorizacao }),
    signal: AbortSignal.timeout(10_000),
  }).then(({ ok, status }) => {
    if (!ok) throw new Error(`HTTP ${status}`)
  }).catch((erro) => console.error('A autorização não foi apagada:', erro))
}
