import {
  AudioBufferSource, BufferTarget, CanvasSource, EncodedVideoPacketSource, Mp4OutputFormat, NullTarget, Output, Quality,
  VideoSample, VideoSampleSource, type EncodedPacket, type VideoEncodingConfig,
} from 'mediabunny'
import { QUADROS_POR_SEGUNDO } from '@/dominio/roteiro'
import { FalhaNoVideo } from './falha'
import { criarLeitorI420 } from './i420'
import { criarRespiro } from './respiro'

/** O AAC do Chrome no Windows só aceita 96, 128, 160 e 192 mil. */
export const BITS_DO_AUDIO = 192_000
/**
 * Quantas vezes um codificador vê o primeiro quadro antes de valer. Recém-aberto ele economiza, e justo a miniatura do
 * vídeo saía em blocos. A imagem parada quase não gasta, e o que sobra vai para o quadro que conta.
 */
const AQUECIMENTO = 15
/** Um compasso. É quanto o codificador do Firefox aguenta antes de faltar banda para ele. */
const FOLEGO = 64

export interface Maneira {
  nome: string
  /** Entrega o quadro já em I420, em vez da tela em RGB. */
  i420?: boolean
  latencyMode?: 'realtime'
  hardwareAcceleration?: 'prefer-software'
}

/** Da preferida para a última. O ensaio descobre qual serve neste aparelho. */
export const MANEIRAS: readonly Maneira[] = [
  // Numa CPU lenta, umas três vezes mais rápida que a segunda.
  { nome: 'tela' },
  // Para quem erra a cor a partir de RGB: Chrome e Edge no Windows, e o Firefox.
  { nome: 'i420', i420: true },
  // Livra o VideoToolbox, da Apple, de parar para reordenar quadros.
  { nome: 'tempo real', latencyMode: 'realtime' },
  { nome: 'software', hardwareAcceleration: 'prefer-software' },
]

export interface Trabalho {
  tela: HTMLCanvasElement
  desenhar(segundos: number): void | Promise<void>
  quadros: number
  /** Quadros gravados por inteiro, sem depender dos anteriores. O primeiro sempre é. */
  inteiros?: ReadonlySet<number>
  /** Aquece o codificador e, no Firefox, troca de codificador a cada compasso. Sem isto vai só o indispensável. */
  caprichar?: boolean
  audio?: AudioBuffer | null
  bitsDoVideo: number
  /** Quanto silêncio do codificador já é travamento, em milissegundos. */
  espera: number
  titulo?: string
  sinal?: AbortSignal
  aoCodificar?(prontos: number): void
}

interface Imagens {
  pacotes: EncodedPacket[]
  config: VideoDecoderConfig | undefined
}

export interface Gravado extends Imagens {
  bytes: ArrayBuffer
}

/** Uma tentativa, de uma maneira só. */
export async function codificar(trabalho: Trabalho, maneira: Maneira): Promise<Gravado> {
  const { quadros, audio, titulo } = trabalho
  const { destino, saida } = semReservarMemoria(criarSaida)
  const vigia = vigiar(trabalho.espera, trabalho.sinal), { esperar } = vigia
  let prontos = 0
  const aoCodificar = () => trabalho.aoCodificar?.(++prontos)

  try {
    const imagem = new EncodedVideoPacketSource('avc')
    saida.addVideoTrack(imagem, { frameRate: QUADROS_POR_SEGUNDO })
    const som = audio && new AudioBufferSource({
      codec: 'aac', quality: new Quality({ bitrate: BITS_DO_AUDIO }), onEncodedPacket: vigia.respondeu,
    })
    if (som) saida.addAudioTrack(som)
    if (titulo) saida.setMetadataTags({ title: titulo })

    await esperar(saida.start())
    const somPronto = som ? som.add(audio).then(() => som.close()) : Promise.resolve()
    // Um erro do som só é tratado depois dos quadros, onde se espera por ele.
    somPronto.catch(() => {})
    const trechos: Imagens[] = []
    for (const [de, ate] of dividir(trabalho)) {
      trechos.push(await gravarTrecho({ ...trabalho, aoCodificar }, maneira, vigia, de, ate))
    }
    const pacotes = trechos.flatMap((trecho) => trecho.pacotes), [{ config }] = trechos
    if (pacotes.length !== quadros) {
      throw new FalhaNoVideo('incompleto', `O codificador devolveu ${pacotes.length} de ${quadros} quadros`)
    }
    // O arquivo guarda uma receita só para decodificar todos os quadros.
    if (trechos.some((trecho) => receita(trecho) !== receita(trechos[0]))) {
      throw new FalhaNoVideo('codificador', 'Os trechos não cabem no mesmo arquivo')
    }
    for (const pacote of pacotes) await esperar(imagem.add(pacote, { decoderConfig: config }))
    await esperar(somPronto)
    await esperar(saida.finalize())
    return { bytes: destino.buffer!, pacotes, config }
  } catch (erro) {
    abandonar(saida)
    if (erro instanceof FalhaNoVideo) throw erro
    throw new FalhaNoVideo('codificador', erro instanceof Error ? erro.message : String(erro), erro)
  } finally {
    vigia.encerrar()
  }
}

