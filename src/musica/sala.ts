import type { Fita } from './fita'
import { respirar } from './respirar'
import { TAXA, VOLTA, amostras, type Estereo, type Onda } from './som'

/** Muito abaixo do que se ouve. Sem ele os filtros caem em números tão pequenos que o processador fica lento. */
const QUASE_NADA = 1e-15
/** Amostras entre um respiro e outro. */
const FATIA = 1 << 16

/** Coeficiente do filtro mais simples que existe, de um polo só. */
const polo = (corte: number, taxa: number) => 1 - Math.exp((-VOLTA * corte) / taxa)

/** Eco que pula de um lado para o outro e escurece a cada volta. Soma-se ao que já está na trilha. */
export async function ecoar([esquerda, direita]: Estereo, intervalo: number, volume: number, retorno: number) {
  const atraso = amostras(intervalo), ida = new Float32Array(atraso), volta = new Float32Array(atraso)
  const kGraves = polo(380, TAXA), kEco = polo(3000, TAXA)
  let graves = 0, eco = 0
  for (let i = 0, k = 0; i < esquerda.length;) {
    await respirar()
    for (const fim = Math.min(esquerda.length, i + FATIA); i < fim; i++) {
      const x = (esquerda[i] + direita[i]) * 0.5 + QUASE_NADA, e = ida[k], d = volta[k]
      graves += kGraves * (x - graves)
      eco += kEco * (x - graves + retorno * d - eco)
      ida[k] = eco
      volta[k] = e
      esquerda[i] += e * volume
      direita[i] += d * volume
      if (++k === atraso) k = 0
    }
  }
}

/** Manda um pouco da frente para a sala e devolve à frente a sala e o ritmo, que dali em diante são uma coisa só. */
export async function abrirSala({ frente, ritmo, sala }: Fita) {
  await emFatias(sala, (x, c, de, ate) => {
    const f = frente[c]
    for (let i = de; i < ate; i++) x[i] += f[i] * 0.3
  })
  await reverberar(sala, 1.9)
  await emFatias(frente, (x, c, de, ate) => {
    const s = sala[c], r = ritmo[c]
    for (let i = de; i < ate; i++) x[i] += s[i] + r[i]
  })
}

/** Percorre os dois lados aos pedaços, com um respiro entre um e outro. */
async function emFatias(canais: Estereo, fazer: (x: Onda, c: number, de: number, ate: number) => void) {
  for (const [c, x] of canais.entries()) {
    for (let de = 0; de < x.length; de += FATIA) {
      await respirar()
      fazer(x, c, de, Math.min(x.length, de + FATIA))
    }
  }
}

/** Atrasos da sala, em amostras. Nenhum é múltiplo de outro: ecos que coincidem soam metálicos. */
const ATRASOS = [831, 923, 1063, 1171, 1289, 1399, 1531, 1685]
/** Atrasos que espalham a entrada de cada lado, para um estalo não voltar como uma fila de estalos. */
const DIFUSORES = [[121, 393], [142, 355]]
/** Um bloco nunca passa da linha mais curta, senão leria o que ainda não escreveu. */
const BLOCO = 512
/** 1 ÷ √8: misturar as oito linhas não muda o volume. */
const MISTURA = 0.35355339

interface Linha {
  memoria: Onda
  posicao: number
  graves: number
  /** Quanto sobra a cada volta. */
  ganho: number
  lida: Onda
  escrita: Onda
}

/**
 * Uma sala grande: oito linhas de atraso que alimentam umas às outras e perdem agudos a cada volta.
 * Trabalha com metade da taxa, o que ninguém ouve em um som tão escuro e reduz a conta à metade.
 */
async function reverberar(sala: Estereo, segundos: number) {
  const taxa = TAXA / 2, total = sala[0].length >> 1
  const entrada: Onda[] = []
  for (const [c, x] of sala.entries()) {
    await respirar()
    const y = reduzir(x, total, taxa)
    for (const atraso of DIFUSORES[c]) {
      await respirar()
      difundir(y, atraso)
    }
    entrada.push(y)
  }

  const linhas = ATRASOS.map((atraso): Linha => ({
    memoria: new Float32Array(atraso),
    posicao: 0,
    graves: 0,
    ganho: 10 ** ((-3 * atraso) / (taxa * segundos)),
    lida: new Float32Array(BLOCO),
    escrita: new Float32Array(BLOCO),
  }))
  const abafar = polo(4200, taxa)
  for (let de = 0; de < total; de += BLOCO) {
    await respirar()
    const n = Math.min(BLOCO, total - de)
    for (const linha of linhas) ler(linha, n, abafar)
    cruzar(linhas, entrada[0].subarray(de, de + n), entrada[1].subarray(de, de + n))
    for (const linha of linhas) escrever(linha, n)
  }
  for (const [c, x] of sala.entries()) {
    await respirar()
    ampliar(entrada[c], x)
  }
}

