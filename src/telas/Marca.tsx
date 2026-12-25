import { MARCA } from '@/dominio/marca'
import estilos from './marca.module.css'

/** O sinal de repetição da partitura. Os dois pontos são quadradinhos de contribuição. */
export function Sinal({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 75 100" aria-hidden="true">
      <g fill="var(--fogo)">
        <rect y="21.6" width="21.5" height="21.5" rx="5.4" />
        <rect y="56.9" width="21.5" height="21.5" rx="5.4" />
      </g>
      <path fill="currentColor" d="M34.5 0H42v100h-7.5zM55 0h20v100H55z" />
    </svg>
  )
}

export function Marca() {
  return (
    <span className={estilos.marca}>
      <Sinal className={estilos.sinal} />
      {MARCA}
    </span>
  )
}