/**
 * No Windows, o codificador do Firefox gasta quase tudo no começo de uma cena agitada e deixa o resto em blocos.
 * Lá cada cena é gravada em trechos de um compasso, e cada trecho ganha um codificador novo.
 */
function dividir({ quadros, inteiros = new Set(), caprichar }: Trabalho): [de: number, ate: number][] {
  if (!caprichar || !noFirefox()) return [[0, quadros]]
  const trechos: [number, number][] = []
  const cenas = [0, ...[...inteiros].filter((q) => q > 0 && q < quadros).sort((a, b) => a - b), quadros]
  for (let i = 1; i < cenas.length; i++) {
    for (let de = cenas[i - 1]; de < cenas[i]; de += FOLEGO) trechos.push([de, Math.min(de + FOLEGO, cenas[i])])
  }
  return trechos
}

/** Um codificador, do primeiro quadro do trecho ao último pacote. */
async function gravarTrecho(
  trabalho: Trabalho, maneira: Maneira, { respondeu, esperar }: Vigia, de: number, ate: number,
): Promise<Imagens> {
  const aquecimento = trabalho.caprichar ? AQUECIMENTO : 0
  const trecho: Imagens = { pacotes: [], config: undefined }
  // O codificador escreve em um rascunho que não vai a lugar nenhum, e daqui só passa o que vem depois do aquecimento.
  const rascunho = semReservarMemoria(criarRascunho)
  const respiro = criarRespiro()
  let entrada: Entrada | null = null, atrasou = false
  try {
    entrada = criarEntrada(trabalho.tela, maneira, esperar, {
      codec: 'avc',
      // O mediabunny pede High, e Constrained Baseline no WebKit, onde High pode travar. O Firefox põe quadros B em
      // High e Main, e o WhatsApp do Android não os toca: lá também vai Constrained Baseline.
      fullCodecString: noFirefox() ? 'avc1.42e028' : undefined,
      quality: new Quality({ bitrate: trabalho.bitsDoVideo, bitrateMode: 'variable' }),
      keyFrameInterval: 2,
      latencyMode: maneira.latencyMode ?? 'quality',
      hardwareAcceleration: maneira.hardwareAcceleration ?? 'no-preference',
      onEncodedPacket(pacote, dados) {
        respondeu()
        trecho.config ??= dados?.decoderConfig
        const quadro = Math.round(pacote.timestamp * QUADROS_POR_SEGUNDO) - aquecimento
        if (quadro < 0) return
        if (quadro === 0 && pacote.type !== 'key') atrasou = true
        trecho.pacotes.push(pacote.clone({
          timestamp: (de + quadro) / QUADROS_POR_SEGUNDO, duration: 1 / QUADROS_POR_SEGUNDO,
        }))
        trabalho.aoCodificar?.(trecho.pacotes.length)
      },
    })
    rascunho.addVideoTrack(entrada.fonte, { frameRate: QUADROS_POR_SEGUNDO })
    await esperar(rascunho.start())
    for (let i = de - aquecimento; i < ate; i++) {
      await esperar(desenharQuadro(trabalho, Math.max(de, i) / QUADROS_POR_SEGUNDO))
      const inteiro = i === de || trabalho.inteiros?.has(i)
      await entrada.enviar((i - de + aquecimento) / QUADROS_POR_SEGUNDO, inteiro ? { keyFrame: true } : {})
      // A página pinta o andamento e percebe um toque em "cancelar".
      await esperar(respiro.respirar())
      // Melhor saber agora do que depois do filme inteiro: sem ele no começo, o arquivo não abre.
      if (atrasou) throw new FalhaNoVideo('codificador', 'O quadro inteiro pedido depois do aquecimento não veio')
    }
    await esperar(rascunho.finalize())
    return trecho
  } finally {
    abandonar(rascunho)
    respiro.encerrar()
    entrada?.encerrar()
  }
}

function criarSaida() {
  const destino = new BufferTarget()
  // O índice vai antes das imagens: tocadores e redes sociais leem o começo sem precisar do arquivo inteiro.
  return { destino, saida: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: destino }) }
}

