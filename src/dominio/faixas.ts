import type { IdDeCena } from './tipos'

/** Cada cena do filme é uma faixa do disco. */
export const FAIXAS: Record<IdDeCena, string> = {
  capa: 'Abertura',
  total: 'O total',
  ano: 'O ano inteiro',
  meses: 'As mais tocadas',
  hit: 'O hit',
  repeat: 'No repeat',
  genero: 'Seu gênero musical',
  artista: 'Seu estilo',
  contracapa: 'Créditos',
}

export const duracaoDaFaixa = (segundos: number) =>
  `${Math.floor(segundos / 60)}:${String(Math.round(segundos % 60)).padStart(2, '0')}`
