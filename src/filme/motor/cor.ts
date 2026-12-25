/**
 * Contas de cor em OKLab, onde clarear e misturar não suja a cor. Todo RGB aqui é linear.
 * As matrizes são de Björn Ottosson (MIT, ver public/licencas).
 */
export type Rgb = [number, number, number]

const limitar = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
const RADIANO = Math.PI / 180

export const srgbParaLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const linearParaSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

export function linearParaOklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export function oklabParaLinear([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** Claridade de 0 a 1, croma e matiz em graus. */
export const lchParaLinear = (l: number, c: number, h: number): Rgb =>
  oklabParaLinear([l, c * Math.cos(h * RADIANO), c * Math.sin(h * RADIANO)]).map((v) => limitar(v)) as Rgb

export function matizECroma([, a, b]: Rgb): { matiz: number; croma: number } {
  return { matiz: (Math.atan2(b, a) / RADIANO + 360) % 360, croma: Math.hypot(a, b) }
}

/** A cor mais viva que a tela consegue mostrar nessa claridade e nesse matiz. */
export function cromaMaximo(l: number, h: number): number {
  let baixo = 0, alto = 0.4
  for (let i = 0; i < 18; i++) {
    const c = (baixo + alto) / 2
    const cabe = oklabParaLinear([l, c * Math.cos(h * RADIANO), c * Math.sin(h * RADIANO)])
      .every((v) => v >= -0.0006 && v <= 1.0006)
    if (cabe) baixo = c
    else alto = c
  }
  return baixo
}

const claridades = new Map<number, number>()
/** Claridade em que o matiz fica mais vivo: alta no amarelo, baixa no azul. */
export function claridadeNatural(matiz: number): number {
  const h = Math.round(((matiz % 360) + 360) % 360)
  let melhor = claridades.get(h)
  if (melhor === undefined) {
    let croma = 0
    melhor = 0.6
    for (let l = 0.35; l < 0.98; l += 0.01) {
      const c = cromaMaximo(l, h)
      if (c > croma) [melhor, croma] = [l, c]
    }
    claridades.set(h, melhor)
  }
  return melhor
}

/** Croma como fração do que a tela mostra: nunca estoura nem vira cinza por acidente. */
export const tom = (l: number, fracao: number, h: number): Rgb => lchParaLinear(l, cromaMaximo(l, h) * fracao, h)

/** Diferença entre dois matizes, de 0 a 180 graus. */
export const distancia = (a: number, b: number) => Math.abs(desvio(a, b))
/** De quanto girar a partir de `a` para chegar em `b`, pelo lado mais curto. */
export const desvio = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

export const hexParaLinear = (hex: string): Rgb =>
  [1, 3, 5].map((i) => srgbParaLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Rgb

export const css = (cor: Rgb, opacidade = 1) =>
  `rgb(${cor.map((c) => Math.round(linearParaSrgb(limitar(c)) * 255)).join(' ')} / ${opacidade})`
