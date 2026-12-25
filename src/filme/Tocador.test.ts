import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'
import type { CenaNoTempo } from '@/dominio/tipos'
import { Tocador, type EstadoDoTocador } from './Tocador'

const CENAS: CenaNoTempo[] = [
  { id: 'capa', inicio: 0, compassos: 2 }, { id: 'total', inicio: 2, compassos: 2 }, { id: 'contracapa', inicio: 4, compassos: 2 },
]
const COMECO = CENAS.map(({ inicio }) => inicio * SEGUNDOS_POR_COMPASSO)
/** As três cenas e o compasso do acorde final. */
const FIM = 7 * SEGUNDOS_POR_COMPASSO

const inicios: number[] = [], paradas = vi.fn()
/** No iPhone o som só acorda dentro de um toque. */
let noToque = true

class SomSimulado {
  static ultimo: SomSimulado
  baseLatency = 0
  destination = {}
  #acordou: number | null = null

  constructor() {
    SomSimulado.ultimo = this
  }

  get currentTime() {
    return this.#acordou === null ? 0 : (performance.now() - this.#acordou) / 1000
  }

  async resume() {
    if (noToque) this.#acordou ??= performance.now()
  }

  async close() {}
  createGain = () => ({ connect() {}, gain: { value: 1 } })
  createBufferSource = () => ({
    connect() {}, disconnect() {}, buffer: null, start: (_: number, em: number) => inicios.push(em), stop: paradas,
  })
}

let quadroMs = 16
beforeEach(() => {
  quadroMs = 16
  noToque = true
  inicios.length = 0
  paradas.mockClear()
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('AudioContext', SomSimulado)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.stubGlobal('requestAnimationFrame', (f: (agora: number) => void) => setTimeout(() => f(performance.now()), quadroMs))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function montar() {
  const desenhados: number[] = [], mudancas: EstadoDoTocador[] = [], aoEngasgar = vi.fn()
  const tocador = new Tocador({
    cenas: CENAS, aoEngasgar, desenhar: (segundos) => desenhados.push(segundos), aoMudar: (estado) => mudancas.push(estado),
  })
  return { tocador, desenhados, mudancas, aoEngasgar }
}
const passar = (segundos: number) => vi.advanceTimersByTime(segundos * 1000)

describe('sem música', () => {
  it('anda com o relógio e só avisa quando algo muda', () => {
    const { tocador, desenhados, mudancas } = montar()
    tocador.tocar()
    passar(5)
    expect(tocador.tempo).toBeCloseTo(5, 1)
    expect(desenhados.length).toBeGreaterThan(300)
    expect(mudancas.map(({ tocando, cena }) => [tocando, cena])).toEqual([[true, 0], [true, 1]])
    tocador.pausar()
    passar(2)
    expect(tocador.tempo).toBeCloseTo(5, 1)
  })

  it('em um navegador sem áudio, o filme toca mudo', () => {
    vi.stubGlobal('AudioContext', undefined)
    const { tocador } = montar()
    tocador.tocar()
    passar(2)
    tocador.usarSom(false)
    tocador.usarSom(true)
    passar(1)
    expect(tocador.tempo).toBeCloseTo(3, 1)
  })

  it('parado, mostra a cena já montada, e o play começa do começo dela', () => {
    const { tocador, desenhados } = montar()
    tocador.irParaCena(1)
    expect(desenhados[0]).toBeGreaterThan(COMECO[1] + 3)
    tocador.tocar()
    expect(desenhados[1]).toBeCloseTo(COMECO[1], 2)
  })

  it('no meio da cena recomeça ela, no começo volta para a anterior', () => {
    const { tocador } = montar()
    tocador.tocar()
    passar(COMECO[1] + 2)
    tocador.anterior()
    expect(tocador.tempo).toBeCloseTo(COMECO[1], 1)
    passar(0.3)
    tocador.anterior()
    expect(tocador.tempo).toBeCloseTo(0, 1)
  })

  it('não passa da última cena nem volta antes da primeira', () => {
    const { tocador } = montar()
    tocador.anterior()
    expect(tocador.estado.cena).toBe(0)
    for (let i = 0; i < 5; i++) tocador.proxima()
    expect(tocador.estado.cena).toBe(2)
  })

  it('depois do fim a última cena vive mais um pouco, para sozinha, e o play recomeça o filme', () => {
    const { tocador } = montar()
    tocador.tocar()
    passar(FIM + 5)
    expect(tocador.estado).toMatchObject({ terminou: true, tocando: true, cena: 2 })
    passar(20)
    expect(tocador.estado).toMatchObject({ terminou: true, tocando: false })
    tocador.tocar()
    expect(tocador.tempo).toBeCloseTo(0, 1)
  })

  it('avisa que a placa de vídeo não aguenta, mas não confunde aba escondida com lentidão', () => {
    const { tocador, aoEngasgar } = montar()
    tocador.tocar()
    passar(2)
    quadroMs = 1000
    passar(10)
    expect(aoEngasgar).not.toHaveBeenCalled()
    quadroMs = 40
    passar(3)
    expect(aoEngasgar).toHaveBeenCalled()
  })
})

describe('com música', () => {
  it('a música que chega atrasada entra no ponto certo', () => {
    const { tocador } = montar()
    tocador.tocar()
    passar(3)
    expect(inicios).toEqual([])
    tocador.receberMusica({} as AudioBuffer)
    expect(inicios[0]).toBeCloseTo(3, 1)
    passar(2)
    expect(tocador.tempo).toBeCloseTo(5, 1)
  })

  it('no iPhone, a música que chega depois do toque não congela o filme', () => {
    const { tocador } = montar()
    tocador.tocar()
    noToque = false
    passar(3)
    tocador.receberMusica({} as AudioBuffer)
    passar(5)
    expect(tocador.tempo).toBeCloseTo(8, 1)
  })

  it('se o som não anda, a imagem espera um pouco e segue; quando ele anda, entra no ponto certo', () => {
    const { tocador } = montar()
    noToque = false
    tocador.receberMusica({} as AudioBuffer)
    tocador.tocar()
    passar(1)
    expect(tocador.tempo).toBe(0)
    passar(4)
    expect(tocador.tempo).toBeCloseTo(3.5, 1)
    noToque = true
    void SomSimulado.ultimo.resume()
    passar(2)
    expect(inicios[1]).toBeCloseTo(3.5, 1)
    // Entrar custa um quadro e a folga de 30 ms que o som pede para começar.
    expect(Math.abs(tocador.tempo - 5.45)).toBeLessThan(0.05)
  })

  it('trocar de cena e pausar levam o som junto', () => {
    const { tocador } = montar()
    tocador.receberMusica({} as AudioBuffer)
    tocador.tocar()
    passar(1)
    tocador.irParaCena(2)
    expect(inicios.map((s) => +s.toFixed(1))).toEqual([0, +COMECO[2].toFixed(1)])
    tocador.pausar()
    expect(paradas).toHaveBeenCalledTimes(2)
    expect(tocador.estado.tocando).toBe(false)
  })

  it('sem som a imagem continua no mesmo ritmo', () => {
    const { tocador } = montar()
    tocador.receberMusica({} as AudioBuffer)
    tocador.usarSom(false)
    tocador.tocar()
    passar(2)
    expect(inicios).toEqual([])
    expect(tocador.tempo).toBeCloseTo(2, 1)
    tocador.usarSom(true)
    expect(inicios[0]).toBeCloseTo(2, 1)
  })
})
