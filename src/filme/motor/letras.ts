import type { Alvo, Gpu, Textura } from './gpu'
import type { Rgb } from './cor'

export const FAMILIAS = {
  larga: 'Special Gothic Expanded One',
  estreita: 'Special Gothic Condensed One',
  texto: 'Special Gothic',
} as const
export type Familia = keyof typeof FAMILIAS

type Pincel = CanvasRenderingContext2D

export interface Estilo {
  familia: Familia
  tamanho: number
  /** Só a família de texto tem pesos. */
  peso?: number
  /** Espaço extra entre letras, em proporção ao tamanho. */
  espaco?: number
  /** Troca os pingos (i, ponto) por quadradinhos de contribuição acesos. */
  quadradinhos?: boolean
  alinhar?: 'esquerda' | 'centro' | 'direita'
  /** Distância entre linhas, em proporção ao tamanho. */
  entrelinha?: number
}
type SemTamanho = Omit<Estilo, 'tamanho'>

/** Letras vão no canal vermelho e quadradinhos no azul: a placa de vídeo escolhe a cor de cada um. */
const LETRA = '#f00', QUADRADINHO = '#00f'

/** Onde fica o pingo em cada fonte, em proporção ao tamanho da letra. */
const PINGOS = {
  larga: { i: { centro: 0.149, base: 0.575, lado: 0.172 }, ponto: { centro: 0.1425, lado: 0.176 } },
  estreita: { i: { centro: 0.097, base: 0.578, lado: 0.122 }, ponto: { centro: 0.0885, lado: 0.122 } },
} as const

/** Quem não tem a letra na fonte (nomes em japonês, por exemplo) cai na do sistema, em negrito para combinar. */
export const fonte = (familia: Familia, tamanho: number, peso = 400) =>
  `${familia === 'texto' ? peso : 800} ${tamanho}px "${FAMILIAS[familia]}", Arial, "Segoe UI", "Noto Sans", sans-serif`

/**
 * O canvas só desenha com fontes já carregadas. As regras @font-face estão em globals.css.
 * Se uma delas não vier, o filme sai com a letra do sistema que está na lista da família.
 */
export async function carregarFontes(): Promise<void> {
  const pedidos = (Object.keys(FAMILIAS) as Familia[]).map((f) => document.fonts.load(fonte(f, 20), 'aé0'))
  for (const pedido of await Promise.allSettled(pedidos)) if (pedido.status === 'rejected') console.warn('Fonte fora do ar', pedido.reason)
}

let medidor: Pincel | undefined
const paraMedir = () => (medidor ??= document.createElement('canvas').getContext('2d')!)

/** Árabe, hindi, tailandês e outras escritas ligam ou empilham as letras: só saem certas com a linha desenhada de uma vez. */
const LETRAS_SOLTAS = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}]*$/u

/** Posição de cada letra, já com o ajuste entre pares que a fonte pede. */
function compor(texto: string, { familia, tamanho, peso = 500, espaco = 0 }: Estilo) {
  const ctx = paraMedir()
  ctx.font = fonte(familia, tamanho, peso)
  if (!LETRAS_SOLTAS.test(texto)) return { letras: [{ letra: texto, x: 0 }], largura: ctx.measureText(texto).width }
  const caracteres = Array.from(texto)
  let antes = '', folga = 0
  const letras = caracteres.map((letra, i) => {
    // Na fonte larga o "r" encosta no "t", e a emenda aparece.
    if (familia === 'larga' && antes.endsWith('r') && letra === 't') folga += 0.035 * tamanho
    antes += letra
    // A letra começa onde o ajuste do par manda, não onde a anterior termina.
    return { letra, x: ctx.measureText(antes).width - ctx.measureText(letra).width + i * espaco * tamanho + folga }
  })
  const largura = ctx.measureText(texto).width + Math.max(0, caracteres.length - 1) * espaco * tamanho + folga
  return { letras, largura }
}

export const larguraDe = (texto: string, estilo: Estilo) => compor(texto, estilo).largura

/** Quanto a letra mais alta sobe acima da linha de base. Acentos e sinais de outras escritas passam da maiúscula. */
function topoDe(texto: string, { familia, tamanho, peso = 500 }: Estilo): number {
  const ctx = paraMedir()
  ctx.font = fonte(familia, tamanho, peso)
  return ctx.measureText(texto).actualBoundingBoxAscent
}

