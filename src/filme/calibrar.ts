import { SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'
import { LARGURA } from './motor/palco'
import type { Filme } from './Filme'

/** Ao vivo a resolução é a que a placa de vídeo aguenta. No vídeo e nas imagens é sempre a cheia. */
const MINIMA = 432
/** Largura múltipla de 36: a altura, em 9:16, sai inteira e par. */
const redonda = (largura: number) => Math.min(LARGURA, Math.max(MINIMA, Math.round(largura / 36) * 36))
/** Um quadro de 60 por segundo tem 16 ms, e a página também precisa de um pedaço. */
const FOLGADO = 10

export const larguraInicial = (naTela: number) => redonda(Math.max(540, naTela * devicePixelRatio))
export const menor = (largura: number) => redonda(largura * 0.8)

/** Cronometra as cenas mais pesadas e reduz a resolução antes da estreia, para ela não engasgar. */
export function calibrar(filme: Filme, tela: HTMLCanvasElement) {
  const pesadas = filme.cenas
    .filter(({ id }) => id === 'total' || id === 'ano' || id === 'artista')
    .map(({ inicio, compassos }) => (inicio + compassos * 0.6) * SEGUNDOS_POR_COMPASSO)
  const esperar = esperaDaPlaca(tela)
  pesadas.forEach((t) => filme.desenhar(t))
  esperar()
  const comeco = performance.now()
  for (let i = 0; i < 3; i++) pesadas.forEach((t) => filme.desenhar(t + i / 30))
  esperar()
  const custo = (performance.now() - comeco) / (3 * pesadas.length)
  if (custo > FOLGADO) filme.redimensionar(redonda(filme.largura * Math.sqrt(FOLGADO / custo)))
}

/** Ler um pixel é a única forma de saber que a placa terminou de verdade. */
function esperaDaPlaca(tela: HTMLCanvasElement) {
  const gl = tela.getContext('webgl2')!, pixel = new Uint8Array(4)
  return () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
}
