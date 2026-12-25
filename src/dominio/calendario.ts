const MS_POR_DIA = 86_400_000

export const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const

export const DIAS_DA_SEMANA = [
  'domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado',
] as const

/** Datas de calendário são sempre UTC aqui: o GitHub já entrega o dia no fuso da pessoa. */
export function emUtc(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number)
  return Date.UTC(ano, mes - 1, dia)
}

export function dataDoIndice(ano: number, indice: number): string {
  return new Date(Date.UTC(ano, 0, 1 + indice)).toISOString().slice(0, 10)
}

export function indiceDaData(ano: number, data: string): number {
  return Math.round((emUtc(data) - Date.UTC(ano, 0, 1)) / MS_POR_DIA)
}

/**
 * Quando um dia acabou para todo mundo: às 8h UTC do seguinte, meia-noite na Califórnia. O calendário do GitHub anda em
 * UTC, e às 21h de Brasília ele já traz o dia seguinte.
 */
export function fimDoDia(ano: number, indice: number): number {
  return Date.UTC(ano, 0, indice + 2, 8)
}

export function diaDaSemana(data: string): number {
  return new Date(emUtc(data)).getUTCDay()
}

export function mesDaData(data: string): number {
  return Number(data.slice(5, 7)) - 1
}

/** "31 de outubro", "1º de janeiro". */
export function porExtenso(data: string): string {
  const dia = Number(data.slice(8, 10))
  return `${dia === 1 ? '1º' : dia} de ${MESES[mesDaData(data)]}`
}

/**
 * Semana do calendário de contribuições (colunas que começam no domingo).
 * A primeira semana do ano é a 0 e pode ter menos de sete dias.
 */
export function semanaDoIndice(ano: number, indice: number): number {
  const deslocamento = new Date(Date.UTC(ano, 0, 1)).getUTCDay()
  return Math.floor((indice + deslocamento) / 7)
}

export function semanasNoAno(ano: number): number {
  const dias = (Date.UTC(ano + 1, 0, 1) - Date.UTC(ano, 0, 1)) / MS_POR_DIA
  return semanaDoIndice(ano, dias - 1) + 1
}
