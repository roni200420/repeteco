import { percursoDoAno } from '@/dominio/percurso'
import { SEGUNDOS_POR_COMPASSO, totalDeCompassos } from '@/dominio/roteiro'
import type { AnoDeCodigo, CenaNoTempo, IdDeCena } from '@/dominio/tipos'
import { ACORDES, sortearEstilo, type Estilo, type Grau } from './estilo'
import { escreverMelodia, medirVazio, type Nota } from './melodia'

/** O tempo da música é contado em passos: uma semicolcheia, desde o começo do filme. */
export const SEGUNDOS_POR_PASSO = SEGUNDOS_POR_COMPASSO / 16

/** Como uma cena soa: a energia, o volume de cada parte e o filtro da cama de acordes, do começo ao fim dela. */
interface Clima {
  energia: number
  bumbo: number
  palma: number
  chimbal: number
  aberto: number
  ganza: number
  conga: number
  baixo: number
  cama: number
  /** A quinta voz dos acordes. */
  agudo: number
  piano: number
  vinil: number
  /** Corte, em hertz. */
  filtro: [de: number, ate: number]
}

const CLIMAS: Record<IdDeCena, Clima> = {
  capa: {
    energia: 0.3, bumbo: 0.9, palma: 0, chimbal: 0.6, aberto: 0.5, ganza: 0, conga: 0,
    baixo: 0.8, cama: 0.9, agudo: 0, piano: 0.8, vinil: 0.05, filtro: [500, 3400],
  },
  total: {
    energia: 0.7, bumbo: 1, palma: 0.9, chimbal: 0.6, aberto: 0.6, ganza: 0, conga: 0,
    baixo: 1, cama: 0.9, agudo: 0, piano: 0.8, vinil: 0.006, filtro: [2200, 3000],
  },
  ano: {
    energia: 0.6, bumbo: 0.9, palma: 0.7, chimbal: 0.5, aberto: 0.5, ganza: 0.3, conga: 0,
    baixo: 0.9, cama: 0.7, agudo: 0, piano: 0.3, vinil: 0.006, filtro: [1300, 3200],
  },
  meses: {
    energia: 0.8, bumbo: 1, palma: 1, chimbal: 0.7, aberto: 0.8, ganza: 0.3, conga: 0.3,
    baixo: 1, cama: 0.9, agudo: 0.4, piano: 0.8, vinil: 0.006, filtro: [3000, 4200],
  },
  hit: {
    energia: 1, bumbo: 1, palma: 1, chimbal: 0.8, aberto: 1, ganza: 0.5, conga: 0.4,
    baixo: 1, cama: 1, agudo: 0.8, piano: 0.7, vinil: 0.006, filtro: [4200, 5600],
  },
  repeat: {
    energia: 0.35, bumbo: 0, palma: 0, chimbal: 0, aberto: 0, ganza: 0.4, conga: 0,
    baixo: 0.6, cama: 0.9, agudo: 0.4, piano: 0.5, vinil: 0.045, filtro: [1000, 2600],
  },
  genero: {
    energia: 0.85, bumbo: 1, palma: 0.9, chimbal: 0.7, aberto: 0.8, ganza: 0.6, conga: 1,
    baixo: 1, cama: 0.8, agudo: 0, piano: 1, vinil: 0.006, filtro: [2600, 3600],
  },
  artista: {
    energia: 1, bumbo: 1, palma: 1, chimbal: 0.8, aberto: 1, ganza: 0.6, conga: 0.5,
    baixo: 1, cama: 1, agudo: 1, piano: 0.8, vinil: 0.006, filtro: [4500, 6200],
  },
  contracapa: {
    energia: 0.9, bumbo: 1, palma: 1, chimbal: 0.7, aberto: 0.8, ganza: 0.4, conga: 0,
    baixo: 1, cama: 1, agudo: 0.9, piano: 0.9, vinil: 0.02, filtro: [4500, 5500],
  },
}

