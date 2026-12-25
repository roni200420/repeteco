import { dataDoIndice, emUtc, fimDoDia, indiceDaData } from './calendario'
import { completarDias } from './conversao'
import { CORES, COR_PADRAO, emFatias } from './linguagens'
import { limparNome } from './nome'
import { soma } from './resumo'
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
  /** Quando o GitHub fez estas contas. Ele as repete por horas, mesmo que a pessoa contribua de novo. */
  generated_at: string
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
  const dias = completarDias(contagens(calendario, ano), ano)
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

/** Um dia que o calendário não alcança fica sem valor nenhum, e não com zero. */
function contagens({ weeks }: CalendarioPublico, ano: number): number[] {
  const dias: number[] = []
  for (const { first_day, contribution_days } of weeks) {
    for (const { weekday, count } of contribution_days) {
      const data = new Date(emUtc(first_day) + weekday * 86_400_000).toISOString().slice(0, 10)
      if (data.startsWith(`${ano}-`)) dias[indiceDaData(ano, data)] = count
    }
  }
  return dias
}

/**
 * O ano que veio da API, com as contas do perfil. É no perfil que a pessoa confere o filme, e a API deixa de fora algumas
 * contribuições: até 5% do ano, nos perfis testados. Um commit entra no dia em que foi feito, mesmo enviado depois. Por
 * isso, na última semana antes de o perfil ser contado, vale o maior dos dois.
 */
export function comOPerfil(ano: AnoDeCodigo, calendario: CalendarioPublico): AnoDeCodigo {
  const noPerfil = contagens(calendario, ano.ano), contado = Date.parse(calendario.generated_at)
  // Quando a API traz o dia de hoje zerado, ele só existe no perfil.
  const quantos = Math.max(ano.dias.length, noPerfil.length)
  const juntar = (soPerfil: (dia: number) => boolean) => completarDias(Array.from({ length: quantos }, (_, i) => {
    const n = ano.dias[i] ?? 0, visto = noPerfil[i] ?? n
    return soPerfil(i) ? visto : Math.max(visto, n)
  }), ano.ano)
  const juntos = juntar((i) => fimDoDia(ano.ano, i + 7) <= contado)
  // Quem junta um ramo antigo muda dias de meses atrás. Se a API soma mais, o perfil foi contado antes disso.
  const dias = soma(juntos) >= soma(ano.dias) ? juntos : juntar(() => false)
  return {
    ...ano,
    dias,
    ate: dataDoIndice(ano.ano, dias.length - 1),
    // Não dá para saber se o que faltava era público ou privado: fica a proporção que a API deu.
    privadas: Math.round((ano.privadas * soma(dias)) / soma(ano.dias)),
    incluiPrivadas: ano.incluiPrivadas || calendario.private_contributions_included,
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
