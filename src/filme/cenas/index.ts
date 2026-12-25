import type { IdDeCena } from '@/dominio/tipos'
import { ano } from './ano'
import { artista } from './artista'
import { capa } from './capa'
import type { CriarCena } from './cena'
import { contracapa } from './contracapa'
import { genero } from './genero'
import { hit } from './hit'
import { meses } from './meses'
import { repeat } from './repeat'
import { total } from './total'

export const CENAS: Record<IdDeCena, CriarCena> = {
  capa, total, ano, meses, hit, repeat, genero, artista, contracapa,
}
