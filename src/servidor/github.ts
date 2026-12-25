import { converter, type UsuarioDoGitHub } from '@/dominio/conversao'
import { FalhaDoGitHub } from '@/dominio/falha'
import type { AnoDeCodigo } from '@/dominio/tipos'

const LINGUAGENS = `languages(first: 8, orderBy: {field: SIZE, direction: DESC}) {
  totalSize edges { size node { name color } }
}`

/**
 * Nenhum campo traz código, mensagem de commit ou nome de repositório privado. Os 25 repositórios com mais commits bastam
 * para as linguagens do ano: pedir 100 quase não mudava o resultado e demorava metade a mais.
 */
const CONSULTA = `query ($login: String!, $de: DateTime!, $ate: DateTime!) {
  dono: repositoryOwner(login: $login) { __typename }
  user(login: $login) {
    login name avatarUrl(size: 460) createdAt
    contributionsCollection(from: $de, to: $ate) {
      totalCommitContributions totalIssueContributions totalPullRequestContributions
      totalPullRequestReviewContributions totalRepositoriesWithContributedCommits restrictedContributionsCount
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
      commitContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount }
        repository { nameWithOwner ${LINGUAGENS} }
      }
    }
    repositories(first: 20, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
      nodes { nameWithOwner pushedAt ${LINGUAGENS} }
    }
  }
}`

interface Resposta {
  data?: { dono: { __typename: string } | null; user: UsuarioDoGitHub | null } | null
  errors?: { type?: string; message: string }[]
}

const TEMPO_MAXIMO = 12_000

export async function buscarAno(
  { login, ano, credencial, agora = new Date() }: { login: string; ano: number; credencial: string; agora?: Date },
): Promise<AnoDeCodigo> {
  const fim = new Date(Math.min(agora.getTime(), Date.UTC(ano, 11, 31, 23, 59, 59)))
  const { data, errors = [] } = await perguntar(credencial, {
    login,
    de: `${ano}-01-01T00:00:00Z`,
    ate: fim.toISOString(),
  })

  if (errors.some((e) => e.type === 'RATE_LIMITED' || /rate limit/i.test(e.message))) throw new FalhaDoGitHub('limite')
  if (!data?.user) {
    if (data?.dono?.__typename === 'Organization') throw new FalhaDoGitHub('organizacao')
    if (errors.length === 0 || errors.some((e) => e.type === 'NOT_FOUND')) throw new FalhaDoGitHub('inexistente')
    throw new FalhaDoGitHub('indisponivel', errors[0].message)
  }

  const convertido = converter(data.user, ano)
  if (convertido.dias.every((n) => n === 0)) throw new FalhaDoGitHub('vazio')
  return convertido
}

async function perguntar(credencial: string, variables: Record<string, string>): Promise<Resposta> {
  let resposta: Response
  try {
    resposta = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `bearer ${credencial}`, 'content-type': 'application/json', 'user-agent': 'repeteco' },
      body: JSON.stringify({ query: CONSULTA, variables }),
      signal: AbortSignal.timeout(TEMPO_MAXIMO),
      cache: 'no-store',
    })
  } catch (erro) {
    throw new FalhaDoGitHub('indisponivel', String(erro))
  }
  if (resposta.status === 401) throw new FalhaDoGitHub('credencial')
  if (resposta.status === 403 || resposta.status === 429) throw new FalhaDoGitHub('limite', `GitHub respondeu ${resposta.status}`)
  if (!resposta.ok) throw new FalhaDoGitHub('indisponivel', `GitHub respondeu ${resposta.status}`)
  return (await resposta.json()) as Resposta
}
