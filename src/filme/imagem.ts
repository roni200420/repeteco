import { instanteParado } from '@/dominio/roteiro'
import type { Filme } from './Filme'
import { ALTURA, AREA, LARGURA, LARGURA_UTIL } from './motor/palco'

export type Formato = 'story' | 'feed'

/** No feed a imagem é 4:5. */
const ALTURA_DO_FEED = 1350
/** O respiro do feed acima do primeiro texto e abaixo do último, nas medidas do filme. */
const RESPIRO = 50

/** Uma cena do filme em JPEG, do jeito que ela aparece com o filme parado. */
export function gravarImagem(filme: Filme, cena: number, formato: Formato, nome: string): Promise<File> {
  return filme.gravar(async (tela, desenhar) => {
    desenhar(instanteParado(filme.cenas, cena))
    const story = novaImagem(ALTURA)
    story.getContext('2d')!.drawImage(tela, 0, 0)
    const imagem = formato === 'story' ? story : enquadrarNoFeed(story)
    // Com qualidade máxima o JPEG não reduz a resolução das cores, e as bordas das letras ficam limpas.
    const blob = await new Promise<Blob | null>((pronto) => imagem.toBlob(pronto, 'image/jpeg', 1))
    // Se a placa de vídeo cai no meio do desenho, a imagem sai toda preta.
    if (!blob || tela.getContext('webgl2')?.isContextLost()) throw new Error('O navegador não gerou a imagem')
    return new File([blob], nome, { type: blob.type })
  })
}

const novaImagem = (height: number) => Object.assign(document.createElement('canvas'), { width: LARGURA, height })

/**
 * Os textos ocupam mais altura do que cabe em 4:5, e um recorte cortaria o título ou o rodapé. Por isso a cena encolhe
 * um pouco, e só as margens laterais esticam até a borda. O único texto que chega a elas é o nome em pé da última
 * linguagem, que sai um pouco mais largo. O esticão cresce aos poucos a partir da divisa: as linhas que passam por ela
 * não fazem quina.
 */
function enquadrarNoFeed(story: HTMLCanvasElement): HTMLCanvasElement {
  const topo = AREA.topo - RESPIRO, altura = AREA.base + RESPIRO - topo, escala = ALTURA_DO_FEED / altura
  const miolo = LARGURA_UTIL * escala, margem = (LARGURA - miolo) / 2
  const esticao = (margem / escala / AREA.esquerda - 1) / AREA.esquerda
  /** De uma distância até a divisa, na imagem, para a mesma distância na cena. */
  const naCena = (x: number) => (Math.sqrt(1 + (4 * esticao * x) / escala) - 1) / (2 * esticao)

  const imagem = novaImagem(ALTURA_DO_FEED), ctx = imagem.getContext('2d')!
  for (let x = 0; x < margem; x++) {
    const longe = naCena(margem - x), perto = naCena(margem - x - 1), largura = longe - perto
    ctx.drawImage(story, AREA.esquerda - longe, topo, largura, altura, x, 0, 1, ALTURA_DO_FEED)
    ctx.drawImage(story, AREA.direita + perto, topo, largura, altura, LARGURA - 1 - x, 0, 1, ALTURA_DO_FEED)
  }
  ctx.drawImage(story, AREA.esquerda, topo, LARGURA_UTIL, altura, margem, 0, miolo, ALTURA_DO_FEED)
  return imagem
}
