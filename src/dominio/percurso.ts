import { semanaDoIndice, semanasNoAno } from './calendario'
import type { AnoDeCodigo } from './tipos'

/** O caminho da cena "ano", em semicolcheias: uma semana do calendário por semicolcheia. A música segue o mesmo caminho. */
export interface Percurso {
  /** Primeira semana mostrada. Conta que nasceu em abril não atravessa três meses de estrada vazia. */
  inicio: number
  /** Última semana com dia contado. */
  fim: number
  /** Semicolcheia da cena em que a semana `inicio` chega à linha. Antes dela o ano passa de trás para a frente. */
  partida: number
}

export function percursoDoAno({ ano, dias }: AnoDeCodigo): Percurso {
  const primeiro = dias.findIndex((n) => n > 0)
  const inicio = Math.max(0, semanaDoIndice(ano, Math.max(0, primeiro)) - 2)
  const fim = semanaDoIndice(ano, dias.length - 1)
  // O tempo que sobra é dividido entre a chegada e o acorde final, sempre em batidas inteiras.
  const sobra = semanasNoAno(ano) - (fim - inicio + 1)
  return { inicio, fim, partida: 8 + 4 * Math.floor(sobra / 12) }
}

/** Semicolcheia da cena em que a semana toca. */
export const passoDaSemana = ({ inicio, partida }: Percurso, semana: number) => partida + semana - inicio
