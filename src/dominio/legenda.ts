import { artistaDoAno } from './artista'
import { ENDERECO } from './marca'
import { contar } from './texto'
import type { AnoDeCodigo, Resumo } from './tipos'

/** Um texto pronto para colar no post, na voz de quem publica. Os números vêm na frente do "ver mais". */
export function legendaDoPost(ano: AnoDeCodigo, resumo: Resumo): string {
  const { total, diasAtivos, sequencia } = resumo, dias = contar(diasAtivos, 'dia', 'dias'), seguidos = sequencia?.dias ?? 0
  const ritmo = seguidos < 3 ? dias : seguidos === diasAtivos ? `${dias} seguidos` : `${dias}, ${seguidos} deles seguidos`
  return `Minha retrospectiva de ${ano.ano} no GitHub virou filme: ${contar(total, 'contribuição', 'contribuições')} em ${ritmo}. ` +
    `Estilo do ano: ${artistaDoAno(ano, resumo).nome}.\n\n` +
    `A música saiu dos meus dias de código. Faça o seu: https://${ENDERECO}`
}
