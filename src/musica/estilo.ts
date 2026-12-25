import { semear } from './sorteio'

/**
 * Semitons acima da tônica: o baixo e as cinco vozes, a última só para as cenas grandes.
 * Nenhum acorde antes do final tem a sétima maior do tom, a única nota que brigaria com a melodia de cinco notas.
 * Por isso qualquer calendário soa bem sobre qualquer progressão.
 */
export const ACORDES = {
  I: { baixo: 0, vozes: [-8, -3, 2, 7, 14] },
  I3: { baixo: 4, vozes: [-5, 0, 2, 7, 16] },
  ii: { baixo: 2, vozes: [-7, 0, 4, 9, 12] },
  IV: { baixo: 5, vozes: [-8, -3, 0, 7, 16] },
  V: { baixo: 7, vozes: [-7, 0, 2, 9, 14] },
  vi: { baixo: 9, vozes: [-5, 0, 4, 9, 12] },
  final: { baixo: 0, vozes: [-8, -1, 2, 7, 14] },
}
export type Grau = keyof typeof ACORDES

const PROGRESSOES: Grau[][] = [
  ['vi', 'ii', 'V', 'I'],
  ['IV', 'I3', 'ii', 'V'],
  ['vi', 'IV', 'I', 'V'],
  ['ii', 'V', 'I', 'vi'],
  ['IV', 'V', 'vi', 'I3'],
  ['vi', 'V', 'IV', 'V'],
  ['ii', 'vi', 'IV', 'V'],
  ['I3', 'IV', 'V', 'vi'],
]

/** Uma letra por semicolcheia: f fundamental, o oitava, q quinta, _ segura a nota, . silêncio. */
const LINHAS_DE_BAIXO = [
  'f.o.f.o.f.o.f.oo',
  'f__f__o_..f_o_q_',
  'f_.f..o_f_.f.oq_',
  'f____f_o..f_f_o_',
  'f_f..fo_.f_.o_q_',
]
/** No piano, x é o acorde inteiro. */
const ATAQUES_DO_PIANO = ['..x...x...x...x.', 'x..x..x...x..x..', '..x..x..x..x..x.', 'x.....x..x....x.']
/** Força da palma nas quatro últimas semicolcheias antes de outra cena. */
const VIRADAS = [[0, 0, 0.55, 0.8], [0, 0.45, 0, 0.8], [0, 0.4, 0.55, 0.75]]
const TIMBRES = ['marimba', 'celesta', 'kalimba', 'corda'] as const
export type Timbre = (typeof TIMBRES)[number]

/** O que o login decide na música. */
export interface Estilo {
  /** Nota MIDI. */
  tonica: number
  progressao: Grau[]
  linhaDeBaixo: string
  ataquesDoPiano: string
  timbre: Timbre
  virada: number[]
  /** Em quais semicolcheias do compasso a conga pode tocar. */
  congas: boolean[]
  /** Atraso das semicolcheias ímpares, em fração de semicolcheia. */
  suingue: number
  /** Distância entre as ondas da cama de acordes, em centésimos de semitom. */
  desafinacao: number
}

/** A ordem dos sorteios faz parte da semente, como o nome dela. */
export function sortearEstilo(login: string): Estilo {
  const sorteio = semear(login, 'traits')
  const inteiro = (n: number) => Math.floor(sorteio() * n)
  const escolher = <T>(opcoes: readonly T[]) => opcoes[inteiro(opcoes.length)]
  return {
    // Com a tônica entre 220 e 330 Hz, baixo, acordes e melodia ficam em um bom lugar.
    tonica: 57 + inteiro(8),
    progressao: escolher(PROGRESSOES),
    linhaDeBaixo: escolher(LINHAS_DE_BAIXO),
    ataquesDoPiano: escolher(ATAQUES_DO_PIANO),
    timbre: escolher(TIMBRES),
    virada: escolher(VIRADAS),
    congas: espalhar(escolher([3, 5, 7]), inteiro(16)),
    suingue: 0.07 + 0.07 * sorteio(),
    desafinacao: 6 + 4 * sorteio(),
  }
}

/** Ritmo euclidiano: espalha as batidas pelo compasso o mais por igual que dá. */
const espalhar = (batidas: number, giro: number) =>
  Array.from({ length: 16 }, (_, s) => ((s + giro) * batidas) % 16 < batidas)
