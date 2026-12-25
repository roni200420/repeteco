/** Um ano de GitHub. Nenhum campo guarda código, commit ou nome de repositório privado. */
export interface AnoDeCodigo {
  versao: 1
  ano: number
  login: string
  nome: string
  /** Endereço da foto de perfil no GitHub. */
  foto: string
  /** Dia em que a conta foi criada (AAAA-MM-DD). */
  contaCriadaEm: string
  /** Último dia contado (AAAA-MM-DD). */
  ate: string
  /** Contribuições por dia, a partir de 1º de janeiro. */
  dias: number[]
  /** Quantas dessas contribuições são privadas. O GitHub só informa a contagem, e só com credencial. */
  privadas: number
  /** Falso quando a pessoa não ligou "Private contributions" no perfil: o ano pode estar incompleto. */
  incluiPrivadas: boolean
  linguagens: Linguagem[]
  publico: ContagemPublica
}

export interface Linguagem {
  nome: string
  cor: string
  /** De 0 a 1. */
  fatia: number
}

export interface ContagemPublica {
  commits: number
  prs: number
  revisoes: number
  issues: number
  repositorios: number
}

export interface Sequencia {
  dias: number
  inicio: string
  fim: string
  /** A sequência ainda não acabou no último dia contado. */
  emAndamento: boolean
}

export interface DiaDestaque {
  data: string
  total: number
  /** 0 é domingo. */
  diaDaSemana: number
}

export interface MesTocado {
  /** 0 é janeiro. */
  mes: number
  total: number
}

export interface Resumo {
  total: number
  diasAtivos: number
  diasPossiveis: number
  /** Dias ativos sobre dias possíveis, de 0 a 1. */
  constancia: number
  sequencia: Sequencia | null
  melhorDia: DiaDestaque | null
  /** Doze totais, de janeiro a dezembro. */
  meses: number[]
  /** Meses com contribuição, do mais tocado para o menos. */
  maisTocados: MesTocado[]
  /** Sete totais, a partir de domingo. */
  semana: number[]
  diaFavorito: number | null
  fatiaPrivada: number
  fatiaFimDeSemana: number
  /** Quanto do ano está nos dez dias mais intensos. */
  fatiaDosDezMaiores: number
  /** Quanto do ano está de outubro em diante. */
  fatiaDoFim: number
  maiorPausa: Pausa | null
}

export interface Pausa {
  dias: number
  /** Quanto do ano veio depois da pausa, de 0 a 1. */
  fatiaDepois: number
}

export type IdDeCena =
  | 'capa'
  | 'total'
  | 'ano'
  | 'meses'
  | 'hit'
  | 'repeat'
  | 'genero'
  | 'artista'
  | 'contracapa'

export interface CenaNoTempo {
  id: IdDeCena
  /** Compasso em que a cena começa. */
  inicio: number
  /** Duração em compassos. */
  compassos: number
}

export type IdDeArtista =
  | 'revelacao'
  | 'acustico'
  | 'volta'
  | 'finale'
  | 'turne'
  | 'parceria'
  | 'metronomo'
  | 'bateria'
  | 'estudio'
  | 'fimdesemana'
  | 'principal'

export interface Artista {
  id: IdDeArtista
  nome: string
  frase: string
}