/**
 * Para onde a música vai no fim do compasso: segue na mesma cena, sobe para uma mais forte, explode em uma das maiores
 * (ou na volta da pausa), fecha para a pausa ou chega ao acorde final.
 */
type Passagem = 'segue' | 'sobe' | 'explode' | 'fecha' | 'final'

export interface Compasso {
  cena: CenaNoTempo
  clima: Clima
  /** Posição dentro da cena, a partir de 0. */
  posicao: number
  passo: number
  /** Semicolcheia em que a batida entra. No ano ela espera a primeira semana, que pode vir só no segundo compasso. */
  entrada: number
  passagem: Passagem
}

interface Acorde {
  passo: number
  duracao: number
  baixo: number
  /** Da mais grave à mais aguda. */
  vozes: number[]
}

interface NotaDoBaixo {
  passo: number
  duracao: number
  midi: number
  volume: number
  /** Quanto o filtro abre, de 0 a 1. */
  abertura: number
  /** Segundos até a nota cair a um terço. Sem isto ela não cai. */
  queda?: number
}

interface Batida {
  passo: number
  forca: number
}

/** A música inteira no papel, antes de existir qualquer som. */
export interface Partitura {
  login: string
  estilo: Estilo
  /** De 0, para um ano cheio, a 1, para um ano quase sem dias. */
  vazio: number
  /** Todos menos o do acorde final e o que sobra para ele soar. */
  compassos: Compasso[]
  acordes: Acorde[]
  melodia: Nota[]
  baixo: NotaDoBaixo[]
  bumbos: Batida[]
  palmas: Batida[]
  /** O começo de cada cena. */
  impactos: Batida[]
  /** Passo do acorde final. */
  final: number
  /** Duração de tudo. */
  passos: number
}

export function escreverPartitura(ano: AnoDeCodigo, cenas: CenaNoTempo[]): Partitura {
  // Para o GitHub, maiúscula e minúscula são o mesmo login. Para o sorteio, não seriam.
  const login = ano.login.toLowerCase(), estilo = sortearEstilo(login), vazio = medirVazio(ano)
  const compassos = dividirEmCompassos(cenas, percursoDoAno(ano).partida)
  const final = compassos.length * 16, passos = totalDeCompassos(cenas) * 16
  const acordes = harmonizar(estilo, final, passos)
  return {
    login, estilo, vazio, compassos, acordes, final, passos,
    // A melodia canta uma oitava acima dos acordes.
    melodia: escreverMelodia(ano, cenas, estilo.tonica + 12, vazio),
    baixo: [
      ...compassos.flatMap((c) => baixoDoCompasso(c, estilo.linhaDeBaixo, acordes)),
      { passo: final, duracao: passos - final - 1, midi: acordeEm(acordes, final).baixo, volume: 1, abertura: 2 / 3, queda: 1.1 },
    ],
    // Antes de uma subida o último tempo fica vazio, para a batida seguinte cair com peso.
    bumbos: [...marcar(compassos, 'bumbo', (c) => (cresce(c) ? [0, 4, 8] : [0, 4, 8, 12])), { passo: final, forca: 1 }],
    palmas: [
      ...marcar(compassos, 'palma', ({ cena, posicao }) => (cena.id === 'ano' && posicao === 0 ? [] : [4, 12])),
      { passo: final, forca: 1 },
    ],
    impactos: [
      ...cenas.slice(1).map(({ id, inicio }) => ({ passo: inicio * 16, forca: CLIMAS[id].energia })),
      { passo: final, forca: 0.9 },
    ],
  }
}

/** Segundo em que o passo soa. As semicolcheias ímpares chegam um pouco tarde: é o suingue. */
export const instante = ({ suingue }: Estilo, passo: number) =>
  passo * SEGUNDOS_POR_PASSO + (passo % 2 ? suingue * SEGUNDOS_POR_PASSO : 0)

export const acordeEm = (acordes: Acorde[], passo: number) =>
  acordes.reduce((atual, acorde) => (acorde.passo <= passo ? acorde : atual))

