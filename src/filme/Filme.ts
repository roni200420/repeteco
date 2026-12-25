import { SEGUNDOS_POR_COMPASSO, duracaoEmSegundos, montarRoteiro } from '@/dominio/roteiro'
import type { AnoDeCodigo, CenaNoTempo, IdDeCena } from '@/dominio/tipos'
import { CENAS } from './cenas'
import type { Cena } from './cenas/cena'
import type { Foto } from './motor/foto'
import { LARGURA, criarPalco, type Palco } from './motor/palco'
import { SEMICOLCHEIA, degrau, pancada } from './tempo'

/** Segundo da capa em que tudo já chegou no lugar. */
const CAPA_PRONTA = 4

/** O que fazer com a tela emprestada. A captura vem logo depois de desenhar, sem esperar nada no meio. */
export type Gravacao<T> = (tela: HTMLCanvasElement, desenhar: (segundos: number) => void) => T | Promise<T>

/** O ano inteiro em uma tela. O mesmo instante sai sempre igual: ao vivo, no vídeo e na imagem. */
export class Filme {
  readonly cenas: CenaNoTempo[]
  readonly duracao: number
  #palco: Palco
  #prontas = new Map<IdDeCena, Cena>()
  /** O que a página pediu por último. Uma gravação pega a tela emprestada e devolve assim. */
  #largura: number
  #instante: number | null = null
  #gravando = false
  #fila: Promise<unknown> = Promise.resolve()

  /** `largura` é a resolução do desenho; a altura acompanha em 9:16. */
  constructor(tela: HTMLCanvasElement, ano: AnoDeCodigo, foto: Foto, largura: number) {
    this.#palco = criarPalco(tela, ano, foto, largura)
    this.#largura = largura
    this.cenas = montarRoteiro(ano, this.#palco.resumo)
    this.duracao = duracaoEmSegundos(this.cenas)
    for (const { id } of this.cenas) this.#prontas.set(id, CENAS[id](this.#palco))
  }

  get largura() {
    return this.#largura
  }

  /** Compila em segundo plano e ensaia cada cena uma vez, para nenhuma engasgar na estreia. Só vale desenhar depois disto. */
  async preparar(aoAvancar?: (fracao: number) => void): Promise<void> {
    await this.#palco.gpu.compilar((fracao) => aoAvancar?.(fracao * 0.8))
    this.#palco.preparar()
    for (const [i, { id }] of this.cenas.entries()) {
      const cena = this.#prontas.get(id)!
      cena.preparar?.()
      cena.desenhar(0)
      aoAvancar?.(0.8 + (0.2 * (i + 1)) / this.cenas.length)
      await new Promise((pronto) => setTimeout(pronto))
    }
  }

  desenhar(segundos: number) {
    this.#instante = segundos
    if (!this.#gravando) this.#desenhar(segundos)
  }

  redimensionar(largura: number) {
    this.#largura = largura
    if (!this.#gravando) this.#trocarTamanho(largura)
  }

  /**
   * Empresta a tela para um vídeo ou uma imagem, em 1080 × 1920 e com o grão que aguenta a compressão.
   * No fim ela volta ao que era, também com erro ou cancelamento. Até lá, o que a página pedir para desenhar
   * ou redimensionar fica esperando, e outra gravação também.
   */
  gravar<T>(gravacao: Gravacao<T>): Promise<T> {
    const vez = this.#fila.then(() => this.#emprestar(gravacao))
    this.#fila = vez.catch(() => undefined)
    return vez
  }

  encerrar() {
    this.#palco.gpu.encerrar()
  }

  async #emprestar<T>(gravacao: Gravacao<T>): Promise<T> {
    const { gpu } = this.#palco
    this.#gravando = this.#palco.graoFixo = true
    try {
      this.#trocarTamanho(LARGURA)
      return await gravacao(gpu.tela, (segundos) => {
        // Sem a placa de vídeo os desenhos não dão erro: o vídeo sairia preto.
        if (gpu.gl.isContextLost()) throw new Error('A placa de vídeo reiniciou')
        this.#desenhar(segundos)
      })
    } finally {
      this.#gravando = this.#palco.graoFixo = false
      if (!gpu.gl.isContextLost()) this.redimensionar(this.#largura)
    }
  }

  /** Trocar o tamanho apaga a tela, e o próximo quadro pode demorar. O que estava nela volta na hora. */
  #trocarTamanho(largura: number) {
    this.#palco.redimensionar(largura)
    if (this.#instante !== null) this.#desenhar(this.#instante)
  }

  #desenhar(segundos: number) {
    const cena = this.#em(segundos), t = segundos - cena.inicio * SEGUNDOS_POR_COMPASSO
    // O primeiro quadro vira a miniatura do vídeo nas redes. A lâmpada pisca uma vez, na capa pronta, antes de acender.
    const piscando = cena === this.cenas[0] && t < SEMICOLCHEIA - 1e-6
    this.#palco.exposicao = piscando ? pancada(t, 36) : this.#exposicao(cena, t)
    this.#prontas.get(cena.id)!.desenhar(piscando ? CAPA_PRONTA + t : t)
  }

  #em(segundos: number): CenaNoTempo {
    let atual = this.cenas[0]
    for (const cena of this.cenas) if (segundos >= cena.inicio * SEGUNDOS_POR_COMPASSO - 1e-6) atual = cena
    return atual
  }

  /**
   * A lâmpada apaga na última semicolcheia de uma cena e a seguinte nasce num clarão, em cima da batida.
   * A primeira sai do escuro que a piscada deixou.
   */
  #exposicao(cena: CenaNoTempo, t: number): number {
    const primeira = cena === this.cenas[0], ultima = cena === this.cenas[this.cenas.length - 1]
    const fim = cena.compassos * SEGUNDOS_POR_COMPASSO
    const nascendo = primeira ? degrau(SEMICOLCHEIA, 3 * SEMICOLCHEIA, t) : 1 + 1.3 * pancada(t, 9)
    return nascendo * (ultima ? 1 : 1 - 0.92 * degrau(fim - SEMICOLCHEIA, fim, t))
  }
}
