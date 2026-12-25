/** Um canal de som: uma amostra depois da outra, de -1 a 1. */
export type Onda = Float32Array<ArrayBuffer>
export type Estereo = [esquerda: Onda, direita: Onda]

/** Amostras por segundo. */
export const TAXA = 48_000
/** Uma volta completa, em radianos. */
export const VOLTA = Math.PI * 2

export const limitar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const amostras = (segundos: number) => Math.round(segundos * TAXA)
export const silencio = (segundos: number): Onda => new Float32Array(amostras(segundos))

/** Quanto do ataque já subiu, de 0 a 1. */
export const ataque = (t: number, segundos: number) => Math.min(1, t / segundos)
/** Quanto sobra de um som que cai a um terço a cada tantos segundos. */
export const queda = (t: number, segundos: number) => Math.exp(-t / segundos)

/** O som no formato que o navegador toca. */
export function paraBuffer(canais: Onda[]): AudioBuffer {
  const buffer = new AudioBuffer({ numberOfChannels: canais.length, length: canais[0].length, sampleRate: TAXA })
  canais.forEach((canal, c) => buffer.copyToChannel(canal, c))
  return buffer
}

/** Cria um som a partir do valor de cada amostra. */
export function sintetizar(segundos: number, valor: (t: number, i: number) => number): Onda {
  const som = silencio(segundos)
  for (let i = 0; i < som.length; i++) som[i] = valor(i / TAXA, i)
  return som
}

/** Cada som é feito uma vez só e depois repetido, como em um sampler. */
export function umaVez<A extends unknown[], R>(fazer: (...argumentos: A) => R) {
  const prontos = new Map<string, R>()
  return (...argumentos: A): R => {
    const chave = argumentos.join()
    if (!prontos.has(chave)) prontos.set(chave, fazer(...argumentos))
    return prontos.get(chave)!
  }
}

/** Saturação macia. Fica a 3% da tangente hiperbólica e é várias vezes mais rápida. */
export function saturar(x: number) {
  const c = limitar(x, -3, 3), q = c * c
  return (c * (27 + q)) / (27 + 9 * q)
}

/** Leva o pico a 1 e apaga o fim aos poucos: som cortado de repente estala. */
export function normalizar<T extends Onda[]>(canais: T, saida: number): T {
  let pico = 0
  for (const x of canais) for (let i = 0; i < x.length; i++) pico = Math.max(pico, Math.abs(x[i]))
  const ganho = 1 / pico
  for (const x of canais) {
    for (let i = 0; i < x.length; i++) x[i] *= ganho * Math.min(1, (x.length - 1 - i) / (saida * TAXA))
  }
  return canais
}

export function suavizarPontas(x: Onda, entrada: number, saida: number) {
  const inicio = amostras(entrada), fim = amostras(saida)
  for (let i = 0; i < inicio; i++) x[i] *= i / inicio
  for (let i = 0; i < fim; i++) x[x.length - 1 - i] *= i / fim
}

/** Filtro de segunda ordem, com as fórmulas de Robert Bristow-Johnson. Muda a própria onda. */
export function filtrar(x: Onda, tipo: 'passa-baixa' | 'passa-alta' | 'passa-faixa', corte: number, q = 0.7): Onda {
  const w = (VOLTA * corte) / TAXA, c = Math.cos(w), alfa = Math.sin(w) / (2 * q), a0 = 1 + alfa
  const meio = tipo === 'passa-baixa' ? 1 - c : tipo === 'passa-alta' ? -(1 + c) : 0
  const b0 = (tipo === 'passa-faixa' ? alfa : Math.abs(meio) / 2) / a0
  const b1 = meio / a0, b2 = tipo === 'passa-faixa' ? -b0 : b0
  const a1 = (-2 * c) / a0, a2 = (1 - alfa) / a0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = v
    y2 = y1
    y1 = y
    x[i] = y
  }
  return x
}

/** Filtro de estado variável, com as fórmulas de Andrew Simper: o corte pode andar no meio do som sem estalar. */
export class FiltroMovel {
  /** O que passou na última amostra: o que está em volta do corte e o que está abaixo dele. */
  faixa = 0
  graves = 0
  #amortecimento: number
  #e1 = 0
  #e2 = 0
  #a1 = 0
  #a2 = 0
  #a3 = 0

  constructor(amortecimento: number) {
    this.#amortecimento = amortecimento
  }

  /** Leva o corte para outra frequência, em hertz. */
  mover(corte: number) {
    const g = Math.tan((Math.PI * corte) / TAXA)
    this.#a1 = 1 / (1 + g * (g + this.#amortecimento))
    this.#a2 = g * this.#a1
    this.#a3 = g * this.#a2
  }

  passar(x: number) {
    const v = x - this.#e2
    this.faixa = this.#a1 * this.#e1 + this.#a2 * v
    this.graves = this.#e2 + this.#a2 * this.#e1 + this.#a3 * v
    this.#e1 = 2 * this.faixa - this.#e1
    this.#e2 = 2 * this.graves - this.#e2
  }

  /** O que está acima do corte, para a mesma amostra que acabou de passar. */
  agudos(x: number) {
    return x - this.#amortecimento * this.faixa - this.graves
  }
}

/**
 * Filtro cujo corte desliza pelo trecho. Feito aqui, e não na mesa, porque um filtro do navegador dá um baque
 * quando o corte volta de repente na batida. Este some aos poucos antes dela.
 */
export function varrer(
  x: Onda, de: number, ate: number, tipo: 'passa-baixa' | 'passa-alta', corte: number, destino: number, amortecimento = 1.41,
) {
  const filtro = new FiltroMovel(amortecimento), embalo = amostras(0.05), emenda = amostras(0.004)
  // Começa antes do trecho, para já estar embalado quando se ouvir.
  for (let i = Math.max(0, de - embalo), j = 0; i < ate; i++, j++) {
    if (j % 32 === 0) {
      const caminho = limitar((i - de) / (ate - de), 0, 1)
      filtro.mover(corte * (destino / corte) ** caminho)
    }
    const v = x[i]
    filtro.passar(v)
    // No começo do filme não há som de antes para emendar: o filtro já entra inteiro.
    const mistura = Math.min(de ? (i - de) / emenda : 1, (ate - i) / emenda, 1)
    if (mistura > 0) x[i] = v + ((tipo === 'passa-baixa' ? filtro.graves : filtro.agudos(v)) - v) * mistura
  }
}

/** Proporção com a frequência da nota, força e segundos até cair a um terço. */
export type Parcial = [proporcao: number, forca: number, segundos: number]

/** Soma à onda um corpo percutido. Cada parcial é um ressonador que se apaga sozinho. */
export function ressoar(onda: Onda, frequencia: number, parciais: Parcial[], inicio = 0, forca = 1) {
  for (const [proporcao, nivel, segundos] of parciais) {
    const f = frequencia * proporcao
    // Tão perto do limite da taxa o ressonador não é mais fiel.
    if (f > TAXA * 0.42) continue
    const r = Math.exp(-1 / (segundos * TAXA)), w = (VOLTA * f) / TAXA
    const a1 = 2 * r * Math.cos(w), a2 = -r * r
    let y1 = forca * nivel * r * Math.sin(w), y2 = 0
    const fim = Math.min(onda.length, inicio + Math.round(segundos * TAXA * 8))
    for (let i = inicio + 1; i < fim; i++) {
      onda[i] += y1
      const y = a1 * y1 + a2 * y2
      y2 = y1
      y1 = y
    }
  }
}
