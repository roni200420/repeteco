export type Vetor = [number, number, number]

const menos = (a: Vetor, b: Vetor): Vetor => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const escalar = (a: Vetor, b: Vetor) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unitario = (a: Vetor): Vetor => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}
const vetorial = (a: Vetor, b: Vetor): Vetor => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
export const entre = (a: Vetor, b: Vetor, k: number): Vetor =>
  [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

export interface Camera {
  posicao: Vetor
  direita: Vetor
  cima: Vetor
  frente: Vetor
  /** Distância focal em pixels do palco: um objeto a essa distância aparece no tamanho dele. */
  foco: number
  /** Matriz de projeção, coluna por coluna. */
  projecao: number[]
}

/** Câmera de mão esquerda, y para cima, z para longe de quem olha. */
export function criarCamera(posicao: Vetor, alvo: Vetor, foco: number, inclinacao = 0): Camera {
  const PERTO = 0.3, LONGE = 400
  const frente = unitario(menos(alvo, posicao))
  const d = unitario(vetorial([0, 1, 0], frente)), c = vetorial(frente, d)
  const co = Math.cos(inclinacao), se = Math.sin(inclinacao)
  const direita: Vetor = [d[0] * co + c[0] * se, d[1] * co + c[1] * se, d[2] * co + c[2] * se]
  const cima: Vetor = [c[0] * co - d[0] * se, c[1] * co - d[1] * se, c[2] * co - d[2] * se]

  const sx = (2 * foco) / 1080, sy = (2 * foco) / 1920
  const a = (LONGE + PERTO) / (LONGE - PERTO), b = (-2 * LONGE * PERTO) / (LONGE - PERTO)
  const tz = -escalar(frente, posicao)
  const eixo = (i: number) => [direita[i] * sx, cima[i] * sy, frente[i] * a, frente[i]]
  return {
    posicao, direita, cima, frente, foco,
    projecao: [
      ...eixo(0), ...eixo(1), ...eixo(2),
      -escalar(direita, posicao) * sx, -escalar(cima, posicao) * sy, tz * a + b, tz,
    ],
  }
}

/** Giro de um objeto: primeiro em torno do eixo vertical, depois do horizontal, depois do próprio eixo. */
export function giro(y: number, x: number, z = 0): number[] {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(y), Math.sin(y), Math.cos(x), Math.sin(x), Math.cos(z), Math.sin(z)]
  return [
    cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,
    -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,
    sy * cx, -sx, cy * cx,
  ]
}
