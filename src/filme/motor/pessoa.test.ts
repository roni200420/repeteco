import { describe, expect, it } from 'vitest'
import type { Linguagem } from '@/dominio/tipos'
import { distancia, linearParaSrgb, type Rgb } from './cor'
import { lerPessoa } from './pessoa'

const LADO = 96
/** Uma foto feita de faixas verticais, da esquerda para a direita. */
function foto(...cores: [number, number, number][]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(LADO * LADO * 4)
  for (let i = 0; i < LADO * LADO; i++) {
    const cor = cores[Math.floor(((i % LADO) / LADO) * cores.length)]
    pixels.set([...cor, 255], i * 4)
  }
  return pixels
}
const LINGUAGENS: Linguagem[] = [{ nome: 'TypeScript', cor: '#3178c6', fatia: 0.6 }, { nome: 'Python', cor: '#3572a5', fatia: 0.4 }]

const luminancia = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const contraste = (a: Rgb, b: Rgb) => {
  const [clara, escura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (clara + 0.05) / (escura + 0.05)
}

const FOTOS: Record<string, Uint8ClampedArray> = {
  'retrato ao ar livre': foto([60, 110, 40], [214, 160, 130], [40, 60, 120], [20, 20, 24]),
  'preto e branco': foto([20, 20, 20], [128, 128, 128], [240, 240, 240]),
  'toda preta': foto([0, 0, 0]),
  'toda branca': foto([255, 255, 255]),
  'uma cor só': foto([250, 210, 0]),
  'cores de festa': foto([255, 0, 80], [0, 220, 255], [120, 255, 0], [140, 0, 255]),
}

describe('as cores de uma pessoa', () => {
  it.each(Object.entries(FOTOS))('%s: três lâmpadas diferentes e texto legível', (_, pixels) => {
    const { lampadas, fundo, sala, branco } = lerPessoa(pixels, LINGUAGENS)
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) expect(distancia(lampadas[a].matiz, lampadas[b].matiz)).toBeGreaterThan(20)
    expect(contraste(branco, fundo)).toBeGreaterThan(12)
    expect(contraste(branco, sala)).toBeGreaterThan(7)
    for (const cor of [fundo, sala, branco, ...lampadas.map((l) => l.cor)]) {
      for (const canal of cor) expect(linearParaSrgb(canal)).toSatisfy((c: number) => c > -0.01 && c < 1.01)
    }
  })

  it('a mesma foto dá sempre as mesmas cores', () => {
    const pixels = FOTOS['retrato ao ar livre']
    expect(lerPessoa(pixels, LINGUAGENS).lampadas).toEqual(lerPessoa(pixels, LINGUAGENS).lampadas)
  })

  it('sem cor na foto, quem ilumina são as linguagens', () => {
    const azul = lerPessoa(FOTOS['preto e branco'], LINGUAGENS)
    const laranja = lerPessoa(FOTOS['preto e branco'], [{ nome: 'Rust', cor: '#dea584', fatia: 1 }])
    expect(azul.lampadas.map((l) => l.matiz)).not.toEqual(laranja.lampadas.map((l) => l.matiz))
  })
})