const criarRascunho = () => new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new NullTarget() })

/** Sem esperar: com o codificador travado, nem a limpeza termina. */
function abandonar(saida: Output) {
  if (saida.state !== 'finalized') void saida.cancel().catch(() => {})
}

function receita({ config }: Imagens) {
  const dados = config?.description
  if (!dados) return ''
  return (ArrayBuffer.isView(dados) ? new Uint8Array(dados.buffer, dados.byteOffset, dados.byteLength) : new Uint8Array(dados)).join()
}

/**
 * O mediabunny pede memória que possa crescer até 4 GB, três vezes por gravação, e o Firefox separa tudo na hora:
 * faltava memória até para o codificador. Em um navegador sem `resize`, a biblioteca só pede o que usa.
 */
function semReservarMemoria<T>(criar: () => T): T {
  const memoria: { resize?: unknown } = ArrayBuffer.prototype
  const resize = Object.getOwnPropertyDescriptor(memoria, 'resize')
  if (!resize) return criar()
  delete memoria.resize
  try {
    return criar()
  } finally {
    Object.defineProperty(memoria, 'resize', resize)
  }
}

async function desenharQuadro({ desenhar }: Trabalho, segundos: number) {
  try {
    await desenhar(segundos)
  } catch (erro) {
    throw new FalhaNoVideo('desenho', `O instante ${segundos.toFixed(3)} não foi desenhado`, erro)
  }
}

interface Entrada {
  fonte: CanvasSource | VideoSampleSource
  enviar(segundos: number, opcoes: VideoEncoderEncodeOptions): Promise<void>
  encerrar(): void
}

/** Quem leva cada quadro da tela até o codificador. */
function criarEntrada(
  tela: HTMLCanvasElement, { i420 }: Maneira, esperar: <T>(trabalho: Promise<T>) => Promise<T>, config: VideoEncodingConfig,
): Entrada {
  // No Firefox, o mediabunny 1.66.8 desconta a duração de um quadro de todos os instantes. Sem quadros B isso está
  // errado e esconderia o primeiro. Sem duração não há o que descontar, e ela é posta de volta no pacote pronto.
  const duracao = noFirefox() ? 0 : 1 / QUADROS_POR_SEGUNDO
  if (!i420) {
    const fonte = new CanvasSource(tela, config)
    return { fonte, enviar: (segundos, opcoes) => esperar(fonte.add(segundos, duracao, opcoes)), encerrar() {} }
  }
  const leitor = criarLeitorI420(tela)
  const fonte = new VideoSampleSource(config)
  return {
    fonte,
    async enviar(segundos, opcoes) {
      const quadro = await esperar(leitor.ler(Math.round(segundos * 1e6), Math.round(duracao * 1e6)))
      const amostra = new VideoSample(quadro, { timestamp: segundos, duration: duracao })
      try {
        await esperar(fonte.add(amostra, opcoes))
      } finally {
        amostra.close()
      }
    },
    encerrar: leitor.encerrar,
  }
}

const noFirefox = () => /\bFirefox\/\d/.test(navigator.userAgent)

type Vigia = ReturnType<typeof vigiar>

/**
 * Um codificador travado nunca termina as próprias promessas. Por isso toda espera corre contra esta aqui,
 * que falha quando a pessoa cancela ou quando o silêncio passa do limite.
 */
function vigiar(espera: number, sinal?: AbortSignal) {
  let falhar!: (falha: FalhaNoVideo) => void
  const falhou = new Promise<never>((_, recusar) => { falhar = recusar })
  falhou.catch(() => {})
  let ultimaResposta = performance.now()
  const respondeu = () => { ultimaResposta = performance.now() }
  const cancelar = () => falhar(new FalhaNoVideo('cancelado'))
  const relogio = setInterval(() => {
    // Página escondida anda devagar ou congela, e isso não é travamento.
    if (document.visibilityState === 'hidden') respondeu()
    else if (performance.now() - ultimaResposta > espera) {
      falhar(new FalhaNoVideo('travado', `O codificador passou ${espera} ms sem responder`))
    }
  }, 500)
  document.addEventListener('visibilitychange', respondeu)
  sinal?.addEventListener('abort', cancelar)
  if (sinal?.aborted) cancelar()
  return {
    respondeu,
    esperar: <T>(trabalho: Promise<T>): Promise<T> => Promise.race([trabalho, falhou]),
    encerrar() {
      clearInterval(relogio)
      document.removeEventListener('visibilitychange', respondeu)
      sinal?.removeEventListener('abort', cancelar)
    },
  }
}
