import { DIAS_DA_SEMANA, mesDaData, porExtenso } from './calendario'
import { contar, formatarFatia, formatarNumero } from './texto'
import type { AnoDeCodigo, Artista, IdDeArtista, Resumo } from './tipos'

interface Regra {
  id: IdDeArtista
  nome: string
  serve: (ano: AnoDeCodigo, r: Resumo) => boolean
  frase: (ano: AnoDeCodigo, r: Resumo) => string
}

const contaNova = (ano: AnoDeCodigo) => ano.contaCriadaEm.startsWith(`${ano.ano}-`)

const parcerias = ({ publico: p }: AnoDeCodigo) => {
  const juntos = p.prs + p.revisoes
  const tudo = juntos + p.commits + p.issues
  return { juntos, fatia: tudo > 0 ? juntos / tudo : 0 }
}

/** Da mais rara para a mais comum: a primeira que serve é a que conta a melhor história. */
const REGRAS: readonly Regra[] = [
  {
    id: 'revelacao',
    nome: 'Artista revelação',
    serve: (ano, r) => contaNova(ano) && r.total >= 50,
    frase: (ano) => `Sua conta nasceu em ${porExtenso(ano.contaCriadaEm)} e já gravou um disco inteiro.`,
  },
  {
    id: 'acustico',
    nome: 'Acústico',
    serve: (_, r) => r.total < 120,
    frase: (_, r) => `${contar(r.diasAtivos, 'dia', 'dias')} de código no ano. Poucas notas, todas no lugar.`,
  },
  {
    id: 'volta',
    nome: 'Volta aos palcos',
    serve: (_, r) => r.maiorPausa !== null && r.maiorPausa.dias >= 60 && r.maiorPausa.fatiaDepois >= 0.4,
    frase: (_, r) =>
      `Depois de ${r.maiorPausa!.dias} dias em silêncio, você voltou e fez ${formatarFatia(r.maiorPausa!.fatiaDepois)} do seu ano.`,
  },
  {
    id: 'finale',
    nome: 'Grand finale',
    serve: (ano, r) => r.fatiaDoFim >= 0.6 && mesDaData(ano.ate) >= 10,
    frase: (_, r) => `${formatarFatia(r.fatiaDoFim)} do seu ano veio de outubro em diante. O melhor ficou para o final.`,
  },
  {
    id: 'turne',
    nome: 'Em turnê',
    serve: (ano) => ano.publico.repositorios >= 60,
    frase: (ano) => `Você passou por ${formatarNumero(ano.publico.repositorios)} repositórios públicos. A mala nem foi desfeita.`,
  },
  {
    id: 'parceria',
    nome: 'Feat. garantido',
    serve: (ano) => parcerias(ano).juntos >= 40 && parcerias(ano).fatia >= 0.25,
    frase: (ano) =>
      `${formatarNumero(parcerias(ano).juntos)} pull requests e revisões em público. Seu som é feito em parceria.`,
  },
  {
    id: 'metronomo',
    nome: 'Metrônomo',
    serve: (_, r) => r.constancia >= 0.8,
    frase: (_, r) =>
      `Você contribuiu em ${formatarNumero(r.diasAtivos)} de ${formatarNumero(r.diasPossiveis)} dias. O tempo nunca cai.`,
  },
  {
    id: 'bateria',
    nome: 'Solo de bateria',
    serve: (_, r) => r.fatiaDosDezMaiores >= 0.35,
    frase: (_, r) => (r.diasAtivos > 10
      ? `Só 10 dias fizeram ${formatarFatia(r.fatiaDosDezMaiores)} do seu ano. O resto segurou a base.`
      : `Seu ano inteiro coube em ${contar(r.diasAtivos, 'dia', 'dias')}. Pouco palco, muito som.`),
  },
  {
    id: 'fimdesemana',
    nome: 'Show de fim de semana',
    serve: (_, r) => r.fatiaFimDeSemana >= 0.36,
    frase: (_, r) => `${formatarFatia(r.fatiaFimDeSemana)} do seu ano saiu no sábado ou no domingo. Descanso é para a plateia.`,
  },
  {
    id: 'estudio',
    nome: 'Artista de estúdio',
    serve: (_, r) => r.fatiaPrivada >= 0.8,
    frase: (_, r) =>
      `${formatarFatia(r.fatiaPrivada)} do seu ano foi gravado a portas fechadas, em repositórios privados.`,
  },
  {
    id: 'principal',
    nome: 'Atração principal',
    serve: () => true,
    frase: (_, r) =>
      `${contar(r.diasAtivos, 'dia', 'dias')} de palco no ano, e a casa enche mais ${NO_DIA[r.diaFavorito ?? 0]}.`,
  },
]

const NO_DIA = DIAS_DA_SEMANA.map((dia, i) => (i === 0 || i === 6 ? `no ${dia}` : `na ${dia}`))

export function artistaDoAno(ano: AnoDeCodigo, resumo: Resumo): Artista {
  const { id, nome, frase } = REGRAS.find((regra) => regra.serve(ano, resumo))!
  return { id, nome, frase: frase(ano, resumo) }
}
