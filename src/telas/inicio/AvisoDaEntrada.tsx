'use client'

import { useSearchParams } from 'next/navigation'
import estilos from './inicio.module.css'

const AVISOS: Record<string, string> = {
  cancelada: 'A entrada foi cancelada. Você também pode digitar o seu usuário.',
  expirada: 'A entrada demorou demais e expirou. Tente de novo.',
  falhou: 'O GitHub não confirmou a entrada. Tente de novo ou digite o seu usuário.',
}

export function AvisoDaEntrada() {
  const motivo = useSearchParams().get('entrada') ?? ''
  return Object.hasOwn(AVISOS, motivo) ? <p className={estilos.erro} role="alert">{AVISOS[motivo]}</p> : null
}