/** Metade da taxa, sem os graves que deixariam a sala embolada. */
function reduzir(x: Onda, total: number, taxa: number): Onda {
  const y = new Float32Array(total), k = polo(260, taxa)
  let graves = 0
  for (let i = 0; i < total; i++) {
    const v = (x[2 * i] + x[2 * i + 1]) * 0.5 + QUASE_NADA
    graves += k * (v - graves)
    y[i] = v - graves
  }
  return y
}

/** De volta à taxa inteira: a amostra que falta é a média das vizinhas. */
function ampliar(y: Onda, x: Onda) {
  for (let i = 0; i < y.length; i++) {
    const v = y[i]
    x[2 * i] = v
    x[2 * i + 1] = (v + (i + 1 < y.length ? y[i + 1] : 0)) * 0.5
  }
}

function difundir(x: Onda, atraso: number) {
  const memoria = new Float32Array(atraso)
  for (let i = 0, k = 0; i < x.length; i++) {
    const antigo = memoria[k], v = x[i] + 0.62 * antigo
    memoria[k] = v
    x[i] = antigo - 0.62 * v
    if (++k === atraso) k = 0
  }
}

/** Lê o próximo bloco da linha, sem os agudos que as paredes absorvem e mais baixo do que entrou. */
function ler(linha: Linha, n: number, abafar: number) {
  const { memoria, posicao, lida, ganho } = linha, ateOFim = Math.min(n, memoria.length - posicao)
  lida.set(memoria.subarray(posicao, posicao + ateOFim))
  if (ateOFim < n) lida.set(memoria.subarray(0, n - ateOFim), ateOFim)
  let graves = linha.graves
  for (let i = 0; i < n; i++) {
    graves += abafar * (lida[i] - graves)
    lida[i] = graves * ganho
  }
  linha.graves = graves
}

/** Guarda o bloco no lugar do que acabou de ser lido. */
function escrever(linha: Linha, n: number) {
  const { memoria, posicao, escrita } = linha, ateOFim = Math.min(n, memoria.length - posicao)
  memoria.set(escrita.subarray(0, ateOFim), posicao)
  if (ateOFim < n) memoria.set(escrita.subarray(ateOFim, n))
  linha.posicao = (posicao + n) % memoria.length
}

/** Cada linha recebe um pouco de todas as outras: a matriz de Hadamard, em três passos de somas e diferenças. */
function cruzar(linhas: Linha[], esquerda: Onda, direita: Onda) {
  const [y0, y1, y2, y3, y4, y5, y6, y7] = linhas.map((linha) => linha.lida)
  const [w0, w1, w2, w3, w4, w5, w6, w7] = linhas.map((linha) => linha.escrita)
  for (let i = 0; i < esquerda.length; i++) {
    const p0 = y0[i], p1 = y1[i], p2 = y2[i], p3 = y3[i], p4 = y4[i], p5 = y5[i], p6 = y6[i], p7 = y7[i]
    const a0 = p0 + p1, a1 = p0 - p1, a2 = p2 + p3, a3 = p2 - p3, a4 = p4 + p5, a5 = p4 - p5, a6 = p6 + p7, a7 = p6 - p7
    const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7
    const e = esquerda[i] * 0.5, d = direita[i] * 0.5
    w0[i] = e + (b0 + b4) * MISTURA
    w1[i] = d + (b1 + b5) * MISTURA
    w2[i] = e + (b2 + b6) * MISTURA
    w3[i] = d + (b3 + b7) * MISTURA
    w4[i] = e + (b0 - b4) * MISTURA
    w5[i] = d + (b1 - b5) * MISTURA
    w6[i] = e + (b2 - b6) * MISTURA
    w7[i] = d + (b3 - b7) * MISTURA
    esquerda[i] = (p0 - p2 + p4 - p6) * 0.5
    direita[i] = (p1 - p3 + p5 - p7) * 0.5
  }
}
