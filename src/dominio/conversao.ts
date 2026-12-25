import { dataDoIndice, indiceDaData } from './calendario'
import { COR_PADRAO, emFatias } from './linguagens'
import { limparNome } from './nome'
import type { AnoDeCodigo, Linguagem } from './tipos'

interface LinguagensDoRepositorio {
  totalSize: number
  edges: { size: number; node: { name: string; color: string | null } }[]
}

/** O pedaço da resposta GraphQL do GitHub que o Repeteco usa. */
export interface UsuarioDoGitHub {
  login: string
  name: string | null
  avatarUrl: string
  createdAt: string
  contributionsCollection: {
    totalCommitContributions: number
    totalIssueContributions: number
    totalPullRequestContributions: number
    totalPullRequestReviewContributions: number
    totalRepositoriesWithContributedCommits: number
    restrictedContributionsCount: number
    contributionCalendar: {
      weeks: { contributionDays: { date: string; contributionCount: number }[] }[]
    }
    commitContributionsByRepository: {
      contributions: { totalCount: number }
      repository: { nameWithOwner: string; languages: LinguagensDoRepositorio | null }
    }[]
  }
  repositories: {
    nodes: { nameWithOwner: string; pushedAt: string | null; languages: LinguagensDoRepositorio | null }[]
  }
}

/** Abaixo disso, contar commit por linguagem é ruído: um commit a mais troca o primeiro lugar. */
const COMMITS_PARA_CONFIAR = 30

export function converter(usuario: UsuarioDoGitHub, ano: number): AnoDeCodigo {
  const c = usuario.contributionsCollection
  const dias = contagemPorDia(c.contributionCalendar.weeks, ano)
  return {
    versao: 1,
    ano,
    login: usuario.login,
    nome: limparNome(usuario.name, usuario.login),
    foto: usuario.avatarUrl,
    contaCriadaEm: usuario.createdAt.slice(0, 10),
    ate: dataDoIndice(ano, Math.max(0, dias.length - 1)),
    dias,
    privadas: c.restrictedContributionsCount,
    incluiPrivadas: c.restrictedContributionsCount > 0,
    linguagens: linguagensDoAno(usuario, ano),
    publico: {
      commits: c.totalCommitContributions,
      prs: c.totalPullRequestContributions,
      revisoes: c.totalPullRequestReviewContributions,
      issues: c.totalIssueContributions,
      repositorios: c.totalRepositoriesWithContributedCommits,
    },
  }
}

function contagemPorDia(
  semanas: UsuarioDoGitHub['contributionsCollection']['contributionCalendar']['weeks'],
  ano: number,
): number[] {
  const dias: number[] = []
  for (const { contributionDays } of semanas) {
    for (const { date, contributionCount } of contributionDays) {
      if (date.startsWith(`${ano}-`)) dias[indiceDaData(ano, date)] = contributionCount
    }
  }
  return completarDias(dias, ano)
}

/** Preenche as falhas com zero e tira do fim os dias vazios que ainda não acabaram: eles não contam como falta. */
export function completarDias(dias: number[], ano: number): number[] {
  const completos = Array.from(dias, (n) => n ?? 0)
  // O calendário anda em UTC, e às 21h de Brasília ele já traz o dia seguinte. Um dia só fecha às 8h UTC do próximo,
  // quando acabou também na Califórnia.
  const aberto = (dia: number) => Date.now() < Date.UTC(ano, 0, dia + 2, 8)
  while (completos.length > 1 && completos[completos.length - 1] === 0 && aberto(completos.length - 1)) completos.pop()
  return completos
}

/**
 * Linguagens de onde a pessoa commitou neste ano, e não do que está parado no perfil.
 * Cada commit público vale pela mistura de linguagens do repositório. Com poucos commits públicos
 * (caso de quem trabalha em código fechado), vale o tamanho do código dos repositórios mexidos no ano.
 */
function linguagensDoAno(usuario: UsuarioDoGitHub, ano: number): Linguagem[] {
  const commitados = usuario.contributionsCollection.commitContributionsByRepository
    .filter(({ repository }) => (repository.languages?.totalSize ?? 0) > 0)
  const commits = commitados.reduce((n, r) => n + r.contributions.totalCount, 0)

  const peso = new Map<string, { cor: string; valor: number }>()
  const somar = ({ edges }: LinguagensDoRepositorio, fator: number) => {
    for (const { size, node } of edges) {
      const atual = peso.get(node.name) ?? { cor: node.color ?? COR_PADRAO, valor: 0 }
      atual.valor += size * fator
      peso.set(node.name, atual)
    }
  }

  if (commits >= COMMITS_PARA_CONFIAR) {
    for (const { repository, contributions } of commitados) {
      somar(repository.languages!, contributions.totalCount / repository.languages!.totalSize)
    }
  } else {
    const doAno = new Map<string, LinguagensDoRepositorio>()
    for (const { nameWithOwner, pushedAt, languages } of usuario.repositories.nodes) {
      if (languages && pushedAt && Number(pushedAt.slice(0, 4)) >= ano) doAno.set(nameWithOwner, languages)
    }
    for (const { repository } of commitados) doAno.set(repository.nameWithOwner, repository.languages!)
    for (const linguagens of doAno.values()) somar(linguagens, 1)
  }

  return emFatias(peso)
}