/** Maior tamanho em que o texto cabe na largura. */
export function caber(texto: string, largura: number, estilo: SemTamanho, maximo = Infinity): number {
  return Math.min(maximo, Math.floor((largura / larguraDe(texto, { ...estilo, tamanho: 100 })) * 100))
}

/** O corpo e o espaço entre as letras dos títulos, os mesmos em todas as cenas. */
export const LARGA = { familia: 'larga', espaco: -0.022, quadradinhos: true } as const
const ESTREITA = { familia: 'estreita', espaco: -0.012, quadradinhos: true } as const

/** Nomes saem na fonte larga enquanto couberem num tamanho digno dela. Depois disso, na estreita. */
export function estiloDoNome(linhas: string[], largura: number, minimo: number, maximo: number): Estilo {
  const tamanho = (estilo: SemTamanho) => Math.min(...linhas.map((l) => {
    const topo = topoDe(l, { ...estilo, tamanho: 100 }) / 100
    return caber(l, largura, estilo, Math.floor(maximo * Math.min(1, 0.95 / topo)))
  }))
  const naLarga = tamanho(LARGA)
  return naLarga >= minimo ? { ...LARGA, tamanho: naLarga } : { ...ESTREITA, tamanho: tamanho(ESTREITA) }
}

/** Quebra com o mínimo de linhas e as deixa parecidas: nenhuma palavra sobra sozinha no fim. */
export function quebrar(texto: string, largura: number, estilo: Estilo): string[] {
  const montar = (limite: number) => {
    const linhas: string[] = []
    let atual = ''
    // O espaço que não quebra (\u00a0) mantém "3 minutos" na mesma linha.
    for (const palavra of texto.split(' ')) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra
      if (atual && larguraDe(tentativa, estilo) > limite) {
        linhas.push(atual)
        atual = palavra
      } else atual = tentativa
    }
    return [...linhas, atual]
  }
  const minimo = montar(largura).length
  let baixo = largura * 0.4, alto = largura
  for (let i = 0; i < 14; i++) {
    const meio = (baixo + alto) / 2
    if (montar(meio).length <= minimo) alto = meio
    else baixo = meio
  }
  return montar(alto)
}

export function quadradinho(ctx: Pincel, x: number, y: number, lado: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, lado, lado, lado * 0.24)
  ctx.fill()
}

/** Escreve uma linha. y é a linha de base. Devolve a largura. */
export function escrever(ctx: Pincel, texto: string, x: number, y: number, estilo: Estilo): number {
  const { familia, tamanho, peso = 500, alinhar = 'esquerda' } = estilo
  const { letras, largura } = compor(texto, estilo)
  const x0 = alinhar === 'centro' ? x - largura / 2 : alinhar === 'direita' ? x - largura : x
  const pingos = estilo.quadradinhos && familia !== 'texto' ? PINGOS[familia] : null
  ctx.font = fonte(familia, tamanho, peso)
  ctx.textBaseline = 'alphabetic'
  for (const { letra, x: dx } of letras) {
    ctx.fillStyle = LETRA
    if (pingos && letra === '.') {
      const lado = pingos.ponto.lado * tamanho
      ctx.fillStyle = QUADRADINHO
      quadradinho(ctx, x0 + dx + pingos.ponto.centro * tamanho - lado / 2, y - lado, lado)
    } else if (pingos && letra === 'i') {
      const lado = pingos.i.lado * tamanho
      ctx.fillText('ı', x0 + dx, y)
      ctx.fillStyle = QUADRADINHO
      quadradinho(ctx, x0 + dx + pingos.i.centro * tamanho - lado / 2, y - pingos.i.base * tamanho - lado, lado)
    } else ctx.fillText(letra, x0 + dx, y)
  }
  return largura
}

/** Quanto a tinta sobe e desce a partir da linha de base em cada coluna, com a letra em 50 pixels. */
function silhueta(texto: string, estilo: Estilo) {
  const tela = document.createElement('canvas'), base = 80, miudo = { ...estilo, tamanho: 50 }
  tela.width = Math.ceil(larguraDe(texto, miudo))
  tela.height = 120
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  escrever(ctx, texto, 0, base, miudo)
  const { data, width, height } = ctx.getImageData(0, 0, tela.width, tela.height)
  return Array.from({ length: width }, (_, x) => {
    let sobe = -Infinity, desce = -Infinity
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] < 64) continue
      sobe = Math.max(sobe, base - y)
      desce = y + 1 - base
    }
    return { sobe, desce }
  })
}

