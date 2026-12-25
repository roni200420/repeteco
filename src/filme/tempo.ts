import { BPM, SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'

/** Tudo na tela é função do instante: o mesmo segundo sai sempre igual, ao vivo, no vídeo e na imagem. */
export const BATIDA = 60 / BPM
export const COMPASSO = SEGUNDOS_POR_COMPASSO
export const SEMICOLCHEIA = BATIDA / 4

export const limitar = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const misturar = (a: number, b: number, k: number) => a + (b - a) * k

/** Quanto do intervalo já passou em t, de 0 a 1. */
export const trecho = (t: number, de: number, ate: number) => limitar((t - de) / (ate - de))

export const saida = (x: number) => 1 - (1 - x) ** 3
export const saidaForte = (x: number) => 1 - (1 - x) ** 5
export const saidaExpressa = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x))
export const idaEVolta = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
/** O smoothstep da GLSL. */
export const degrau = (de: number, ate: number, x: number) => {
  const k = trecho(x, de, ate)
  return k * k * (3 - 2 * k)
}

/** Chega, passa um pouco do ponto e assenta. */
export function mola(t: number, frequencia = 7, amortecimento = 0.62): number {
  if (t <= 0) return 0
  const w = frequencia * Math.sqrt(1 - amortecimento * amortecimento)
  const onda = Math.cos(w * t) + ((amortecimento * frequencia) / w) * Math.sin(w * t)
  return 1 - Math.exp(-amortecimento * frequencia * t) * onda
}

/** Pancada que nasce em 1 no instante zero e cai. */
export const pancada = (t: number, queda = 6) => (t < 0 ? 0 : Math.exp(-t * queda))
