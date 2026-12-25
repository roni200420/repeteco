import type { Linguagem } from '@/dominio/tipos'
import { css } from './motor/cor'
import { papeis } from './motor/luz'
import { lerPessoa } from './motor/pessoa'

/** As cores do filme, prontas para o CSS da página e para a prévia do link. */
export interface Cores {
  fundo: string
  sala: string
  penumbra: string
  branco: string
  fogo: string
}

/** `pixels` é a foto reduzida a 96 × 96, em RGBA. */
export function coresDaPessoa(pixels: Uint8ClampedArray, linguagens: Linguagem[]): Cores {
  const pessoa = lerPessoa(pixels, linguagens)
  const { fogo } = papeis(pessoa)
  return {
    fundo: css(pessoa.fundo),
    sala: css(pessoa.sala),
    penumbra: css(pessoa.penumbra),
    branco: css(pessoa.branco),
    fogo: css(pessoa.lampadas[fogo].cor),
  }
}
