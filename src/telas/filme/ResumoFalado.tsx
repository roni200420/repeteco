import { MESES, porExtenso } from '@/dominio/calendario'
import { artistaDoAno } from '@/dominio/artista'
import { contar, formatarFatia, formatarNumero } from '@/dominio/texto'
import type { AnoDeCodigo, Resumo } from '@/dominio/tipos'

/** O que o filme mostra, em texto, para quem usa leitor de tela. */
export function ResumoFalado({ ano, resumo }: { ano: AnoDeCodigo; resumo: Resumo }) {
  const { maisTocados, melhorDia, sequencia } = resumo, artista = artistaDoAno(ano, resumo)
  return (
    <div className="so-leitor">
      <h2>O {ano.ano} de {ano.nome}</h2>
      <ul>
        <li>{contar(resumo.total, 'contribuição', 'contribuições')} em {contar(resumo.diasAtivos, 'dia', 'dias')}.</li>
        {maisTocados.length > 0 && (
          <li>{maisTocados.length > 1 ? 'Meses mais fortes' : 'Mês mais forte'}: {maisTocados.slice(0, 5).map((m) => `${MESES[m.mes]}, com ${formatarNumero(m.total)}`).join('; ')}.</li>
        )}
        {melhorDia && <li>Dia recorde: {porExtenso(melhorDia.data)}, com {formatarNumero(melhorDia.total)}.</li>}
        {sequencia && sequencia.dias > 1 && <li>Maior sequência: {sequencia.dias} dias seguidos.</li>}
        {ano.linguagens.length > 0 && (
          <li>{ano.linguagens.length > 1 ? 'Linguagens' : 'Linguagem'}: {ano.linguagens.slice(0, 3).map((l) => `${l.nome}, ${formatarFatia(l.fatia)}`).join('; ')}.</li>
        )}
        <li>{artista.nome}: {artista.frase}</li>
      </ul>
    </div>
  )
}
