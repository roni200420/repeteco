import { afterEach, describe, expect, it, vi } from 'vitest'
import { buscarAno } from './github'

const usuario = {
  login: 'maria', name: 'Maria', avatarUrl: 'https://avatars.githubusercontent.com/u/1', createdAt: '2020-02-03T00:00:00Z',
  contributionsCollection: {
    totalCommitContributions: 3, totalIssueContributions: 0, totalPullRequestContributions: 0,
    totalPullRequestReviewContributions: 0, totalRepositoriesWithContributedCommits: 1, restrictedContributionsCount: 2,
    contributionCalendar: { weeks: [{ contributionDays: [{ date: '2026-01-01', contributionCount: 5 }] }] },
    commitContributionsByRepository: [],
  },
  repositories: { nodes: [] },
}

const responder = (corpo: unknown, init: ResponseInit = {}) => {
  const falso = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(corpo), init))
  vi.stubGlobal('fetch', falso)
  return falso
}
const buscar = (agora = new Date('2026-12-24T12:00:00Z')) => buscarAno({ login: 'maria', ano: 2026, credencial: 'x', agora })

afterEach(() => vi.unstubAllGlobals())

describe('buscarAno', () => {
  it('devolve o ano convertido', async () => {
    responder({ data: { dono: { __typename: 'User' }, user: usuario } })
    expect(await buscar()).toMatchObject({ login: 'maria', dias: [5], privadas: 2 })
  })

  it('nunca pede contribuições do futuro nem de depois do ano', async () => {
    const falso = responder({ data: { dono: null, user: usuario } })
    const janela = () => JSON.parse(String(falso.mock.lastCall![1]!.body)).variables
    await buscar(new Date('2026-06-10T12:00:00Z'))
    expect(janela()).toMatchObject({ de: '2026-01-01T00:00:00Z', ate: '2026-06-10T12:00:00.000Z' })
    await buscar(new Date('2027-02-01T00:00:00Z'))
    expect(janela().ate).toBe('2026-12-31T23:59:59.000Z')
  })

  it.each([
    ['inexistente', { data: { dono: null, user: null }, errors: [{ type: 'NOT_FOUND', message: '' }] }, {}],
    ['organizacao', { data: { dono: { __typename: 'Organization' }, user: null }, errors: [{ type: 'NOT_FOUND', message: '' }] }, {}],
    ['limite', { errors: [{ type: 'RATE_LIMITED', message: '' }] }, {}],
    ['limite', { data: null, errors: [{ message: 'You have exceeded a secondary rate limit.' }] }, {}],
    ['limite', {}, { status: 403 }],
    ['limite', {}, { status: 429 }],
    ['credencial', { message: 'Bad credentials' }, { status: 401 }],
    ['indisponivel', {}, { status: 502 }],
    ['indisponivel', { data: null, errors: [{ message: 'Something went wrong' }] }, {}],
  ])('explica a falha: %s', async (motivo, corpo, init) => {
    responder(corpo, init)
    await expect(buscar()).rejects.toMatchObject({ motivo })
  })

  it('trata conta sem contribuição como vazia, e não como erro', async () => {
    const parado = structuredClone(usuario)
    parado.contributionsCollection.contributionCalendar.weeks[0].contributionDays[0].contributionCount = 0
    responder({ data: { dono: { __typename: 'User' }, user: parado } })
    await expect(buscar()).rejects.toMatchObject({ motivo: 'vazio' })
  })

  it('vira indisponível quando a rede cai', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed') }))
    await expect(buscar()).rejects.toMatchObject({ motivo: 'indisponivel' })
  })
})
