import { Quality, canEncodeAudio } from 'mediabunny'
import { QUADROS_POR_SEGUNDO } from '@/dominio/roteiro'
import { BITS_DO_AUDIO, MANEIRAS, codificar } from './codificar'
import { BITS_DO_VIDEO, prepararExportacao } from './ensaio'
import { FalhaNoVideo, ouCancelar } from './falha'

/** O Chromium não compartilha arquivo acima de 50 MiB. A folga é para o codificador que gasta mais do que o pedido. */
const BYTES_DO_ARQUIVO = 47 * 1024 * 1024
/** Com folga: travamento de verdade aparece no ensaio, e uma máquina ocupada chega a parar por muitos segundos. */
const ESPERA = 25_000

export interface AndamentoDoVideo {
  etapa: 'preparando' | 'gravando' | 'finalizando'
  /** Do trabalho inteiro, de 0 a 1. */
  fracao: number
  /** Fica nulo até dar para estimar. */
  faltamMs: number | null
}

export interface PedidoDeVideo {
  /** O tamanho dela é o tamanho do vídeo. */
  tela: HTMLCanvasElement
  /** Só pode depender do instante: os quadros não saem na velocidade do relógio, e podem ser pedidos de novo. */
  desenhar(segundos: number): void | Promise<void>
  duracao: number
  audio?: AudioBuffer | null
  /** Segundos em que uma cena dá lugar a outra. Ali entra um quadro inteiro, para o corte não sair borrado. */
  cortes?: readonly number[]
  nome?: string
  titulo?: string
  sinal?: AbortSignal
  aoAvancar?(andamento: AndamentoDoVideo): void
}

/**
 * Grava uma tela em MP4 (H.264 e AAC) no navegador da própria pessoa. É pesado: carregue só na hora, com
 * `await import('@/video/exportar')`. Rejeita com FalhaNoVideo; o motivo "cancelado" quer dizer que a pessoa desistiu.
 */
export async function exportarVideo(pedido: PedidoDeVideo): Promise<File> {
  const { tela, desenhar, titulo, sinal } = pedido
  const quadros = Math.round(pedido.duracao * QUADROS_POR_SEGUNDO), duracao = quadros / QUADROS_POR_SEGUNDO
  const inteiros = new Set(pedido.cortes?.map((segundos) => Math.round(segundos * QUADROS_POR_SEGUNDO)))
  const audio = pedido.audio && acertarDuracao(pedido.audio, duracao)
  const bitsDoVideo = Math.min(BITS_DO_VIDEO, Math.floor((BYTES_DO_ARQUIVO * 8) / duracao - BITS_DO_AUDIO))
  const aviso = criarAviso(quadros, pedido.aoAvancar)

  let sumiu = false
  const aoSumir = () => { sumiu ||= document.visibilityState === 'hidden' }
  document.addEventListener('visibilitychange', aoSumir)

  try {
    aviso.preparando()
    const melhor = await ouCancelar(prepararExportacao(tela.width, tela.height), sinal)
    if (audio) await ouCancelar(prepararAac(audio), sinal)
    const fila = [melhor, ...MANEIRAS.filter((maneira) => maneira !== melhor)]
    let ultimaFalha: unknown
    for (let i = 0, repetidas = 0; i < fila.length; i++) {
      const maneira = fila[i]
      sumiu = document.visibilityState === 'hidden'
      try {
        const { bytes } = await codificar({
          tela, desenhar, quadros, inteiros, audio, bitsDoVideo, espera: ESPERA, titulo, sinal, aoCodificar: aviso.gravando,
          // Se a preferida falhou, as outras vão só com o indispensável.
          caprichar: maneira === melhor,
        }, maneira)
        const arquivo = new File([bytes], pedido.nome ?? 'repeteco.mp4', { type: 'video/mp4' })
        aviso.pronto()
        return arquivo
      } catch (erro) {
        const { motivo } = erro as FalhaNoVideo
        if (motivo === 'cancelado' || motivo === 'desenho') throw erro
        ultimaFalha = erro
        console.warn(`A maneira "${maneira.nome}" não gravou`, erro)
        // O celular mata o codificador de uma página escondida. A maneira não tem culpa: vale repetir.
        if (sumiu && repetidas < 2) {
          repetidas++
          i--
          await ouCancelar(ateAparecer(), sinal)
        }
      }
    }
    throw ultimaFalha
  } finally {
    document.removeEventListener('visibilitychange', aoSumir)
    aviso.encerrar()
  }
}

/** No máximo dez avisos por segundo, com uma estimativa depois dos primeiros vinte quadros. */
function criarAviso(quadros: number, aoAvancar: PedidoDeVideo['aoAvancar']) {
  let ultimo = 0, comeco = 0, acabou = false
  const avisar = (etapa: AndamentoDoVideo['etapa'], fracao: number, faltamMs: number | null) => {
    // Um codificador que acabou de ser cancelado ainda pode soltar um quadro.
    if (acabou) return
    ultimo = performance.now()
    aoAvancar?.({ etapa, fracao, faltamMs })
  }
  return {
    preparando: () => avisar('preparando', 0, null),
    gravando(prontos: number) {
      const agora = performance.now()
      // O ritmo se mede do primeiro quadro pronto em diante: abrir e aquecer o codificador não faz parte dele.
      if (prontos === 1) comeco = agora
      if (prontos >= quadros) avisar('finalizando', 0.99, 0)
      else if (agora - ultimo >= 100) {
        const faltamMs = prontos > 20 ? ((agora - comeco) / (prontos - 1)) * (quadros - prontos) : null
        avisar('gravando', Math.min(0.99, prontos / quadros), faltamMs)
      }
    },
    pronto: () => avisar('finalizando', 1, 0),
    encerrar() {
      acabou = true
    },
  }
}

let aacPronto: Promise<void> | null = null

/** Só baixa outro codificador onde o navegador não tem o dele: Firefox, Linux e Safari antes do 26. */
function prepararAac({ sampleRate, numberOfChannels }: AudioBuffer) {
  aacPronto ??= (async () => {
    if (await canEncodeAudio('aac', { sampleRate, numberOfChannels, quality: new Quality({ bitrate: BITS_DO_AUDIO }) })) return
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
  })().catch((erro) => {
    aacPronto = null
    throw new FalhaNoVideo('codificador', 'O codificador de áudio não carregou', erro)
  })
  return aacPronto
}

function acertarDuracao(audio: AudioBuffer, segundos: number): AudioBuffer {
  const { numberOfChannels, sampleRate } = audio, length = Math.round(segundos * sampleRate)
  if (audio.length === length) return audio
  const certo = new AudioBuffer({ length, numberOfChannels, sampleRate })
  for (let canal = 0; canal < numberOfChannels; canal++) {
    certo.copyToChannel(audio.getChannelData(canal).subarray(0, length), canal)
  }
  return certo
}

function ateAparecer(): Promise<void> {
  return new Promise((pronto) => {
    const conferir = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', conferir)
      pronto()
    }
    document.addEventListener('visibilitychange', conferir)
    conferir()
  })
}
