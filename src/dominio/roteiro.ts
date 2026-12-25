import type { AnoDeCodigo, CenaNoTempo, IdDeCena, Resumo } from './tipos'

/** A 112,5 bpm e 30 quadros por segundo, uma semicolcheia dura exatos 4 quadros. */
export const BPM = 112.5
export const QUADROS_POR_SEGUNDO = 30
export const SEGUNDOS_POR_COMPASSO = (60 / BPM) * 4
/** Compassos depois da última cena, para o acorde final soar. */
export const COMPASSOS_FINAIS = 1

const DURACAO: Record<IdDeCena, number> = {
  capa: 2,
  total: 2,
  ano: 4,
  meses: 2,
  hit: 2,
  repeat: 2,
  genero: 2,
  artista: 2,
  contracapa: 2,
}

/** Cena sem número que valha a pena fica de fora: ninguém recebe um "0" de presente de fim de ano. */
const CABE: Record<IdDeCena, (ano: AnoDeCodigo, r: Resumo) => boolean> = {
  capa: () => true,
  total: () => true,
  ano: () => true,
  meses: (_, r) => r.maisTocados.length >= 3,
  hit: (_, r) => r.melhorDia !== null && r.melhorDia.total >= 3 && r.diasAtivos >= 5,
  repeat: (_, r) => r.sequencia !== null && r.sequencia.dias >= 3,
  genero: (ano) => ano.linguagens.length > 0,
  artista: () => true,
  contracapa: () => true,
}

const ORDEM: readonly IdDeCena[] = [
  'capa', 'total', 'ano', 'meses', 'hit', 'repeat', 'genero', 'artista', 'contracapa',
]

export function montarRoteiro(ano: AnoDeCodigo, resumo: Resumo): CenaNoTempo[] {
  let inicio = 0
  return ORDEM.filter((id) => CABE[id](ano, resumo)).map((id) => {
    const cena = { id, inicio, compassos: DURACAO[id] }
    inicio += cena.compassos
    return cena
  })
}

export function totalDeCompassos(cenas: CenaNoTempo[]): number {
  const ultima = cenas[cenas.length - 1]
  return ultima.inicio + ultima.compassos + COMPASSOS_FINAIS
}

export function duracaoEmSegundos(cenas: CenaNoTempo[]): number {
  return totalDeCompassos(cenas) * SEGUNDOS_POR_COMPASSO
}

/** Quanto de uma cena já passou quando tudo nela está no lugar. */
const MONTADA = 0.86

/** O segundo em que uma cena aparece com o filme parado, e também na imagem: já montada, e não no escuro do começo dela. */
export function instanteParado(cenas: CenaNoTempo[], indice: number): number {
  // O primeiro quadro do filme é a capa pronta.
  if (indice === 0) return 0
  const inicio = cenas[indice].inicio * SEGUNDOS_POR_COMPASSO
  const fim = indice + 1 < cenas.length ? cenas[indice + 1].inicio * SEGUNDOS_POR_COMPASSO : duracaoEmSegundos(cenas)
  return inicio + (fim - inicio) * MONTADA
}
