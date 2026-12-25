import type { Estilo } from './estilo'
import { SEGUNDOS_POR_PASSO, instante, type Partitura } from './partitura'
import { amostras, silencio, type Estereo, type Onda } from './som'

/** Uma nota abafada leva 12 ms para sumir: cortada de uma vez, ela estalaria. */
const ABAFAMENTO = amostras(0.012)

export interface Toque {
  volume: number
  /** De -1, à esquerda, a 1, à direita. */
  lado?: number
  /** Quanto do som também vai para a sala. */
  sala?: number
  /** Segundos de atraso. Negativo, adianta. */
  desvio?: number
  /** Passo em que a nota é abafada, se ainda estiver soando. */
  ate?: number
}

/** A música gravada em trilhas, antes da mesa de som. */
export class Fita {
  /** Bateria e piano, que passam pelos filtros de DJ. */
  readonly ritmo: Estereo
  /** Melodia, eco e efeitos, sempre nítidos. */
  readonly frente: Estereo
  readonly baixo: Onda
  /** O que cada som manda para a sala. */
  readonly sala: Estereo
  #estilo: Estilo

  constructor({ estilo, passos }: Partitura) {
    this.#estilo = estilo
    const trilha = () => silencio(passos * SEGUNDOS_POR_PASSO)
    this.ritmo = [trilha(), trilha()]
    this.frente = [trilha(), trilha()]
    this.baixo = trilha()
    this.sala = [trilha(), trilha()]
  }

  gravar(trilha: Estereo, som: Onda | Estereo, passo: number, toque: Toque) {
    const { volume, lado = 0, sala = 0, desvio = 0, ate } = toque, inicio = this.#amostra(passo, desvio)
    // Potência constante: no meio, cada lado toca no volume pedido.
    const angulo = ((lado + 1) * Math.PI) / 4
    trilha.forEach((canal, c) => {
      const onda = som instanceof Float32Array ? som : som[c]
      const ganho = volume * Math.SQRT2 * (c ? Math.sin(angulo) : Math.cos(angulo))
      // O som pode começar um pouco antes da música ou passar do fim dela.
      const de = Math.max(0, -inicio), fim = Math.min(onda.length, canal.length - inicio)
      const solta = ate === undefined ? fim : Math.min(fim, this.#amostra(ate) - inicio)
      somar(canal, onda, inicio, de, solta, ganho)
      if (sala) somar(this.sala[c], onda, inicio, de, solta, ganho * sala)
      for (let i = solta; i < Math.min(fim, solta + ABAFAMENTO); i++) {
        canal[inicio + i] += onda[i] * ganho * (1 - (i - solta) / ABAFAMENTO) ** 2
      }
    })
  }

  /** O baixo fica sempre no meio e nunca vai para a sala: grave com eco vira lama. */
  gravarBaixo(som: Onda, passo: number, volume: number) {
    const inicio = this.#amostra(passo)
    somar(this.baixo, som, inicio, 0, Math.min(som.length, this.baixo.length - inicio), volume)
  }

  /** Amostra em que o passo soa. */
  #amostra(passo: number, desvio = 0) {
    return amostras(instante(this.#estilo, passo) + desvio)
  }
}

function somar(canal: Onda, som: Onda, inicio: number, de: number, ate: number, ganho: number) {
  for (let i = de; i < ate; i++) canal[inicio + i] += som[i] * ganho
}
