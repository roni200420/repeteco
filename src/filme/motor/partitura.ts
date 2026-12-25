import { dataDoIndice, indiceDaData, mesDaData, semanaDoIndice, semanasNoAno } from '@/dominio/calendario'
import type { AnoDeCodigo } from '@/dominio/tipos'

/** O calendário como partitura: uma coluna por semana, uma pista por dia da semana, a partir de domingo. */
export interface Partitura {
  semanas: number
  /** Altura de cada dia, de 0 a pouco mais de 1. O índice é semana × 7 + dia da semana. */
  niveis: Float32Array
  /** Força de cada semana, de 0 a 1. */
  forca: number[]
  /** Quanto da altura do ano já passou no fim de cada semana, de 0 a 1. */
  acumulado: number[]
  /** Semana em que cada mês começa. Mês que ainda não chegou fica com -1. */
  comecoDoMes: number[]
}

export function lerPartitura({ ano, dias }: AnoDeCodigo): Partitura {
  const deslocamento = new Date(Date.UTC(ano, 0, 1)).getUTCDay()
  const semanas = semanasNoAno(ano)
  const nivel = escala(dias)
  const niveis = new Float32Array(semanas * 7)
  dias.forEach((n, i) => { niveis[i + deslocamento] = nivel(n) })

  const somas = Array.from({ length: semanas }, (_, s) => niveis.subarray(s * 7, s * 7 + 7).reduce((a, b) => a + b, 0))
  const maior = Math.max(...somas) || 1, total = somas.reduce((a, b) => a + b, 0) || 1
  let ate = 0
  const ultimoMes = mesDaData(dataDoIndice(ano, dias.length - 1))
  return {
    semanas, niveis,
    forca: somas.map((s) => s / maior),
    acumulado: somas.map((s) => (ate += s) / total),
    comecoDoMes: Array.from({ length: 12 }, (_, m) =>
      m > ultimoMes ? -1 : semanaDoIndice(ano, indiceDaData(ano, `${ano}-${String(m + 1).padStart(2, '0')}-01`))),
  }
}

/** Um dia fora da curva não pode achatar os outros 300: a escala dobra logo acima dos 3% maiores. */
function escala(dias: number[]): (n: number) => number {
  const ativos = dias.filter((n) => n > 0).sort((a, b) => a - b)
  const maximo = ativos[ativos.length - 1] ?? 1
  const alto = ativos[Math.min(ativos.length - 1, Math.floor(ativos.length * 0.97))] ?? 1
  const teto = Math.max(alto * 1.12, maximo * 0.42)
  return (n) => {
    if (n <= 0) return 0
    if (n < teto) return (n / teto) ** 0.7
    return maximo > teto ? 1 + (0.12 * (n - teto)) / (maximo - teto) : 1
  }
}
