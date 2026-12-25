import { SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'
import type { Timbre } from './estilo'
import { respirar } from './respirar'
import {
  FiltroMovel, TAXA, VOLTA, amostras, filtrar, hertz, normalizar, queda, ressoar, saturar, silencio, suavizarPontas,
  type Estereo, type Onda, type Parcial,
} from './som'
import type { Sorteio } from './sorteio'

const PIANO: Parcial[] = [
  [1, 1, 0.75], [2, 0.42, 0.4], [3, 0.2, 0.24], [4, 0.17, 0.17], [5.02, 0.13, 0.12], [6.98, 0.17, 0.07], [9.05, 0.07, 0.04],
]
/** Força de cada dedo no acorde. */
const DEDOS = [1, 0.8, 0.8, 0.9, 0.5]

/** Piano elétrico, dedilhado de leve e um pouco desafinado entre os dois lados. */
export async function tocarPiano(notas: number[], segundos = 0.95, sustentacao = 0.8): Promise<Estereo> {
  const parciais = PIANO.map(([p, forca, duracao]): Parcial => [p, forca, duracao * sustentacao])
  const lados: Estereo = [silencio(segundos), silencio(segundos)], nota = silencio(segundos)
  for (const [i, midi] of notas.entries()) {
    const inicio = amostras(i * 0.007)
    for (const [lado, x] of lados.entries()) {
      await respirar()
      nota.fill(0)
      ressoar(nota, hertz(midi) * (lado ? 1.0017 : 0.9983), parciais, inicio)
      // Cada nota satura sozinha: o acorde ganha mordida sem virar lama.
      for (let k = inicio; k < x.length; k++) {
        const v = nota[k] * 0.9 * Math.min(1, (k - inicio) / (0.0012 * TAXA))
        x[k] += DEDOS[i] * saturar(v + 0.22 * v * v)
      }
    }
  }
  return normalizar(lados, 0.12)
}

/** Os quatro instrumentos que podem dar voz ao calendário. Quanto mais cheio o dia, mais se ouvem os parciais brilhantes. */
const PARCIAIS: Record<Timbre, { macios: Parcial[]; brilhantes: Parcial[] }> = {
  marimba: {
    macios: [[1, 1, 0.42], [2, 0.1, 0.24], [3.99, 0.1, 0.1]],
    brilhantes: [[3.99, 0.5, 0.11], [9.6, 0.16, 0.03], [2, 0.14, 0.2]],
  },
  celesta: {
    macios: [[1, 1, 0.5], [2, 0.3, 0.32], [3, 0.08, 0.2]],
    brilhantes: [[4.07, 0.34, 0.13], [6.7, 0.12, 0.05], [3, 0.2, 0.2]],
  },
  kalimba: {
    macios: [[1, 1, 0.4], [2, 0.14, 0.25], [5.95, 0.06, 0.05]],
    brilhantes: [[5.95, 0.34, 0.06], [3, 0.16, 0.16], [11.4, 0.08, 0.018]],
  },
  corda: {
    macios: [[1, 1, 0.38], [2, 0.42, 0.24], [3, 0.2, 0.16], [4, 0.1, 0.11]],
    brilhantes: [[4, 0.22, 0.11], [5, 0.18, 0.09], [6, 0.14, 0.07], [7, 0.1, 0.055], [8, 0.07, 0.045]],
  },
}

/** Uma nota da melodia. Quanto mais vazio o ano, mais ela dura. */
export function tocarNota(timbre: Timbre, parte: 'macios' | 'brilhantes', midi: number, vazio: number): Estereo {
  const f = hertz(midi), alongar = (600 / f) ** 0.6 * (0.7 + 0.8 * vazio)
  // Acima de 10 kHz os parciais só soam como vidro.
  const parciais = PARCIAIS[timbre][parte].map(([p, forca, duracao]): Parcial =>
    [p, forca / (1 + ((f * p) / 9500) ** 6), duracao * alongar])
  const segundos = parte === 'macios' ? 0.9 + 0.6 * vazio : 0.6
  const lados: Estereo = [silencio(segundos), silencio(segundos)]
  ressoar(lados[0], f * 0.9988, parciais)
  ressoar(lados[1], f * 1.0012, parciais)
  for (const x of lados) suavizarPontas(x, 0.0015, 0.2)
  return lados
}

/** Pontos em um ciclo de onda. */
const PONTOS = 2048

/**
 * Um ciclo de onda com os harmônicos caindo como em um dente de serra.
 * Com as fases espalhadas ele não tem ponta, e os acordes ficam macios.
 */
function fazerCiclo(harmonicos: number, inclinacao: number, fase: () => number): Onda {
  const onda: Onda = new Float32Array(PONTOS + 1)
  for (let h = 1; h <= harmonicos; h++) {
    const nivel = h ** -inclinacao, w = (VOLTA * h) / PONTOS, inicio = fase() * VOLTA, k = 2 * Math.cos(w)
    let y1 = nivel * Math.sin(inicio), y2 = nivel * Math.sin(inicio - w)
    for (let i = 0; i <= PONTOS; i++) {
      onda[i] += y1
      const y = k * y1 - y2
      y2 = y1
      y1 = y
    }
  }
  let energia = 0
  for (let i = 0; i < PONTOS; i++) energia += onda[i] * onda[i]
  const ganho = 1 / Math.sqrt(energia / PONTOS)
  return onda.map((v) => v * ganho)
}

/** Altura da onda em qualquer ponto do ciclo, também entre duas amostras. */
function ler(ciclo: Onda, ponto: number) {
  // Math.floor daria o mesmo número, mas a cama de acordes levaria o dobro do tempo.
  const k = ponto | 0
  return ciclo[k] + (ciclo[k + 1] - ciclo[k]) * (ponto - k)
}

/** Da região grave para a aguda, cada vez com menos harmônicos: os que passam do limite da taxa voltam como chiado. */
export const ciclosDaCama = (sorteio: Sorteio) =>
  [fazerCiclo(56, 0.82, sorteio), fazerCiclo(32, 0.82, sorteio), fazerCiclo(16, 0.85, sorteio)]
export const cicloDoBaixo = () => fazerCiclo(40, 1, () => 0.25)

/** Força de cada voz da cama, da mais grave à mais aguda. */
const VOZES = [0.95, 0.9, 0.85, 0.95]

/** Acorde de sintetizador. Em cada lado, duas ondas por nota, separadas por poucos centésimos de semitom. */
export async function tocarCama(
  vozes: number[], segundos: number, desafinacao: number, ciclos: Onda[], sorteio: Sorteio,
): Promise<Estereo> {
  // O que passa do fim se mistura com o acorde seguinte.
  const lados: Estereo = [silencio(segundos + 0.03), silencio(segundos + 0.03)]
  for (const [i, midi] of vozes.entries()) {
    const f = hertz(midi), ciclo = ciclos[f < 260 ? 0 : f < 520 ? 1 : 2]
    for (const [lado, x] of lados.entries()) {
      await respirar()
      for (const desvio of [-1, 0.62]) {
        oscilar(x, ciclo, f * 2 ** ((desafinacao * desvio * (lado ? -1 : 1)) / 1200), VOZES[i], sorteio)
      }
    }
  }
  for (const [lado, x] of lados.entries()) {
    await respirar()
    filtrar(x, 'passa-alta', 150)
    girarFase(x, lado / 4)
    suavizarPontas(x, 0.018, 0.03)
  }
  return lados
}

/** Soma um oscilador que deriva alguns centésimos, como nos sintetizadores antigos. */
function oscilar(saida: Onda, ciclo: Onda, f: number, nivel: number, sorteio: Sorteio) {
  let ponto = sorteio() * PONTOS
  const ritmo = (0.2 + 0.5 * sorteio()) / TAXA, inicio = sorteio()
  for (let i = 0; i < saida.length;) {
    const avanco = ((f * PONTOS) / TAXA) * (1 + 0.0012 * Math.sin(VOLTA * (inicio + i * ritmo)))
    for (const fim = Math.min(saida.length, i + 256); i < fim; i++) {
      saida[i] += nivel * ler(ciclo, ponto)
      ponto += avanco
      if (ponto >= PONTOS) ponto -= PONTOS
    }
  }
}

/** Phaser lento: uma volta por compasso, com um quarto de volta entre os dois lados. */
function girarFase(x: Onda, defasagem: number) {
  const entradas = [0, 0, 0, 0], saidas = [0, 0, 0, 0]
  let a = 0, retorno = 0
  for (let i = 0; i < x.length; i++) {
    if (i % 64 === 0) {
      const giro = Math.sin(VOLTA * (i / (SEGUNDOS_POR_COMPASSO * TAXA) + defasagem))
      const g = Math.tan((Math.PI * 900 * 3.2 ** giro) / TAXA)
      a = (g - 1) / (g + 1)
    }
    let v = x[i] + retorno * 0.25
    for (let k = 0; k < 4; k++) {
      const y = a * v + entradas[k] - a * saidas[k]
      entradas[k] = v
      saidas[k] = y
      v = y
    }
    retorno = v
    x[i] = 0.62 * x[i] + 0.5 * v
  }
}

/** Amostras do baixo entre um respiro e outro: a última nota dura quatro segundos. */
const FATIA = 1 << 14

/** Uma onda por um filtro que se fecha de estalo e um seno por baixo. A saturação cria harmônicos que um celular toca. */
export async function tocarBaixo(
  ciclo: Onda, midi: number, segundos: number, abertura: number, segundosDeQueda = 1e9,
): Promise<Onda> {
  const som = silencio(segundos + 0.045), n = som.length, solta = segundos * TAXA
  const f = hertz(midi), avanco = (f * PONTOS) / TAXA, filtro = new FiltroMovel(1.15)
  let ponto = 0
  for (let i = 0; i < n;) {
    await respirar()
    for (const ate = Math.min(n, i + FATIA); i < ate; i++) {
      const t = i / TAXA
      if (i % 32 === 0) filtro.mover(380 + 420 * abertura + 2400 * abertura * queda(t, 0.06))
      const oitava = ciclo[Math.floor((2 * ponto) % PONTOS)]
      filtro.passar(ler(ciclo, ponto) + 0.45 * oitava)
      ponto += avanco
      if (ponto >= PONTOS) ponto -= PONTOS
      const fim = i < solta ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (i - solta)) / (n - solta))
      const volume = (1 - queda(t, 0.003)) * fim * (0.72 + 0.28 * queda(t, 0.12)) * queda(t, segundosDeQueda)
      som[i] = saturar((filtro.graves * 0.78 + Math.sin(VOLTA * f * t) * 0.54) * 1.5 * volume)
    }
  }
  return som
}
