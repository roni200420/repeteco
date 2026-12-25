import { Quality, canEncodeVideo, type EncodedPacket } from 'mediabunny'
import { QUADROS_POR_SEGUNDO } from '@/dominio/roteiro'
import { Gpu } from '@/filme/motor/gpu'
import { MANEIRAS, codificar, type Maneira } from './codificar'
import { FalhaNoVideo } from './falha'

export const BITS_DO_VIDEO = 8_000_000
const QUADROS_DO_ENSAIO = 12
const ESPERA_NO_ENSAIO = 8_000

/** Barato, para nem começar o ensaio. Não prova que grava de verdade: quem prova é ele. */
async function podeExportar(largura: number, altura: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false
  return canEncodeVideo('avc', {
    width: largura, height: altura, frameRate: QUADROS_POR_SEGUNDO, quality: new Quality({ bitrate: BITS_DO_VIDEO }),
  })
}

const ensaios = new Map<string, Promise<Maneira>>()

/**
 * Descobre a primeira maneira que dá imagem certa neste aparelho, gravando doze quadros de teste com cada uma.
 * Perguntar ao navegador não basta: o Safari 27.0 aceita H.264 High e depois trava.
 * Leva alguns segundos, dentro da etapa "preparando". A resposta fica guardada para o próximo vídeo.
 */
export function prepararExportacao(largura: number, altura: number): Promise<Maneira> {
  const chave = `${largura}x${altura}`
  const guardado = ensaios.get(chave)
  if (guardado) return guardado
  const novo = ensaiar(largura, altura)
  ensaios.set(chave, novo)
  novo.catch(() => ensaios.delete(chave))
  return novo
}

async function ensaiar(largura: number, altura: number): Promise<Maneira> {
  if (!(await podeExportar(largura, altura))) {
    throw new FalhaNoVideo('sem-suporte', `Este navegador não grava H.264 em ${largura} × ${altura}`)
  }
  const teste = criarTeste(largura, altura)
  let faixaCheia: Maneira | undefined, suspeita: Maneira | undefined, ultimoErro: unknown
  try {
    for (const maneira of MANEIRAS) {
      try {
        const { coresCertas, faixaLimitada } = await experimentar(teste, maneira)
        if (coresCertas && faixaLimitada) return maneira
        // A faixa cheia está certa, mas celulares e redes sociais esperam a limitada.
        if (coresCertas) faixaCheia ??= maneira
        else suspeita ??= maneira
      } catch (erro) {
        ultimoErro = erro
      }
    }
  } finally {
    teste.encerrar()
  }
  // A suspeita ainda serve: se todas erraram a cor, a culpa pode ser do decodificador.
  const melhor = faixaCheia ?? suspeita
  if (melhor) return melhor
  throw new FalhaNoVideo('sem-suporte', 'Nenhuma maneira de gravar H.264 funcionou', ultimoErro)
}

const CORES = [[232, 96, 48], [40, 160, 150], [120, 70, 200], [255, 255, 255]]
/** Gravar e decodificar erra uns 6 níveis. Trocar BT.601 por BT.709, como o Firefox faz, erra de 10 a 13. */
const TOLERANCIA = 9

/** Quatro cores conhecidas em uma tela WebGL, como a do filme: o caminho até o codificador não é o mesmo das telas 2D. */
function criarTeste(largura: number, altura: number) {
  const tela = Object.assign(document.createElement('canvas'), { width: largura, height: altura })
  const gpu = new Gpu(tela), { gl } = gpu
  const encher = (x: number, y: number, l: number, a: number, [r, g, b]: number[]) => {
    gl.scissor(x, altura - y - a, l, a)
    gl.clearColor(r / 255, g / 255, b / 255, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  return {
    tela,
    desenhar(segundos: number) {
      gpu.ligarTela()
      gl.enable(gl.SCISSOR_TEST)
      CORES.forEach((cor, i) => encher((i % 2) * largura / 2, (i >> 1) * altura / 2, largura / 2, altura / 2, cor))
      // Algo que se mexe, para todo quadro ter conteúdo.
      encher(Math.round(segundos * 240), 0, 40, 40, [0, 0, 0])
    },
    encerrar: () => gpu.encerrar(),
  }
}

async function experimentar({ tela, desenhar }: ReturnType<typeof criarTeste>, maneira: Maneira) {
  const { pacotes, config } = await codificar({
    tela, desenhar, quadros: QUADROS_DO_ENSAIO, bitsDoVideo: BITS_DO_VIDEO, espera: ESPERA_NO_ENSAIO,
  }, maneira)
  return { coresCertas: !config || await conferirCores(pacotes, config), faixaLimitada: !config?.colorSpace?.fullRange }
}

/** Alguns celulares gravam sem dar erro e devolvem vídeo verde, deslocado ou lavado. Então é decodificar e olhar. */
async function conferirCores(pacotes: EncodedPacket[], config: VideoDecoderConfig): Promise<boolean> {
  const quadros: VideoFrame[] = []
  const decodificador = new VideoDecoder({
    output(quadro) {
      quadros.pop()?.close()
      quadros.push(quadro)
    },
    error() {},
  })
  try {
    decodificador.configure(config)
    pacotes.forEach((pacote) => decodificador.decode(pacote.toEncodedVideoChunk()))
    await Promise.race([decodificador.flush(), new Promise((_, desistir) => setTimeout(desistir, 3000))])
    if (!quadros.length) return true
    const lado = 64, ctx = Object.assign(document.createElement('canvas'), { width: lado, height: lado }).getContext('2d')!
    ctx.drawImage(quadros[0], 0, 0, lado, lado)
    const { data } = ctx.getImageData(0, 0, lado, lado)
    return CORES.every((cor, i) => {
      const x = lado * (i % 2 ? 0.75 : 0.25), y = lado * (i >> 1 ? 0.75 : 0.25)
      return cor.every((valor, canal) => Math.abs(valor - data[(y * lado + x) * 4 + canal]) <= TOLERANCIA)
    })
  } catch {
    // Sem decodificar não dá para julgar.
    return true
  } finally {
    quadros.pop()?.close()
    if (decodificador.state !== 'closed') decodificador.close()
  }
}
