import { dataDoIndice, diaDaSemana, indiceDaData, mesDaData } from './calendario'
import type { AnoDeCodigo, DiaDestaque, Pausa, Resumo, Sequencia } from './tipos'

export const soma = (valores: number[]) => valores.reduce((a, b) => a + b, 0)

/** Toda estatística do ano sai daqui, só a partir das contagens por dia. */
export function resumir(ano: AnoDeCodigo): Resumo {
  const { dias } = ano
  const total = soma(dias)
  const ativos = dias.filter((n) => n > 0).length
  const possiveis = diasPossiveis(ano)

  const meses = Array<number>(12).fill(0)
  const semana = Array<number>(7).fill(0)
  dias.forEach((n, i) => {
    if (n === 0) return
    const data = dataDoIndice(ano.ano, i)
    meses[mesDaData(data)] += n
    semana[diaDaSemana(data)] += n
  })

  const maisTocados = meses
    .map((n, mes) => ({ mes, total: n }))
    .filter((m) => m.total > 0)
    .sort((a, b) => b.total - a.total || b.mes - a.mes)

  const dezMaiores = [...dias].sort((a, b) => b - a).slice(0, 10)

  return {
    total,
    diasAtivos: ativos,
    diasPossiveis: possiveis,
    constancia: possiveis > 0 ? ativos / possiveis : 0,
    sequencia: maiorSequencia(ano),
    melhorDia: melhorDia(ano),
    meses,
    maisTocados,
    semana,
    diaFavorito: total > 0 ? semana.indexOf(Math.max(...semana)) : null,
    fatiaPrivada: total > 0 ? Math.min(1, ano.privadas / total) : 0,
    fatiaFimDeSemana: total > 0 ? (semana[0] + semana[6]) / total : 0,
    fatiaDosDezMaiores: total > 0 ? soma(dezMaiores) / total : 0,
    fatiaDoFim: total > 0 ? soma(meses.slice(9)) / total : 0,
    maiorPausa: maiorPausa(dias, total),
  }
}

/**
 * Dias desde 1º de janeiro, ou desde a criação da conta se ela nasceu durante o ano. Quem subiu commits mais antigos do
 * que a conta começa a contar no primeiro deles.
 */
function diasPossiveis({ ano, contaCriadaEm, dias }: AnoDeCodigo): number {
  const nasceu = Math.max(0, indiceDaData(ano, contaCriadaEm)), primeiro = dias.findIndex((n) => n > 0)
  return dias.length - Math.min(nasceu, primeiro < 0 ? dias.length : primeiro)
}

function maiorSequencia({ ano, dias }: AnoDeCodigo): Sequencia | null {
  let melhor = { dias: 0, fim: -1 }
  let corrente = 0
  dias.forEach((n, i) => {
    corrente = n > 0 ? corrente + 1 : 0
    // Em caso de empate fica a mais recente.
    if (corrente > 0 && corrente >= melhor.dias) melhor = { dias: corrente, fim: i }
  })
  if (melhor.dias === 0) return null
  return {
    dias: melhor.dias,
    inicio: dataDoIndice(ano, melhor.fim - melhor.dias + 1),
    fim: dataDoIndice(ano, melhor.fim),
    // O dia de hoje, enquanto está em zero, nem chega aqui. E a que alcança 31 de dezembro termina com o ano.
    emAndamento: melhor.fim === dias.length - 1 && melhor.fim < indiceDaData(ano, `${ano}-12-31`),
  }
}

function melhorDia({ ano, dias }: AnoDeCodigo): DiaDestaque | null {
  const total = Math.max(0, ...dias)
  if (total === 0) return null
  const data = dataDoIndice(ano, dias.lastIndexOf(total))
  return { data, total, diaDaSemana: diaDaSemana(data) }
}

/** Maior silêncio entre dois dias ativos. O começo e o fim do ano não contam como pausa. */
function maiorPausa(dias: number[], total: number): Pausa | null {
  let anterior = -1
  let melhor = { dias: 0, retorno: -1 }
  dias.forEach((n, i) => {
    if (n === 0) return
    const silencio = i - anterior - 1
    if (anterior >= 0 && silencio > melhor.dias) melhor = { dias: silencio, retorno: i }
    anterior = i
  })
  if (melhor.dias === 0) return null
  return { dias: melhor.dias, fatiaDepois: soma(dias.slice(melhor.retorno)) / total }
}
