/** Devolve o próximo número sorteado, de 0 a quase 1. */
export type Sorteio = () => number

/** Cada parte da música tem o seu sorteio. O nome entra na semente: trocá-lo muda a música de todo mundo. */
type Parte = 'traits' | 'beat' | 'waves' | 'pad' | 'fx'

/** Sorteio que nasce do login (FNV-1a e mulberry32): a mesma pessoa tira sempre os mesmos números. */
export function semear(login: string, parte: Parte): Sorteio {
  const texto = `${login}/${parte}`
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  h ^= h >>> 16
  h = Math.imul(h, 2246822507)
  h ^= h >>> 13
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ruído branco, de -1 a 1. */
export const chiado = (sorteio: Sorteio) => sorteio() * 2 - 1
