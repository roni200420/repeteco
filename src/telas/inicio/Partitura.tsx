import { AUTOR, EDICAO } from '@/dominio/marca'
import estilos from './inicio.module.css'

/** O ano de quem fez o site, um dígito por dia a partir de 1º de janeiro: de 0 (nada) a 4 (muito). */
const NIVEIS =
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001'
  + '32110430123432411103424244413410444321243101300210111231112221211113132112001133312103222123112001233001022121'
  + '30221120212312431333223313100122000231123120312011212300011100134331244344443143224444444411423334443341234233'
  + '31442444021344334444344433320'
/** 1º de janeiro de 2026 caiu numa quinta-feira. */
const PRIMEIRO_DIA = 4
const CASA = 10, LADO = 6.6
/** As 53 semanas em duas metades do mesmo tamanho, que no computador ficam lado a lado e parecem uma só. */
const METADE = 27 * CASA

const quadradinhos = (nivel: string) =>
  [...NIVEIS].map((n, i) => {
    const casa = i + PRIMEIRO_DIA
    return n === nivel ? `M${Math.floor(casa / 7) * CASA + 1.7} ${(casa % 7) * CASA + 1.7}h${LADO}v${LADO}h-${LADO}z` : ''
  }).join('')

/** O gráfico de contribuições desenhado como a partitura que ele é. */
export function Partitura() {
  return (
    <figure className={estilos.partitura}>
      <div role="img" aria-label="Gráfico de contribuições de 2026, com uma coluna por semana e uma linha por dia da semana">
        <svg viewBox={`0 0 ${METADE} 70`} aria-hidden="true">
          <g id="partitura">
            {['0', '1', '2', '3', '4'].map((nivel) => <path key={nivel} className={estilos[`nivel${nivel}`]} d={quadradinhos(nivel)} />)}
          </g>
        </svg>
        <svg viewBox={`${METADE} 0 ${METADE} 70`} aria-hidden="true"><use href="#partitura" /></svg>
      </div>
      <figcaption>O {EDICAO} de {AUTOR.nome} do jeito que a música lê: da esquerda para a direita, uma coluna por semana.</figcaption>
    </figure>
  )
}
