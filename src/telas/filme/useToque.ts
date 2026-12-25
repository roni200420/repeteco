import { useRef, type PointerEvent } from 'react'
import type { Sessao } from '@/navegador/Sessao'

const SEGURAR = 260
/** Até esta largura o painel de salvar é uma folha por cima do filme. A medida é a mesma do CSS. */
const COM_FOLHA = '(max-width: 1023px)'

/**
 * No dedo é como nos stories: tocar passa a cena, segurar pausa. No mouse, clicar toca e pausa.
 * Nos créditos, os dois recomeçam o filme.
 * Com a folha de salvar aberta, tocar no filme só fecha a folha.
 */
export function useToque(sessao: Sessao, ligado: boolean, fecharFolha: (() => void) | null) {
  const toque = useRef<{ quando: number; tocava: boolean; terminou: boolean } | null>(null)
  if (!ligado) return {}

  const noFilme = (evento: PointerEvent) => evento.isPrimary && evento.button === 0 && !(evento.target as Element).closest('button')

  return {
    onPointerDown(evento: PointerEvent<HTMLElement>) {
      if (!noFilme(evento)) return
      if (fecharFolha && matchMedia(COM_FOLHA).matches) return fecharFolha()
      const { tocando, terminou } = sessao.ler().tocador
      // Depois do fim a música já acabou e os créditos ficam na tela: segurar não tem o que pausar.
      toque.current = { quando: evento.timeStamp, tocava: tocando && !terminou, terminou }
      if (evento.pointerType !== 'mouse' && !terminou) sessao.pausar()
    },
    onPointerUp(evento: PointerEvent<HTMLElement>) {
      const inicio = toque.current
      toque.current = null
      if (!inicio) return
      if (evento.pointerType === 'mouse') return sessao.alternar()
      const { left, width } = evento.currentTarget.getBoundingClientRect()
      if (inicio.tocava) sessao.tocar()
      if (evento.timeStamp - inicio.quando > SEGURAR) return
      if (evento.clientX - left < width * 0.32) sessao.anterior()
      else if (inicio.terminou) sessao.alternar()
      else sessao.proxima()
    },
    onPointerCancel() {
      if (toque.current?.tocava) sessao.tocar()
      toque.current = null
    },
    onContextMenu: (evento: { preventDefault: () => void }) => evento.preventDefault(),
  }
}
