import { SEGUNDOS_POR_COMPASSO, duracaoEmSegundos, instanteParado } from '@/dominio/roteiro'
import type { CenaNoTempo } from '@/dominio/tipos'

export interface EstadoDoTocador {
  tocando: boolean
  comSom: boolean
  /** Posição na lista de cenas. */
  cena: number
  terminou: boolean
}

interface Opcoes {
  cenas: CenaNoTempo[]
  /** Desenha o filme inteiro em um instante. */
  desenhar: (segundos: number) => void
  /** Só quando algo muda de verdade: começou, parou, trocou de cena. */
  aoMudar: (estado: EstadoDoTocador) => void
  /** A cada quadro: a cena atual e quanto dela já passou, de 0 a 1. */
  aoAvancar?: (cena: number, progresso: number) => void
  /** A placa de vídeo não está dando conta. */
  aoEngasgar?: () => void
}

/** Quantos segundos a última cena continua viva depois da música, antes de parar para poupar a bateria. */
const DESPEDIDA = 20
/** Até quando a imagem espera por um som que não anda, em milissegundos. */
const ESPERA_PELO_SOM = 1500
const QUADROS_PARA_JULGAR = 40
const QUADRO_LENTO = 25

/**
 * Toca o filme. O relógio é o do áudio sempre que há som, para a imagem cair em cima da batida;
 * sem som, é o do navegador.
 */
export class Tocador {
  readonly duracao: number
  #opcoes: Opcoes
  #inicios: number[]
  #tempo = 0
  /** Cena escolhida com o filme parado: ao dar o play ela começa do começo. */
  #escolhida: number | null = null
  #tocando = false
  #comSom = true
  #musica: AudioBuffer | null = null
  #contexto: AudioContext | null = null
  #volume: GainNode | null = null
  #fonte: AudioBufferSourceNode | null = null
  /** Instante do relógio em uso que corresponde ao segundo zero do filme. */
  #zero = 0
  /** O relógio do som na última vez que andou, e quando foi isso. */
  #som = { relogio: -1, visto: 0 }
  #quadro = 0
  #ritmo = { quadros: 0, soma: 0, ultimo: 0 }
  #avisado = ''

  constructor(opcoes: Opcoes) {
    this.#opcoes = opcoes
    this.duracao = duracaoEmSegundos(opcoes.cenas)
    this.#inicios = opcoes.cenas.map((c) => c.inicio * SEGUNDOS_POR_COMPASSO)
  }

  get tempo() {
    return this.#tempo
  }

  get estado(): EstadoDoTocador {
    return {
      tocando: this.#tocando,
      comSom: this.#comSom,
      cena: this.#cenaAtual(),
      terminou: this.#tempo >= this.duracao,
    }
  }

