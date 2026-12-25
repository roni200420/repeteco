import { MARCA } from '@/dominio/marca'
import { desenharMarca, escrever, larguraDe, type Estilo, type Letras } from '../motor/letras'

const LETRA: Estilo = { familia: 'larga', tamanho: 50 }

/** O sinal de repetição e o nome, como aparecem na capa e na contracapa. A linha de base fica 46 abaixo do topo. */
export function desenharAssinatura(letras: Letras) {
  const altura = 44, vao = 20
  return letras.desenho('assinatura', altura * 0.75 + vao + larguraDe(MARCA, LETRA), 64, (ctx) => {
    escrever(ctx, MARCA, desenharMarca(ctx, 0, 6, altura) + vao, 46, LETRA)
  }, 46)
}
