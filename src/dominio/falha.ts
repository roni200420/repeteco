export type MotivoDaFalha =
  /** Não existe conta com esse usuário. */
  | 'inexistente'
  /** É uma organização, e organizações não têm calendário de contribuições. */
  | 'organizacao'
  /** A conta existe, mas não tem nada para mostrar neste ano. */
  | 'vazio'
  /** O GitHub pediu para esperar. */
  | 'limite'
  /** O servidor está sem credencial ou a que tem foi recusada, e o que é público não basta. */
  | 'credencial'
  | 'indisponivel'

export class FalhaDoGitHub extends Error {
  constructor(readonly motivo: MotivoDaFalha, detalhe?: string) {
    super(detalhe ?? motivo)
    this.name = 'FalhaDoGitHub'
  }
}