  /** A música fica pronta depois da imagem. Se o filme já começou, ela entra no ponto certo. */
  receberMusica(musica: AudioBuffer) {
    this.#musica = musica
    if (this.#tocando) this.#sincronizar()
  }

  /** Precisa nascer de um toque da pessoa, senão o navegador não libera o som. */
  tocar() {
    if (this.#tocando) return
    if (this.#escolhida !== null) this.#tempo = this.#inicios[this.#escolhida]
    else if (this.#tempo >= this.duracao) this.#tempo = 0
    this.#escolhida = null
    this.#tocando = true
    this.#ritmo = { quadros: 0, soma: 0, ultimo: 0 }
    this.#som.relogio = -1
    if (this.#comSom) this.#acordarSom()
    this.#sincronizar()
    this.#girar(performance.now())
  }

  pausar() {
    if (!this.#tocando) return
    this.#tocando = false
    cancelAnimationFrame(this.#quadro)
    this.#calar()
    this.#avisar()
  }

  irParaCena(indice: number) {
    const alvo = Math.min(Math.max(indice, 0), this.#inicios.length - 1)
    if (this.#tocando) {
      this.#tempo = this.#inicios[alvo]
      this.#sincronizar()
      return
    }
    this.#escolhida = alvo
    this.#tempo = instanteParado(this.#opcoes.cenas, alvo)
    this.mostrar()
  }

  proxima() {
    this.irParaCena(this.#cenaAtual() + 1)
  }

  /** Como em qualquer tocador: no começo da cena volta uma, no meio dela recomeça. */
  anterior() {
    const atual = this.#cenaAtual()
    const passou = this.#tempo - this.#inicios[atual]
    this.irParaCena(this.#tocando && passou > 1 ? atual : atual - 1)
  }

  usarSom(comSom: boolean) {
    this.#comSom = comSom
    if (this.#volume) this.#volume.gain.value = comSom ? 1 : 0
    if (comSom && this.#tocando) {
      this.#acordarSom()
      if (!this.#fonte) this.#sincronizar()
    }
    this.#avisar()
  }

  /** Redesenha o instante atual, por exemplo depois de mudar a resolução ou de gravar o vídeo. */
  mostrar() {
    this.#opcoes.desenhar(this.#tempo)
    this.#avisar()
  }

  encerrar() {
    this.#tocando = false
    cancelAnimationFrame(this.#quadro)
    this.#calar()
    void this.#contexto?.close()
    this.#contexto = null
  }

  /**
   * O iPhone só libera o som dentro de um toque. Por isso o play já abre o contexto, mesmo sem a música: aberto depois,
   * ele ficaria parado, e a imagem com ele. Há navegadores que desligam o som por privacidade: neles o filme é mudo.
   */
  #acordarSom() {
    if (typeof AudioContext === 'undefined') return
    this.#contexto ??= abrirSom()
    void this.#contexto.resume()
  }

  get #temMusica() {
    return this.#comSom && this.#musica !== null && this.#tempo < this.duracao
  }

  #sincronizar() {
    this.#seguirSemSom()
    if (!this.#temMusica) return
    this.#acordarSom()
    const contexto = this.#contexto!
    this.#volume ??= ligarVolume(contexto)
    const fonte = contexto.createBufferSource()
    fonte.buffer = this.#musica
    fonte.connect(this.#volume)
    const quando = contexto.currentTime + 0.03
    fonte.start(quando, this.#tempo)
    this.#fonte = fonte
    this.#zero = quando - this.#tempo
  }

  /** A imagem continua de onde está, pelo relógio do navegador. */
  #seguirSemSom() {
    this.#calar()
    this.#zero = performance.now() / 1000 - this.#tempo
  }

  /**
   * O som às vezes não anda: um fone sem fio ainda acordando, uma ligação no celular. A imagem espera um pouco e
   * depois segue sozinha. Quando ele volta a andar, entra no ponto em que o filme estiver.
   */
  #vigiarSom(agora: number) {
    const relogio = this.#contexto?.currentTime ?? 0
    if (relogio !== this.#som.relogio) {
      this.#som = { relogio, visto: agora }
      if (!this.#fonte && this.#temMusica) this.#sincronizar()
    } else if (this.#fonte && agora - this.#som.visto > ESPERA_PELO_SOM) {
      this.#seguirSemSom()
    }
  }

  #calar() {
    if (!this.#fonte) return
    this.#fonte.stop()
    this.#fonte.disconnect()
    this.#fonte = null
  }

  #relogio(): number {
    if (this.#fonte && this.#contexto) {
      // O contexto pode ainda estar acordando: até lá o tempo não anda, e a imagem espera o som.
      const atraso = this.#contexto.outputLatency || this.#contexto.baseLatency || 0
      return this.#contexto.currentTime - this.#zero - atraso
    }
    return performance.now() / 1000 - this.#zero
  }

  #girar = (agora: number) => {
    if (!this.#tocando) return
    this.#vigiarSom(agora)
    this.#tempo = Math.max(this.#tempo, this.#relogio())
    // A música acabou, mas a última cena continua viva.
    if (this.#fonte && this.#tempo >= this.duracao) this.#seguirSemSom()
    this.mostrar()
    if (this.#tempo >= this.duracao + DESPEDIDA) return this.pausar()
    this.#cronometrar(agora)
    this.#quadro = requestAnimationFrame(this.#girar)
  }

  /** Uma pausa longa é aba escondida, não lentidão. */
  #cronometrar(agora: number) {
    const passou = agora - this.#ritmo.ultimo
    this.#ritmo.ultimo = agora
    if (passou <= 0 || passou > 250) return
    this.#ritmo.soma += passou
    if (++this.#ritmo.quadros < QUADROS_PARA_JULGAR) return
    if (this.#ritmo.soma / this.#ritmo.quadros > QUADRO_LENTO) this.#opcoes.aoEngasgar?.()
    this.#ritmo.quadros = this.#ritmo.soma = 0
  }

  #cenaAtual(): number {
    let indice = 0
    while (indice + 1 < this.#inicios.length && this.#tempo >= this.#inicios[indice + 1]) indice++
    return indice
  }

  #avisar() {
    const { estado } = this, { cena } = estado
    const fim = this.#inicios[cena + 1] ?? this.duracao
    this.#opcoes.aoAvancar?.(cena, Math.min(1, (this.#tempo - this.#inicios[cena]) / (fim - this.#inicios[cena])))
    const chave = Object.values(estado).join()
    if (chave === this.#avisado) return
    this.#avisado = chave
    this.#opcoes.aoMudar(estado)
  }
}

function abrirSom(): AudioContext {
  // No iPhone, sem isto a música respeita a chave de silencioso e a pessoa acha que o filme é mudo.
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
  if (audioSession) audioSession.type = 'playback'
  return new AudioContext({ latencyHint: 'playback' })
}

function ligarVolume(contexto: AudioContext) {
  const volume = contexto.createGain()
  volume.connect(contexto.destination)
  return volume
}