/** O que vem depois do compasso é mais forte do que ele. */
export const cresce = ({ passagem }: Compasso) => passagem === 'sobe' || passagem === 'explode' || passagem === 'final'

function dividirEmCompassos(cenas: CenaNoTempo[], partida: number): Compasso[] {
  const lugares = cenas.flatMap((cena) => Array.from({ length: cena.compassos }, (_, posicao) => ({ cena, posicao })))
  // O último compasso da última cena é do acorde final, que toca sozinho.
  lugares.pop()
  return lugares.map(({ cena, posicao }, i) => ({
    cena,
    posicao,
    clima: CLIMAS[cena.id],
    passo: i * 16,
    entrada: cena.id === 'ano' ? partida - posicao * 16 : 0,
    passagem: passagemPara(cena, lugares[i + 1]?.cena),
  }))
}

function passagemPara(atual: CenaNoTempo, seguinte: CenaNoTempo | undefined): Passagem {
  if (!seguinte) return 'final'
  if (seguinte === atual) return 'segue'
  const { energia } = CLIMAS[seguinte.id]
  if (energia < 0.5) return 'fecha'
  return energia === 1 || atual.id === 'repeat' ? 'explode' : 'sobe'
}

/** Um acorde por compasso, em voltas de quatro. Os dois últimos dividem um compasso e preparam o final. */
function harmonizar({ tonica, progressao }: Estilo, final: number, passos: number): Acorde[] {
  const acorde = (grau: Grau, passo: number, duracao: number): Acorde => {
    const { baixo, vozes } = ACORDES[grau], grave = 24 + ((tonica + baixo) % 12)
    // O baixo fica sempre entre sol 1 e fá sustenido 2.
    return { passo, duracao, baixo: grave < 31 ? grave + 12 : grave, vozes: vozes.map((v) => tonica + v) }
  }
  return [
    ...Array.from({ length: final / 16 - 1 }, (_, i) => acorde(progressao[i % 4], i * 16, 16)),
    acorde('ii', final - 16, 8),
    acorde('V', final - 8, 8),
    acorde('final', final, passos - final),
  ]
}

function baixoDoCompasso({ cena, clima, passo, entrada, passagem }: Compasso, linha: string, acordes: Acorde[]): NotaDoBaixo[] {
  // Antes de outra cena o baixo se cala um pouco mais cedo.
  const ultimo = passagem !== 'segue' && passagem !== 'final'
  if (cena.id === 'repeat') {
    const { baixo } = acordeEm(acordes, passo)
    return [{ passo, duracao: ultimo ? 12 : 15, midi: baixo, volume: clima.baixo, abertura: 1 / 3 }]
  }
  return [...linha.matchAll(/[foq]_*/g)]
    .filter(({ index }) => index >= entrada && index < (ultimo ? 14 : 16))
    .map(({ 0: nota, index }) => {
      const letra = nota[0], { baixo } = acordeEm(acordes, passo + index)
      // A quinta de cima, ou a de baixo quando ela sairia da região grave.
      const quinta = baixo + 7 > 46 ? baixo - 5 : baixo + 7
      return {
        passo: passo + index,
        duracao: nota.length,
        midi: letra === 'o' ? baixo + 12 : letra === 'q' ? quinta : baixo,
        volume: clima.baixo * (letra === 'f' ? 1 : 0.85),
        abertura: clima.energia > 0.75 ? 1 : 2 / 3,
      }
    })
}

/** Batidas de uma peça nas cenas em que ela toca, a partir do ponto em que a batida entra. */
function marcar(compassos: Compasso[], peca: 'bumbo' | 'palma', tempos: (c: Compasso) => number[]): Batida[] {
  return compassos.filter((c) => c.clima[peca] > 0).flatMap((c) =>
    tempos(c).filter((s) => s >= c.entrada).map((s) => ({ passo: c.passo + s, forca: c.clima[peca] })))
}
