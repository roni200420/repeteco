import { diaDaSemana, semanaDoIndice } from '@/dominio/calendario'
import { passoDaSemana, percursoDoAno } from '@/dominio/percurso'
import { resumir } from '@/dominio/resumo'
import type { AnoDeCodigo, CenaNoTempo } from '@/dominio/tipos'
import { limitar } from './som'

/** Semitons de cada dia da semana. Domingo, no alto do calendário, é o mais agudo: o ano se lê como um rolo de pianola. */
const ESCALA_DOS_DIAS = [14, 12, 9, 7, 4, 2, 0]
/** As mesmas cinco notas, subindo, para a melodia dos meses. */
const ESCALA_DOS_MESES = [-3, 0, 2, 4, 7, 9, 12, 14, 16]
/** O dia mais cheio da semana canta, e os outros dois acompanham. */
const VOLUME_DA_VOZ = [1, 0.55, 0.42]
/** O começo de cada tempo soa um pouco mais forte. */
const ACENTO_DO_TEMPO = [1.08, 0.94, 1, 0.94]
/** Quanto cada semicolcheia do compasso atrai uma nota do refrão, para a frase sair sincopada. */
const ATRACAO = [1, 0, 0.1, 0.25, 0.1, 0, 0.25, 0, 0.15, 0, 0.2, 0.1, 0.25, 0, 0.2, 0]

export interface Nota {
  /** Semicolcheia em que toca. */
  passo: number
  midi: number
  /** Linha do calendário, de 0 (domingo) a 6. Vira a posição da esquerda para a direita. */
  linha: number
  /** De 0 a 1. Só depende da contagem do dia: dia mais cheio nunca soa mais fraco. */
  forca: number
  /** Volume da melodia na cena. */
  volume: number
}

export function escreverMelodia(ano: AnoDeCodigo, cenas: CenaNoTempo[], tonica: number, vazio: number): Nota[] {
  const { meses, diaFavorito } = resumir(ano)
  const semanas = notasDasSemanas(ano, tonica, vazio)
  const refrao = tirarRefrao(semanas) ?? frasePronta(tonica, diaFavorito ?? 0)

  const daCena = ({ id, compassos }: CenaNoTempo): Nota[] => {
    switch (id) {
      case 'capa':
        return refrao.slice(0, 3).map((n, k) => ({ ...n, passo: (compassos - 1) * 16 + k * 3, forca: n.forca * 0.5 }))
      case 'ano':
        return semanas.flat()
      case 'meses':
        return notasDosMeses(meses, tonica)
      case 'hit':
        return repetir(refrao, compassos)
      case 'repeat':
        // As três primeiras notas se revezam, uma a cada seis semicolcheias: a frase cai sempre em outro lugar do compasso.
        return Array.from({ length: Math.ceil((compassos * 16 - 6) / 6) }, (_, k) => {
          const nota = refrao[k % 3]
          return { ...nota, passo: k * 6, forca: nota.forca * 0.9, volume: 0.21 }
        })
      case 'artista':
        return repetir(refrao.flatMap((n) => [n, { ...n, midi: n.midi + 12, forca: n.forca * 0.4 }]), compassos)
      case 'contracapa':
        return [...repetir(refrao.filter((n) => n.passo < 10), compassos - 1), ...despedida(tonica, (compassos - 1) * 16)]
      default:
        return []
    }
  }
  return cenas.flatMap((cena) => daCena(cena).map((n) => ({ ...n, passo: cena.inicio * 16 + n.passo })))
}

/** De 0, para um ano cheio, a 1, para um ano quase sem dias: menos notas pedem notas mais longas e mais eco. */
export function medirVazio({ ano, dias }: AnoDeCodigo): number {
  const ativas = new Set(dias.flatMap((n, i) => (n > 0 ? semanaDoIndice(ano, i) : [])))
  const semanas = semanaDoIndice(ano, dias.length - 1) + 1
  return 1 - limitar(ativas.size / semanas / 0.55, 0, 1)
}

/** O calendário como música: uma semicolcheia por semana, uma nota por dia, até três dos dias mais cheios. */
function notasDasSemanas(ano: AnoDeCodigo, tonica: number, vazio: number): Nota[][] {
  const { dias } = ano, percurso = percursoDoAno(ano)
  const ativos = dias.filter((n) => n > 0).sort((a, b) => a - b)
  // O dia cheio é o da própria pessoa, sem os 8% maiores: um dia fora da curva não pode calar os outros.
  const cheio = Math.log1p(ativos[Math.floor((ativos.length - 1) * 0.92)])

  const primeiro = diaDaSemana(`${ano.ano}-01-01`)
  // O refrão sai de dezesseis semanas, mesmo que o ano ainda não tenha chegado lá.
  const semanas = Array.from({ length: Math.max(16, percurso.fim + 1) }, (): { linha: number; total: number }[] => [])
  dias.forEach((total, i) => {
    if (total > 0) semanas[semanaDoIndice(ano.ano, i)].push({ linha: (primeiro + i) % 7, total })
  })
  return semanas.map((semana, s) => {
    const passo = passoDaSemana(percurso, s)
    const [maior] = semana.sort((a, b) => b.total - a.total || a.linha - b.linha)
    // Um dia parado ao lado de um dia cheio só embaça a melodia.
    return semana.slice(0, 3).filter(({ total }) => total >= maior.total * 0.6).map(({ linha, total }, voz) => ({
      passo,
      midi: tonica + ESCALA_DOS_DIAS[linha],
      linha,
      forca: arredondar(0.3 + 0.7 * Math.min(1, Math.log1p(total) / cheio) ** 1.7),
      volume: 0.2 * (1 + 0.5 * vazio) * VOLUME_DA_VOZ[voz] * ACENTO_DO_TEMPO[passo % 4],
    }))
  })
}

