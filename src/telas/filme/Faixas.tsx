import { FAIXAS, duracaoDaFaixa } from '@/dominio/faixas'
import { COMPASSOS_FINAIS, SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'
import type { CenaNoTempo } from '@/dominio/tipos'
import estilos from './sala.module.css'

const situacao = (i: number, atual: number) => (i < atual ? 'passou' : i === atual ? 'atual' : undefined)

export function ListaDeFaixas({ cenas, atual, escolher }: { cenas: CenaNoTempo[]; atual: number; escolher: (i: number) => void }) {
  return (
    <ol className={estilos.lista}>
      {cenas.map(({ id, compassos }, i) => {
        const segundos = (compassos + (i === cenas.length - 1 ? COMPASSOS_FINAIS : 0)) * SEGUNDOS_POR_COMPASSO
        return (
          <li key={id}>
            <button type="button" onClick={() => escolher(i)} aria-current={i === atual || undefined}>
              <span>{i + 1}</span>
              <span>{FAIXAS[id]}</span>
              <span>{duracaoDaFaixa(segundos)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** Os trechos no alto do filme, como nos stories. No computador quem mostra isso é a lista. */
export function Trechos({ cenas, atual }: { cenas: CenaNoTempo[]; atual: number }) {
  return (
    <div className={estilos.trechos} aria-hidden="true">
      {cenas.map(({ id }, i) => <i key={id} data-situacao={situacao(i, atual)} />)}
    </div>
  )
}
