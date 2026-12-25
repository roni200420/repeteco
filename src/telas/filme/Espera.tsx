import { Sinal } from '../Marca'
import estilos from './sala.module.css'

const FASES = [
  { ate: 0.4, texto: 'Buscando o ano no GitHub' },
  { ate: 0.88, texto: 'Acendendo as luzes' },
  { ate: 1, texto: 'Compondo a música' },
]

/** O sinal de repetição marca o compasso no mesmo andamento da música, enquanto o filme fica pronto. */
export function Espera({ login, fracao }: { login: string; fracao: number }) {
  const { texto } = FASES.find(({ ate }) => fracao < ate) ?? FASES[FASES.length - 1]
  return (
    <div className={estilos.espera}>
      <Sinal className={estilos.metronomo} />
      <p role="status">{texto}</p>
      <p className={estilos.login}>@{login}</p>
      <span className={estilos.medidor}><i style={{ scale: `${Math.max(0.04, fracao)} 1` }} /></span>
    </div>
  )
}