/** Doze notas, uma por colcheia: quanto mais cheio o mês, mais aguda. */
function notasDosMeses(meses: number[], tonica: number): Nota[] {
  const maior = Math.max(...meses)
  return meses.flatMap((total, mes) => {
    if (total === 0) return []
    const altura = Math.sqrt(total / maior)
    return {
      passo: mes * 2,
      midi: tonica + ESCALA_DOS_MESES[Math.round(altura * (ESCALA_DOS_MESES.length - 1))],
      linha: mes % 7,
      forca: arredondar(0.45 + 0.55 * altura),
      volume: 0.19,
    }
  })
}

/** Cada navegador erra as potências em uma casa diferente. Com quatro casas, a nota é a mesma em todos. */
const arredondar = (x: number) => Number(x.toFixed(4))

/** Um compasso tirado das dezesseis semanas mais fortes do ano. Com menos de quatro notas não há melodia, e volta nulo. */
function tirarRefrao(semanas: Nota[][]): Nota[] | null {
  const trecho = semanasMaisFortes(semanas)
  // A soma é feita antes de ordenar: dentro da comparação ela arredonda diferente, e cada navegador ordena de um jeito.
  const pontos = trecho.map(([nota], s) => ATRACAO[s] + (nota?.forca ?? 0))
  const ordem = trecho.flatMap((notas, s) => (notas.length ? s : [])).sort((a, b) => pontos[b] - pontos[a] || a - b)

  const escolhidas = new Set<number>()
  for (const s of ordem) {
    if (escolhidas.size === 7) break
    // Nunca três seguidas: uma frase que se assobia, e não uma metralhadora.
    const terceira = [[-2, -1], [-1, 1], [1, 2]].some(([a, b]) => escolhidas.has(s + a) && escolhidas.has(s + b))
    if (!terceira) escolhidas.add(s)
  }
  if (escolhidas.size < 4) return null
  return encadear([...escolhidas].sort((a, b) => a - b).map((s) => ({ passo: s, notas: trecho[s] })))
}

function semanasMaisFortes(semanas: Nota[][]): Nota[][] {
  let inicio = 0, melhor = -1
  for (let s = 0; s + 16 <= semanas.length; s++) {
    if (!semanas[s].length) continue
    const soma = semanas.slice(s, s + 16).reduce((total, [nota]) => total + (nota?.forca ?? 0) ** 2, 0)
    if (soma > melhor) [inicio, melhor] = [s, soma]
  }
  return semanas.slice(inicio, inicio + 16)
}

/** De cada semana fica o dia mais perto da nota anterior: é de intervalos pequenos que se faz uma melodia. */
function encadear(semanas: { passo: number; notas: Nota[] }[]): Nota[] {
  let anterior: Nota | undefined
  return semanas.map(({ passo, notas }) => {
    const distancia = (n: Nota) => (anterior ? Math.abs(n.linha - anterior.linha) : 0)
    const [nota] = [...notas].sort((a, b) => distancia(a) - distancia(b) || b.forca - a.forca)
    // Um salto maior que uma sexta é tocado uma oitava mais perto.
    const salto = anterior ? nota.midi - anterior.midi : 0
    const midi = nota.midi - (Math.abs(salto) > 9 ? 12 * Math.sign(salto) : 0)
    anterior = { passo, midi, linha: nota.linha, forca: 0.6 + 0.4 * nota.forca, volume: 0.2 }
    return anterior
  })
}

/** Para quem tem poucas semanas: uma frase já escrita, em volta do dia favorito da pessoa. */
function frasePronta(tonica: number, diaFavorito: number): Nota[] {
  const centro = limitar(diaFavorito, 2, 5)
  return [[0, 0], [3, -1], [6, 0], [8, 1], [11, -2], [12, -1]].map(([passo, d]) =>
    ({ passo, midi: tonica + ESCALA_DOS_DIAS[centro + d], linha: centro + d, forca: 0.85, volume: 0.2 }))
}

/** O arpejo do último acorde. Ele não passa pela tônica, e a sétima maior enfim pode soar. */
function despedida(tonica: number, inicio: number): Nota[] {
  return [[0, 4, 0.7], [1, 7, 0.6], [2, 11, 0.65], [3, 14, 0.75], [4, 16, 0.8], [6, 19, 1]].map(([passo, semitom, forca], k) =>
    ({ passo: inicio + passo, midi: tonica + semitom, linha: 6 - k, forca, volume: 0.18 }))
}

const repetir = (notas: Nota[], vezes: number) =>
  Array.from({ length: vezes }, (_, c) => notas.map((n) => ({ ...n, passo: c * 16 + n.passo }))).flat()
