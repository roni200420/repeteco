import estilos from '@/telas/filme/sala.module.css'

/** A sala ainda apagada, no mesmo lugar em que o filme vai aparecer. */
export default function SalaApagada() {
  return (
    <div className={estilos.sala}>
      <div className={estilos.palco}><div className={estilos.moldura} /></div>
    </div>
  )
}
