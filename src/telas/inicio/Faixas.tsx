import { FAIXAS } from '@/dominio/faixas'
import type { IdDeCena } from '@/dominio/tipos'
import estilos from './inicio.module.css'

const SOBRE: [IdDeCena, string][] = [
  ['capa', 'Sua foto vira a capa e dá as cores do filme. Se ela tem pouca cor, as linguagens completam.'],
  ['total', 'Todas as contribuições do ano, contadas em tempo de som.'],
  ['ano', 'Cada dia é uma torre de vidro que acende quando chega a vez dela.'],
  ['meses', 'Os meses em que você mais programou. A capa de cada um é o calendário dele, aceso.'],
  ['hit', 'O seu dia recorde.'],
  ['repeat', 'A maior sequência de dias sem parar.'],
  ['genero', 'Sua foto dividida entre as linguagens dos repositórios públicos em que você mexeu.'],
  ['artista', 'O tipo de artista que você foi.'],
  ['contracapa', 'O ano em uma tela só, pronta para postar.'],
]

export function Faixas() {
  return (
    <section className={estilos.faixas} aria-labelledby="faixas">
      <h2 id="faixas">As faixas do seu ano</h2>
      <ol tabIndex={0} aria-labelledby="faixas">
        {SOBRE.map(([id, sobre], i) => (
          <li key={id}>
            {/* As imagens saem do próprio filme, no tamanho que um celular de tela densa mostra. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/vitrine/${id}.webp`} width={360} height={640} alt="" loading="lazy" decoding="async" />
            <h3><span>{i + 1}</span>{FAIXAS[id]}</h3>
            <p>{sobre}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
