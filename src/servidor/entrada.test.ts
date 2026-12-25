import { createHash, createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appConfigurado, cracha, credencialDoApp, type AppDoGitHub } from './app'
import { comecarEntrada, concluirEntrada } from './entrada'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const app: AppDoGitHub = {
  id: 'Iv23teste', segredo: 'segredo-de-teste', instalacao: '77',
  chave: Buffer.from(privateKey.export({ type: 'pkcs1', format: 'pem' })).toString('base64'),
}
const VOLTA = 'https://repeteco.example/api/entrar/volta'

/** Um GitHub de mentira que cobra as mesmas regras do verdadeiro. */
let codigos: Map<string, string>, vivas: Set<string>, pedidos: string[], emitidas: number
beforeEach(() => {
  codigos = new Map(); vivas = new Set(); pedidos = []; emitidas = 0
  vi.stubGlobal('fetch', vi.fn(async (endereco: string, opcoes: RequestInit) => {
    const { pathname } = new URL(endereco)
    const cabecalhos = new Headers(opcoes.headers)
    const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
    pedidos.push(`${opcoes.method} ${pathname}`)
    if (pathname === '/login/oauth/access_token') {
      const f = opcoes.body as URLSearchParams
      const desafio = codigos.get(f.get('code')!)
      codigos.delete(f.get('code')!)
      const certo = f.get('client_secret') === app.segredo && f.get('redirect_uri') === VOLTA &&
        createHash('sha256').update(f.get('code_verifier')!).digest('base64url') === desafio
      if (!certo) return json({ error: 'bad_verification_code' })
      vivas.add('ghu_1')
      return json({ access_token: 'ghu_1', expires_in: 28800, refresh_token: 'ghr_1', token_type: 'bearer' })
    }
    if (pathname === '/graphql') return json({ data: { viewer: { login: 'octo-teste' } } })
    if (pathname === `/applications/${app.id}/grant`) {
      vivas.delete(JSON.parse(String(opcoes.body)).access_token)
      return new Response(null, { status: 204 })
    }
    if (pathname === '/app/installations/77/access_tokens') {
      const [cabeca, corpo, assinatura] = cabecalhos.get('authorization')!.replace('Bearer ', '').split('.')
      const valido = verify('RSA-SHA256', Buffer.from(`${cabeca}.${corpo}`), publicKey, Buffer.from(assinatura, 'base64url'))
      if (!valido) return json({ message: 'A JSON web token could not be decoded' }, 401)
      return json({ token: `ghs_${++emitidas}`, expires_at: new Date(Date.now() + 3_600_000).toISOString() }, 201)
    }
    return json({ message: 'Not Found' }, 404)
  }))
})
afterEach(() => vi.unstubAllGlobals())

/** Faz o papel da pessoa na tela do GitHub e devolve o endereço de volta. */
function autorizar(endereco: string) {
  const p = new URL(endereco).searchParams
  codigos.set('codigo-1', p.get('code_challenge')!)
  return new URLSearchParams({ code: 'codigo-1', state: p.get('state')! })
}

