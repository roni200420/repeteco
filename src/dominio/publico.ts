import { dataDoIndice, emUtc, indiceDaData } from './calendario'
import { completarDias } from './conversao'
import { CORES, COR_PADRAO, emFatias } from './linguagens'
import { limparNome } from './nome'
import type { AnoDeCodigo } from './tipos'

/** O que dá para saber de alguém sem credencial nenhuma, do jeito que o GitHub entrega ao navegador. */
export interface DadosPublicos {
  usuario: { login: string; name: string | null; avatar_url: string; created_at: string }
  /** `size` vem em kilobytes. */
  repositorios: { language: string | null; pushed_at: string | null; fork: boolean; size: number }[]
  calendario: CalendarioPublico
}

export interface CalendarioPublico {
  schema: string
  private_contributions_included: boolean
  weeks: { first_day: string; contribution_days: { weekday: number; count: number }[] }[]
}

const DIA = /^\d{4}-\d{2}-\d{2}$/

/** O formato não é documentado. Qualquer surpresa vira erro, e não um ano com números errados. */
export function calendarioValido(c: unknown): c is CalendarioPublico {
  const { schema, weeks, private_contributions_included: privadas } = (c ?? {}) as Partial<CalendarioPublico>
  return schema === 'v2' && typeof privadas === 'boolean' && Array.isArray(weeks) && weeks.length >= 52 && weeks.every(
    (s) => DIA.test(s?.first_day) && Array.isArray(s.contribution_days) && s.contribution_days.every(
      (d) => Number.isInteger(d?.weekday) && d.weekday >= 0 && d.weekday < 7 && Number.isInteger(d.count) && d.count >= 0,
    ),
  )
}

export function converterPublico({ usuario, repositorios, calendario }: DadosPublicos, ano: number): AnoDeCodigo {
  const contagens: number[] = []
  for (const { first_day, contribution_days } of calendario.weeks) {
    for (const { weekday, count } of contribution_days) {
      const data = new Date(emUtc(first_day) + weekday * 86_400_000).toISOString().slice(0, 10)
      if (data.startsWith(`${ano}-`)) contagens[indiceDaData(ano, data)] = count
    }
  }
  const dias = completarDias(contagens, ano)
  return {
    versao: 1,
    ano,
    login: usuario.login,
    nome: limparNome(usuario.name, usuario.login),
    foto: usuario.avatar_url,
    contaCriadaEm: usuario.created_at.slice(0, 10),
    ate: dataDoIndice(ano, Math.max(0, dias.length - 1)),
    dias,
    privadas: 0,
    incluiPrivadas: calendario.private_contributions_included,
    linguagens: linguagensDosRepositorios(repositorios, ano),
    publico: { commits: 0, prs: 0, revisoes: 0, issues: 0, repositorios: 0 },
  }
}

/**
 * Sem saber de cada commit, cada repositório mexido no ano vota na linguagem principal dele. O maior pesa mais, mas
 * pela raiz do tamanho: um projeto cheio de imagens não pode apagar todos os outros.
 */
function linguagensDosRepositorios(repositorios: DadosPublicos['repositorios'], ano: number) {
  const votos = new Map<string, { cor: string; valor: number }>()
  for (const { language, pushed_at, fork, size } of repositorios) {
    if (!language || fork || !pushed_at || Number(pushed_at.slice(0, 4)) < ano) continue
    const atual = votos.get(language) ?? { cor: CORES[language] ?? COR_PADRAO, valor: 0 }
    atual.valor += Math.sqrt(Math.max(size, 1))
    votos.set(language, atual)
  }
  return emFatias(votos)
}