/**
 * Menor distância entre duas linhas de base, em proporção ao tamanho, em que nada encosta: nem a perna do "g" no "l"
 * de baixo, nem um acento, nem as letras altas de outras escritas.
 */
export function distanciaEntre(cima: string, baixo: string, estilo: Estilo): number {
  const VIZINHAS = 4, FOLGA = 3.5
  const deCima = silhueta(cima, estilo), deBaixo = silhueta(baixo, estilo)
  const encontros = deCima.map(({ desce }, x) =>
    desce + Math.max(-Infinity, ...deBaixo.slice(Math.max(0, x - VIZINHAS), x + VIZINHAS + 1).map(({ sobe }) => sobe)))
  return (Math.max(0, ...encontros) + FOLGA) / 50
}

/** O sinal de repetição da partitura: dois pontos, barra fina, barra grossa. Os pontos são contribuições. */
export function desenharMarca(ctx: Pincel, x: number, y: number, altura: number): number {
  const lado = altura * 0.215, vao = altura * 0.13, fina = altura * 0.075, grossa = altura * 0.2
  ctx.fillStyle = QUADRADINHO
  quadradinho(ctx, x, y + altura * 0.5 - lado * 1.32, lado)
  quadradinho(ctx, x, y + altura * 0.5 + lado * 0.32, lado)
  ctx.fillStyle = LETRA
  ctx.fillRect(x + lado + vao, y, fina, altura)
  ctx.fillRect(x + lado + vao + fina + vao, y, grossa, altura)
  return lado + vao + fina + vao + grossa
}

export interface Rotulo {
  textura: Textura
  /** O mesmo desenho desfocado, para a sombra. */
  sombra: Textura
  margem: number
  /** Distância do topo até a primeira linha de base. */
  base: number
  /** Largura do texto mais largo, sem a margem. */
  largura: number
}

interface ComoPintar {
  cor: Rgb
  corDoQuadradinho?: Rgb
  opacidade?: number
  sombra?: number
  corDaSombra?: Rgb
  deslocarSombra?: [number, number]
  /** Só aparece dentro deste retângulo do palco: esquerda, topo, direita, base. */
  janela?: [number, number, number, number]
  /** Gira em torno do começo da linha de base, em radianos. */
  girar?: number
  /** Quanto do texto já foi revelado da esquerda para a direita, de 0 a 1. */
  revelado?: number
}

export type Letras = ReturnType<typeof criarLetras>

