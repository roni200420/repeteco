import { afterEach, describe, expect, it, vi } from 'vitest'
import { buscarAnoPublico } from '@/github/publico'
import { carregarAno } from './carregarAno'

const perfil = { login: 'maria', name: 'Maria', type: 'User', avatar_url: 'https://avatars.githubusercontent.com/u/1', created_at: '2020-01-01T00:00:00Z' }
const calendario = (count: number, inicio = Date.UTC(2025, 11, 28)) => ({
  schema: 'v2', private_contributions_included: false,
  weeks: Array.from({ length: 53 }, (_, s) => ({
    first_day: new Date(inicio + s * 7 * 86_400_000).toISOString().slice(0, 10),
    contribution_days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, count })),
  })),
})
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })

function responder(rotas: Record<string, () => Response>) {
  const pedidos: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (endereco: string) => {
    pedidos.push(endereco)
    const rota = Object.keys(rotas).find((r) => endereco.includes(r))
    if (!rota) throw new TypeError('Failed to fetch')
    return rotas[rota]()
  }))
  return pedidos
}
afterEach(() => vi.unstubAllGlobals())

const semCredencial = { '/api/ano/': () => json({ motivo: 'credencial' }, 503) }
const github = { '.contribs': () => json(calendario(2)), '/repos': () => json([]), 'api.github.com/users/maria': () => json(perfil) }

describe('carregarAno', () => {
  it('usa o servidor quando ele responde', async () => {
    const pedidos = responder({ '/api/ano/': () => json({ versao: 1, login: 'maria' }) })
    expect(await carregarAno('Maria', 2026)).toMatchObject({ login: 'maria' })
    expect(pedidos).toEqual(['/api/ano/maria'])
  })

  const adiantar = (login: string, status = 200) => {
    const resposta = json({ versao: 1, login, nome: 'Adiantada' }, status)
    globalThis.anoAdiantado = Promise.resolve(Object.defineProperty(resposta, 'url', { value: `https://site/api/ano/${login}` }))
  }

  it('aproveita, uma vez só, o pedido que a página já fez', async () => {
    const pedidos = responder({ '/api/ano/': () => json({ versao: 1, login: 'maria', nome: 'Da rede' }) })
    adiantar('maria')
    const [primeira, segunda] = await Promise.all([carregarAno('Maria', 2026), carregarAno('Maria', 2026)])
    expect([primeira.nome, segunda.nome]).toEqual(['Adiantada', 'Da rede'])
    expect(pedidos).toHaveLength(1)
  })

  it('pede de novo se o pedido da página era de outra pessoa ou caiu', async () => {
    const pedidos = responder({ '/api/ano/': () => json({ versao: 1, login: 'maria', nome: 'Da rede' }) })
    adiantar('ana-maria')
    expect((await carregarAno('maria', 2026)).nome).toBe('Da rede')
    globalThis.anoAdiantado = Promise.resolve()
    expect((await carregarAno('maria', 2026)).nome).toBe('Da rede')
    expect(pedidos).toHaveLength(2)
  })

  it.each(['credencial', 'limite', 'indisponivel'])('vai direto ao GitHub se o servidor disser "%s"', async (motivo) => {
    responder({ ...github, '/api/ano/': () => json({ motivo }, 503) })
    expect(await carregarAno('maria', 2026)).toMatchObject({ nome: 'Maria', incluiPrivadas: false })
  })

  it('vai direto ao GitHub se o servidor nem responder', async () => {
    responder(github)
    expect((await carregarAno('maria', 2026)).dias.length).toBeGreaterThan(300)
  })

  it('não insiste quando o problema é o usuário', async () => {
    const pedidos = responder({ ...github, '/api/ano/': () => json({ motivo: 'inexistente' }, 404) })
    await expect(carregarAno('maria', 2026)).rejects.toMatchObject({ motivo: 'inexistente' })
    expect(pedidos).toHaveLength(1)
  })

  it('nem pergunta por um usuário impossível', async () => {
    const pedidos = responder({})
    await expect(carregarAno('../segredo', 2026)).rejects.toMatchObject({ motivo: 'inexistente' })
    expect(pedidos).toHaveLength(0)
  })

  it('reconhece organização, ano vazio, cota estourada, formato novo e resposta cortada', async () => {
    const tentar = (rotas: Record<string, () => Response>) => {
      responder({ ...semCredencial, ...github, ...rotas })
      return expect(carregarAno('maria', 2026)).rejects
    }
    await tentar({ '.contribs': () => json({ error: 'Not Found' }, 404), 'api.github.com/users/maria': () => json({ ...perfil, type: 'Organization' }) })
      .toMatchObject({ motivo: 'organizacao' })
    await tentar({ '.contribs': () => json(calendario(0)) }).toMatchObject({ motivo: 'vazio' })
    await tentar({ 'api.github.com/users/maria': () => json({}, 403) }).toMatchObject({ motivo: 'limite' })
    await tentar({ '.contribs': () => json({ schema: 'v3' }) }).toMatchObject({ motivo: 'indisponivel' })
    await tentar({ '.contribs': () => new Response('{"schema":"v2","wee') }).toMatchObject({ motivo: 'indisponivel' })
  })

  it('prefere um erro a um ano sem os primeiros dias de janeiro', async () => {
    responder({ ...semCredencial, ...github, '.contribs': () => json(calendario(2, Date.UTC(2026, 0, 4))) })
    await expect(carregarAno('maria', 2026)).rejects.toMatchObject({ motivo: 'credencial' })
  })

  it('segue sem linguagens se só os repositórios falharem', async () => {
    responder({ ...semCredencial, ...github, '/repos': () => json({}, 403) })
    expect((await carregarAno('maria', 2026)).linguagens).toEqual([])
    // O servidor guardaria este ano incompleto para os próximos, e por isso prefere falhar.
    await expect(buscarAnoPublico('maria', 2026, undefined, { tudoOuNada: true })).rejects.toMatchObject({ motivo: 'limite' })
  })
})
