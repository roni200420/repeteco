import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataDoIndice } from './calendario'
import { converter, type UsuarioDoGitHub } from './conversao'

const linguagens = (tamanhos: Record<string, number>) => ({
  totalSize: Object.values(tamanhos).reduce((a, b) => a + b, 0),
  edges: Object.entries(tamanhos).map(([name, size]) => ({ size, node: { name, color: name === 'Obscura' ? null : '#123456' } })),
})

const repo = (nome: string, commits: number, tamanhos: Record<string, number>) => ({
  contributions: { totalCount: commits },
  repository: { nameWithOwner: nome, languages: linguagens(tamanhos) },
})

function usuario(
  contagens: number[],
  extra: { name?: string | null; commits?: ReturnType<typeof repo>[]; repos?: UsuarioDoGitHub['repositories']['nodes'] } = {},
): UsuarioDoGitHub {
  const dias = contagens.map((contributionCount, i) => ({ date: dataDoIndice(2026, i), contributionCount }))
  return {
    login: 'capivara',
    name: 'name' in extra ? extra.name! : 'Capivara Dev',
    avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
    createdAt: '2020-05-06T12:00:00Z',
    contributionsCollection: {
      totalCommitContributions: 1,
      totalIssueContributions: 2,
      totalPullRequestContributions: 3,
      totalPullRequestReviewContributions: 4,
      totalRepositoriesWithContributedCommits: 5,
      restrictedContributionsCount: 6,
      contributionCalendar: { weeks: [{ contributionDays: dias.slice(0, 3) }, { contributionDays: dias.slice(3) }] },
      commitContributionsByRepository: extra.commits ?? [],
    },
    repositories: { nodes: extra.repos ?? [] },
  }
}

describe('conversão da resposta do GitHub', () => {
  beforeEach(() => { vi.setSystemTime('2026-12-24T12:00:00Z') })
  afterEach(() => { vi.useRealTimers() })

  it('põe cada dia no lugar e guarda as contagens', () => {
    const ano = converter(usuario([1, 0, 2, 0, 5]), 2026)
    expect(ano.dias).toEqual([1, 0, 2, 0, 5])
    expect(ano.ate).toBe('2026-01-05')
    expect(ano.contaCriadaEm).toBe('2020-05-06')
    expect(ano.privadas).toBe(6)
    expect(ano.publico).toEqual({ commits: 1, prs: 3, revisoes: 4, issues: 2, repositorios: 5 })
  })

  it.each([
    ['de tarde, hoje ainda está em zero', '2026-01-03T18:00:00Z', [1, 1, 0], '2026-01-02'],
    ['às 22h de Brasília, o GitHub já traz amanhã', '2026-01-04T01:00:00Z', [1, 1, 0, 0], '2026-01-02'],
    ['no outro dia, ontem em zero já é falta', '2026-01-04T12:00:00Z', [1, 1, 0, 0], '2026-01-03'],
    ['31 de dezembro ainda está acontecendo', '2026-12-31T13:00:00Z', [...Array(364).fill(1), 0], '2026-12-30'],
    ['31 de dezembro acabou', '2027-01-01T13:00:00Z', [...Array(364).fill(1), 0], '2026-12-31'],
  ])('só conta como falta o dia que já acabou: %s', (_, agora, contagens, ate) => {
    vi.setSystemTime(agora)
    expect(converter(usuario(contagens), 2026).ate).toBe(ate)
  })

  it('ignora dias de outro ano que venham na mesma semana', () => {
    const u = usuario([3])
    u.contributionsCollection.contributionCalendar.weeks[0].contributionDays.unshift({ date: '2025-12-31', contributionCount: 99 })
    expect(converter(u, 2026).dias).toEqual([3])
  })

  it('usa o login quando a pessoa não preencheu o nome', () => {
    expect(converter(usuario([1], { name: null }), 2026).nome).toBe('capivara')
    expect(converter(usuario([1], { name: '  ' }), 2026).nome).toBe('capivara')
  })

  it('pesa as linguagens pelos commits do ano, não pelo tamanho do repositório', () => {
    const ano = converter(
      usuario([1], { commits: [repo('eu/site', 2, { HTML: 900_000 }), repo('eu/app', 98, { TypeScript: 800, CSS: 200 })] }),
      2026,
    )
    expect(ano.linguagens.map((l) => l.nome)).toEqual(['TypeScript', 'CSS', 'HTML'])
    expect(ano.linguagens[0].fatia).toBeCloseTo(0.784)
  })

  it('com poucos commits públicos, usa o código dos repositórios mexidos no ano', () => {
    const ano = converter(
      usuario([1], {
        commits: [repo('eu/a', 1, { Python: 300 })],
        repos: [
          { nameWithOwner: 'eu/a', pushedAt: '2026-05-01T00:00:00Z', languages: linguagens({ Python: 300 }) },
          { nameWithOwner: 'eu/b', pushedAt: '2026-06-01T00:00:00Z', languages: linguagens({ TypeScript: 700 }) },
          { nameWithOwner: 'eu/velho', pushedAt: '2021-06-01T00:00:00Z', languages: linguagens({ PHP: 99_999 }) },
        ],
      }),
      2026,
    )
    expect(ano.linguagens.map((l) => [l.nome, l.fatia])).toEqual([['TypeScript', 0.7], ['Python', 0.3]])
  })

  it('aceita quem não tem linguagem nenhuma e linguagem sem cor', () => {
    expect(converter(usuario([1]), 2026).linguagens).toEqual([])
    const ano = converter(usuario([1], { commits: [repo('eu/x', 50, { Obscura: 10 })] }), 2026)
    expect(ano.linguagens[0].cor).toBe('#8b949e')
  })
})