/** O canvas desenha as letras uma vez; a placa de vídeo coloca no lugar, na cor e na luz da cena. */
export function criarLetras(gpu: Gpu) {
  const { gl } = gpu
  const guardados = new Map<string, Rotulo>()
  const borrar = gpu.programa('letras-sombra', `
uniform sampler2D fonte;
uniform vec2 direcaoDoBorrao;
uniform float raio;
uniform bool primeira;
out vec4 saida;
void main() {
  float soma = 0., pesos = 0.;
  for (int i = -14; i <= 14; i++) {
    float peso = exp(-float(i * i) / 72.);
    vec4 m = texture(fonte, uvDoAlvo() + direcaoDoBorrao / uAlvo * float(i) * raio / 6.);
    soma += (primeira ? max(m.r, m.b) : m.r) * peso;
    pesos += peso;
  }
  saida = vec4(soma / pesos, 0., 0., 1.);
}`)
  const tinta = gpu.programa('letras', `
in vec2 vUv;
in vec2 vPalco;
uniform sampler2D letras, sombraMacia;
uniform vec3 cor, corDoQuadradinho, corDaSombra;
uniform vec4 janela;
uniform vec2 deslocarSombra;
uniform float opacidade, sombra, revelado;
out vec4 saida;
void main() {
  vec4 m = texture(letras, vUv);
  float aparece = revelado >= 1. ? 1. : smoothstep(revelado * 1.12, revelado * 1.12 - .12, vUv.x);
  float dentro = step(janela.x, vPalco.x) * step(janela.y, vPalco.y) * step(vPalco.x, janela.z) * step(vPalco.y, janela.w);
  float a = max(m.r, m.b), A = a * opacidade * aparece * dentro;
  // A sombra passa um pouco da janela, para não acabar numa linha reta.
  float s = min(texture(sombraMacia, vUv - deslocarSombra).r * sombra * opacidade * aparece, 1.) * smoothstep(janela.w + 34., janela.w, vPalco.y);
  saida = vec4(mix(cor, corDoQuadradinho, m.b / max(a, 1e-4)) * A + corDaSombra * s * (1. - A), A + s * (1. - A));
}`, `
uniform vec4 retangulo;
uniform vec2 eixo;
uniform float girar;
out vec2 vUv;
out vec2 vPalco;
void main() {
  vUv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 d = retangulo.xy + vUv * retangulo.zw - eixo;
  float c = cos(girar), s = sin(girar);
  vPalco = eixo + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  gl_Position = vec4(vPalco.x / 540. - 1., 1. - vPalco.y / 960., 0., 1.);
}`)

  /** Qualquer desenho feito com as cores de letra e quadradinho. */
  function desenho(chave: string, largura: number, altura: number, desenhar: (ctx: Pincel) => void, base = 0): Rotulo {
    const pronto = guardados.get(chave)
    if (pronto) return pronto
    const MACIEZ = 14, margem = 40
    const tela = document.createElement('canvas')
    tela.width = Math.ceil(largura) + margem * 2
    tela.height = Math.ceil(altura) + margem * 2
    const ctx = tela.getContext('2d')!
    ctx.globalCompositeOperation = 'lighter'
    ctx.translate(margem, margem)
    desenhar(ctx)
    const textura = gpu.textura(tela, { reducoes: true, premultiplicada: true })
    const metade: [number, number] = [Math.ceil(tela.width / 2), Math.ceil(tela.height / 2)]
    const rascunho = gpu.alvo(...metade, { formato: 'rgba8' }), sombra = gpu.alvo(...metade, { formato: 'rgba8' })
    gpu.pintar(borrar, rascunho, { fonte: textura, direcaoDoBorrao: [1, 0], raio: MACIEZ / 2, primeira: true })
    gpu.pintar(borrar, sombra, { fonte: rascunho, direcaoDoBorrao: [0, 1], raio: MACIEZ / 2, primeira: false })
    rascunho.apagar()
    const rotulo = { textura, sombra, margem, base, largura }
    guardados.set(chave, rotulo)
    return rotulo
  }

  return {
    desenho,
    texto(linhas: string | string[], estilo: Estilo): Rotulo {
      const lista = [linhas].flat()
      const { tamanho, entrelinha = 1, alinhar } = estilo
      const largura = Math.max(...lista.map((l) => larguraDe(l, estilo)))
      const base = Math.max(tamanho * 0.8, topoDe(lista[0], estilo)), passo = entrelinha * tamanho
      const x = alinhar === 'centro' ? largura / 2 : alinhar === 'direita' ? largura : 0
      const altura = base + passo * (lista.length - 1) + tamanho * 0.26
      return desenho(JSON.stringify([lista, estilo]), largura, altura, (ctx) => {
        lista.forEach((linha, i) => escrever(ctx, linha, x, base + i * passo, estilo))
      }, base)
    },
    /** Coloca o rótulo com a primeira linha de base em (x, y) do palco. */
    pintar(rotulo: Rotulo, destino: Alvo, x: number, y: number, como: ComoPintar) {
      const { textura, sombra, margem, base } = rotulo
      const [dx, dy] = como.deslocarSombra ?? [0, 6]
      destino.ligar()
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gpu.usar(tinta, {
        letras: textura, sombraMacia: sombra,
        retangulo: [x - margem, y - base - margem, textura.largura, textura.altura], eixo: [x, y], girar: como.girar ?? 0,
        cor: como.cor, corDoQuadradinho: como.corDoQuadradinho ?? como.cor, corDaSombra: como.corDaSombra ?? [0, 0, 0],
        opacidade: como.opacidade ?? 1, sombra: como.sombra ?? 0, revelado: como.revelado ?? 1,
        deslocarSombra: [dx / textura.largura, dy / textura.altura],
        janela: como.janela ?? [-1e4, -1e4, 1e4, 1e4],
      })
      gpu.cartoes(1)
      gl.disable(gl.BLEND)
    },
  }
}
