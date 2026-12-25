import type { Palco } from '../motor/palco'

export interface Cena {
  /** O que a cena desenha uma vez só, depois de os programas compilarem. */
  preparar?(): void
  /** Desenha o instante t, contado do começo da cena. */
  desenhar(t: number): void
}

/** Monta o que não muda de um quadro para o outro e devolve quem desenha. Aqui ainda não dá para usar os programas. */
export type CriarCena = (palco: Palco) => Cena
