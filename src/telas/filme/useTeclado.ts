import { useEffect } from 'react'
import type { Sessao } from '@/navegador/Sessao'

export function useTeclado(sessao: Sessao, ligado: boolean, aoFechar: () => void) {
  useEffect(() => {
    if (!ligado) return
    const teclas: Record<string, () => void> = {
      ' ': sessao.alternar, ArrowRight: sessao.proxima, ArrowLeft: sessao.anterior, m: sessao.alternarSom, Escape: aoFechar,
    }
    const aoApertar = (evento: KeyboardEvent) => {
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return
      const alvo = evento.target as Element
      // A lista de cenas usa as mesmas teclas, menos o Esc, e espaço em cima de um botão já aciona o botão.
      if ((alvo.closest('select') && evento.key !== 'Escape') || (evento.key === ' ' && alvo.closest('button, a, input'))) return
      const acao = teclas[evento.key.length === 1 ? evento.key.toLowerCase() : evento.key]
      if (!acao) return
      evento.preventDefault()
      acao()
    }
    addEventListener('keydown', aoApertar)
    return () => removeEventListener('keydown', aoApertar)
  }, [sessao, ligado, aoFechar])
}
