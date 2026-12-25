export type MotivoDaFalhaNoVideo =
  /** A pessoa desistiu. */
  | 'cancelado'
  /** O navegador não grava H.264 neste tamanho. */
  | 'sem-suporte'
  /** O erro veio de quem desenha. */
  | 'desenho'
  /** O codificador parou de responder. */
  | 'travado'
  | 'codificador'
  /** O codificador terminou devendo quadros. */
  | 'incompleto'

export class FalhaNoVideo extends Error {
  constructor(readonly motivo: MotivoDaFalhaNoVideo, detalhe?: string, causa?: unknown) {
    super(detalhe ?? motivo, { cause: causa })
    this.name = 'FalhaNoVideo'
  }
}

/** Toda espera longa corre contra um toque em "Cancelar". */
export function ouCancelar<T>(trabalho: Promise<T>, sinal?: AbortSignal): Promise<T> {
  if (!sinal) return trabalho
  return new Promise((pronto, recusar) => {
    const cancelar = () => recusar(new FalhaNoVideo('cancelado'))
    if (sinal.aborted) cancelar()
    sinal.addEventListener('abort', cancelar)
    trabalho.then(pronto, recusar).finally(() => sinal.removeEventListener('abort', cancelar))
  })
}
