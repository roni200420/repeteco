import type { Linguagem } from '@/dominio/tipos'
import { limitar, misturar } from '../tempo'
import {
  claridadeNatural, cromaMaximo, desvio, distancia, hexParaLinear, lchParaLinear, linearParaOklab, matizECroma,
  srgbParaLinear, tom, type Rgb,
} from './cor'

/** Tudo que ilumina o filme sai daqui: as três cores mais vivas da foto, transformadas em lâmpadas. */
export interface Lampada {
  matiz: number
  claridade: number
  cor: Rgb
  /** Tom de pele brilha como pele, não como semáforo. */
  pele: boolean
}

export interface Pessoa {
  lampadas: [Lampada, Lampada, Lampada]
  /** Posição da lâmpada de matiz mais escuro. É ela que dá a cor da sala. */
  escura: number
  fundo: Rgb
  sala: Rgb
  penumbra: Rgb
  branco: Rgb
  /** Quanto de cada lâmpada existe em cada canto da foto, e o brilho do lugar. */
  mapa: { dados: Float32Array; lado: number }
}

interface Ponto {
  claridade: number
  croma: number
  matiz: number
  peso: number
}

interface Achado {
  matiz: number
  claridade: number
  croma: number
  daFoto: boolean
}

const LADO = 96
const PRETO_E_BRANCO = 0.0011
const PELE = 42

export function lerPessoa(pixels: Uint8ClampedArray, linguagens: Linguagem[]): Pessoa {
  const pontos = lerPontos(pixels)
  const achados = acharCores(pontos, linguagens)
  const lampadas = achados.map(acender) as Pessoa['lampadas']
  const claridades = lampadas.map((l) => claridadeNatural(l.matiz))
  const escura = claridades.indexOf(Math.min(...claridades))
  const h = lampadas[escura].matiz
  const maisClara = lampadas.reduce((a, b) => (b.claridade > a.claridade ? b : a))
  return {
    lampadas, escura,
    fundo: tom(0.17, 0.62, h),
    sala: tom(0.3, 0.8, h),
    penumbra: tom(0.45, 0.92, h),
    branco: lchParaLinear(0.972, 0.018, maisClara.matiz),
    mapa: mapearLampadas(pontos, lampadas, escura),
  }
}

/** A foto chega reduzida a 96 × 96. */
function lerPontos(pixels: Uint8ClampedArray): Ponto[] {
  return Array.from({ length: LADO * LADO }, (_, i) => {
    const lab = linearParaOklab([0, 1, 2].map((k) => srgbParaLinear(pixels[i * 4 + k] / 255)) as Rgb)
    const { matiz, croma } = matizECroma(lab)
    const [claridade] = lab
    // Uma gravata viva pesa mais que uma parede cinza grande. Sombra e branco estourado não contam.
    const visivel = limitar((claridade - 0.12) / 0.2) * (1 - 0.75 * limitar((claridade - 0.93) / 0.06))
    return { claridade, croma, matiz, peso: Math.max(0, croma - 0.022) ** 1.25 * visivel }
  })
}

function acharCores(pontos: Ponto[], linguagens: Linguagem[]): Achado[] {
  const picos = picosDeMatiz(pontos)
  let achados: Achado[] = picos.slice(0, 3).map((matiz) => ({ matiz, daFoto: true, ...mediaPerto(pontos, matiz) }))
  const juntar = (matiz: number, croma: number, claridade = 0.65, daFoto = false) => {
    const h = (matiz + 360) % 360
    if (achados.length < 3 && !achados.some((a) => distancia(a.matiz, h) < 40)) achados.push({ matiz: h, croma, claridade, daFoto })
  }

  const tomLeve = achados.length < 3 ? corEscondida(pontos, achados) : null
  if (tomLeve !== null) juntar(tomLeve, 0.1, 0.7, true)
  // Foto em preto e branco: quem traz a cor são as linguagens.
  const vivacidade = pontos.reduce((s, p) => s + p.peso, 0) / pontos.length
  if (vivacidade < PRETO_E_BRANCO) achados = achados.filter((a) => a.croma > 0.05)
  for (const { cor, fatia } of linguagens) {
    const lab = linearParaOklab(hexParaLinear(cor))
    const { matiz, croma } = matizECroma(lab)
    if (croma > 0.06 && fatia > 0.02) juntar(matiz, croma, lab[0])
  }

  if (achados.length === 0) achados.push({ matiz: 255, croma: 0.16, claridade: 0.6, daFoto: false })
  const [{ matiz, croma }] = achados
  const lado = distancia(matiz, 60) < 60 ? -48 : 48
  juntar(matiz + lado, croma)
  juntar(matiz - lado, croma)
  juntar(matiz + 90, 0.1)
  juntar(matiz + 270, 0.1)
  return achados
}

/** Os matizes que mais pesam na foto, sem repetir vizinhos. */
function picosDeMatiz(pontos: Ponto[]): number[] {
  const faixas = new Float64Array(360)
  for (const p of pontos) faixas[Math.floor(p.matiz) % 360] += p.peso
  const suaves = faixas.map((_, i) => {
    let soma = 0
    for (let k = -36; k <= 36; k++) soma += faixas[(i + k + 360) % 360] * Math.exp(-(k * k) / 242)
    return soma
  })
  const picos: number[] = []
  while (picos.length < 4) {
    let melhor = -1
    suaves.forEach((valor, i) => {
      const topo = valor >= suaves[(i + 1) % 360] && valor >= suaves[(i + 359) % 360]
      if (topo && valor > (suaves[melhor] ?? 0) && !picos.some((p) => distancia(p, i) < 42)) melhor = i
    })
    if (melhor < 0 || (picos.length > 0 && suaves[melhor] < suaves[picos[0]] * 0.018)) break
    picos.push(melhor)
  }
  return picos
}