describe('entrar com o GitHub', () => {
  it('descobre o usuário e apaga a autorização', async () => {
    const { endereco, cookie } = comecarEntrada(app, VOLTA)
    const p = new URL(endereco).searchParams
    expect([p.get('scope'), p.get('code_challenge_method'), p.get('state')!.length]).toEqual([null, 'S256', 43])
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600 })
    expect(await concluirEntrada(app, VOLTA, autorizar(endereco), cookie.value)).toEqual({ login: 'octo-teste' })
    expect(vivas.size).toBe(0)
    expect(pedidos.at(-1)).toBe(`DELETE /applications/${app.id}/grant`)
  })

  it('recusa estado forjado ou navegador sem cookie antes de falar com o GitHub', async () => {
    const { endereco, cookie } = comecarEntrada(app, VOLTA)
    const retorno = autorizar(endereco)
    expect(await concluirEntrada(app, VOLTA, retorno, undefined)).toEqual({ erro: 'expirada' })
    retorno.set('state', 'forjado')
    expect(await concluirEntrada(app, VOLTA, retorno, cookie.value)).toEqual({ erro: 'expirada' })
    expect(pedidos).toHaveLength(0)
  })

  it('não aceita a prova de outro navegador nem o mesmo código duas vezes', async () => {
    const a = comecarEntrada(app, VOLTA), b = comecarEntrada(app, VOLTA)
    const misturado = `${a.cookie.value.split('.')[0]}.${b.cookie.value.split('.')[1]}`
    expect(await concluirEntrada(app, VOLTA, autorizar(a.endereco), misturado)).toEqual({ erro: 'expirada' })
    const retorno = autorizar(a.endereco)
    expect(await concluirEntrada(app, VOLTA, retorno, a.cookie.value)).toEqual({ login: 'octo-teste' })
    expect(await concluirEntrada(app, VOLTA, retorno, a.cookie.value)).toEqual({ erro: 'expirada' })
  })

  it('separa quem desistiu de quem teve problema', async () => {
    const { endereco, cookie } = comecarEntrada(app, VOLTA)
    const state = new URL(endereco).searchParams.get('state')!, registro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const voltar = (error: string) => concluirEntrada(app, VOLTA, new URLSearchParams({ error, state }), cookie.value)
    expect(await voltar('access_denied')).toEqual({ erro: 'cancelada' })
    expect(registro).not.toHaveBeenCalled()
    expect(await voltar('application_suspended')).toEqual({ erro: 'falhou' })
    expect(String(registro.mock.lastCall)).toContain('application_suspended')
    expect(await voltar('texto livre de um link forjado')).toEqual({ erro: 'falhou' })
    expect(String(registro.mock.lastCall)).not.toContain('forjado')
    registro.mockRestore()
  })

  it.each([
    ['o GitHub recusa', async () => new Response(null, { status: 422 }), 'HTTP 422'],
    ['a rede cai', async () => { throw new TypeError('fetch failed') }, 'fetch failed'],
  ])('avisa no registro se a autorização não foi apagada: %s', async (_, apagar, motivo) => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {}), github = fetch
    vi.stubGlobal('fetch', vi.fn((endereco: string, opcoes: RequestInit) => (opcoes.method === 'DELETE' ? apagar() : github(endereco, opcoes))))
    const { endereco, cookie } = comecarEntrada(app, VOLTA)
    expect(await concluirEntrada(app, VOLTA, autorizar(endereco), cookie.value)).toEqual({ login: 'octo-teste' })
    expect(String(registro.mock.lastCall)).toContain(motivo)
    registro.mockRestore()
  })

  it('registra o que o dono do site precisa consertar', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { endereco, cookie } = comecarEntrada(app, VOLTA)
    const tentar = () => concluirEntrada(app, VOLTA, autorizar(endereco), cookie.value)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'incorrect_client_credentials' }))))
    expect(await tentar()).toEqual({ erro: 'falhou' })
    expect(String(registro.mock.lastCall)).toContain('incorrect_client_credentials')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed') }))
    expect(await tentar()).toEqual({ erro: 'falhou' })
    expect(registro).toHaveBeenCalledTimes(2)
    registro.mockRestore()
  })
})

describe('credencial do app', () => {
  it('só existe com as quatro variáveis', async () => {
    const completo = {
      GITHUB_APP_CLIENT_ID: 'a', GITHUB_APP_CLIENT_SECRET: 'b', GITHUB_APP_PRIVATE_KEY_B64: 'c', GITHUB_APP_INSTALLATION_ID: '1',
    }
    expect(appConfigurado(completo)).toEqual({ id: 'a', segredo: 'b', chave: 'c', instalacao: '1' })
    expect(appConfigurado({ ...completo, GITHUB_APP_INSTALLATION_ID: '' })).toBeNull()
    await expect(credencialDoApp(null)).rejects.toMatchObject({ motivo: 'credencial' })
  })

  it('emite uma vez para vinte pedidos e renova antes de vencer', async () => {
    const todas = await Promise.all(Array.from({ length: 20 }, () => credencialDoApp(app)))
    expect(new Set(todas)).toEqual(new Set(['ghs_1']))
    expect(await credencialDoApp(app)).toBe('ghs_1')
    expect(await credencialDoApp(app, Date.now() + 56 * 60_000)).toBe('ghs_2')
  })

  it('assina um crachá que o GitHub consegue conferir', () => {
    const [cabeca, corpo, assinatura] = cracha(app, 1_000_000_000_000).split('.')
    const chave = createPublicKey(publicKey.export({ type: 'spki', format: 'pem' }))
    expect(verify('RSA-SHA256', Buffer.from(`${cabeca}.${corpo}`), chave, Buffer.from(assinatura, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(corpo, 'base64url').toString())).toEqual({ iat: 999_999_940, exp: 1_000_000_540, iss: 'Iv23teste' })
  })
})