/** Como a cor aparece de verdade na foto: a claridade e a força médias dos pontos perto deste matiz. */
function mediaPerto(pontos: Ponto[], matiz: number, alcance = 26) {
  let peso = 0, claridade = 0, croma = 0
  for (const p of pontos) {
    const d = distancia(p.matiz, matiz)
    if (d > alcance) continue
    const k = p.peso * (1 - d / alcance)
    peso += k
    claridade += p.claridade * k
    croma += p.croma * k
  }
  return peso > 0 ? { claridade: claridade / peso, croma: croma / peso } : { claridade: 0.6, croma: 0.08 }
}

/** Um tom fraco, mas presente: a camisa azulada, a parede esverdeada. */
function corEscondida(pontos: Ponto[], achados: Achado[]): number | null {
  const faixas = new Float64Array(360)
  for (const p of pontos) {
    if (p.croma <= 0.008 || p.claridade <= 0.15 || achados.some((a) => distancia(a.matiz, p.matiz) < 55)) continue
    for (let k = -20; k <= 20; k++) faixas[(Math.floor(p.matiz) + k + 360) % 360] += p.croma * Math.exp(-(k * k) / 160)
  }
  const melhor = faixas.indexOf(Math.max(...faixas))
  return faixas[melhor] > pontos.length * 0.0009 ? melhor : null
}

/** Uma cor da foto vira luz: o mesmo matiz, mais intenso, sem passar do que a tela mostra. */
function acender({ matiz, claridade, croma, daFoto }: Achado, posicao: number): Lampada {
  const principal = posicao === 0
  const pele = !principal && daFoto && distancia(matiz, PELE) < 34 && croma < 0.115
  const h = pele ? matiz + limitar(desvio(matiz, 46), -14, 14) : matiz
  const l = pele ? 0.8 : limitar(misturar(claridadeNatural(matiz), Math.max(claridade, 0.6), 0.38), 0.56, 0.88)
  const vivo = pele ? limitar(croma * 1.45 + 0.03, 0.1, 0.14)
    : daFoto ? limitar(croma * (principal ? 1.75 : 1.9) + 0.035, 0.11, 0.3)
    // Cor emprestada das linguagens fica mais calma que as da foto.
    : limitar(croma * 1.2, 0.11, 0.2)
  return { matiz: h, pele, claridade: l, cor: lchParaLinear(l, Math.min(cromaMaximo(l, h) * 0.985, vivo), h) }
}

function mapearLampadas(pontos: Ponto[], lampadas: Lampada[], escura: number): Pessoa['mapa'] {
  const cru = new Float32Array(pontos.length * 4)
  pontos.forEach((p, i) => {
    const partes = lampadas.map((l) => Math.exp(-((distancia(p.matiz, l.matiz) / 34) ** 2)) * limitar((p.croma - 0.012) / 0.05))
    const soma = partes[0] + partes[1] + partes[2]
    const neutro = Math.max(0, 1 - soma), brilho = limitar((p.claridade - 0.5) / 0.4)
    partes.forEach((parte, k) => { cru[i * 4 + k] = parte / Math.max(1, soma) })
    // Cinza nunca fica cinza: o escuro vai para a lâmpada mais escura, o claro para a principal.
    cru[i * 4 + escura] += neutro * (1 - brilho)
    cru[i * 4] += neutro * brilho
    cru[i * 4 + 3] = limitar((p.claridade - 0.08) / 0.8)
  })
  const macio = desfocar(desfocar(cru, 1, 0), 0, 1)

  // Nenhuma das três some por causa do enquadramento, e a principal continua mandando.
  const desejado = [0.5, 0.32, 0.18]
  const ganho = desejado.map((quer, k) => {
    let media = 0
    for (let i = k; i < macio.length; i += 4) media += macio[i] / pontos.length
    return (quer / Math.max(media, 0.02)) ** 0.55
  })
  const lado = 64
  const dados = new Float32Array(lado * lado * 4)
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const de = (Math.floor(((y + 0.5) / lado) * LADO) * LADO + Math.floor(((x + 0.5) / lado) * LADO)) * 4
      const para = (y * lado + x) * 4
      const partes = ganho.map((g, k) => macio[de + k] * g)
      const soma = partes[0] + partes[1] + partes[2] + 1e-5
      partes.forEach((parte, k) => { dados[para + k] = parte / soma })
      dados[para + 3] = macio[de + 3]
    }
  }
  return { dados, lado }
}

function desfocar(fonte: Float32Array, dx: number, dy: number): Float32Array {
  const desvioPadrao = LADO * 0.07, raio = Math.ceil(desvioPadrao * 2.6)
  const saida = new Float32Array(fonte.length)
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      let pesos = 0
      const para = (y * LADO + x) * 4
      for (let i = -raio; i <= raio; i++) {
        const de = (limitar(y + dy * i, 0, LADO - 1) * LADO + limitar(x + dx * i, 0, LADO - 1)) * 4
        const peso = Math.exp(-(i * i) / (2 * desvioPadrao * desvioPadrao))
        pesos += peso
        for (let k = 0; k < 4; k++) saida[para + k] += fonte[de + k] * peso
      }
      for (let k = 0; k < 4; k++) saida[para + k] /= pesos
    }
  }
  return saida
}
