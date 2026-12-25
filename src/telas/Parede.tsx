'use client'

import { useEffect, useRef } from 'react'
import estilos from './parede.module.css'

type Imagem = HTMLVideoElement | HTMLCanvasElement

const INTERVALO = 90
/** Tamanho da parede em relação ao filme. Precisa ser igual ao do CSS. */
const PAREDE = { largura: 3.4, altura: 1.9 }
const COPIAS = 20
/** A margem transparente da amostra: sem ela, cada cópia deixaria um degrau na parede. */
const MARGEM = 1

/**
 * A parede em volta do filme, acesa por ele. Cópias minúsculas da tela, cada uma maior e mais fraca que a anterior,
 * somam a luz que escapa das bordas.
 */
export function Parede({ fonte }: { fonte: () => Imagem | null }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const tela = ref.current!, parede = tela.getContext('2d')!
    const amostra = document.createElement('canvas').getContext('2d')!
    amostra.canvas.width = 9 + MARGEM * 2
    amostra.canvas.height = 16 + MARGEM * 2
    amostra.imageSmoothingQuality = 'high'
    let acesa = false

    const acender = () => {
      const imagem = fonte()
      if (!imagem || document.hidden || !tela.clientWidth) return
      if (imagem instanceof HTMLVideoElement && imagem.readyState < 2) return
      // A luz demora um pouco a mudar, como numa parede de verdade.
      amostra.globalAlpha = acesa ? 0.24 : 1
      amostra.drawImage(imagem, MARGEM, MARGEM, 9, 16)

      const { width, height } = tela
      parede.globalCompositeOperation = 'copy'
      for (let i = 0; i < COPIAS; i++) {
        const k = i / (COPIAS - 1)
        const w = (width / PAREDE.largura) * (1.3 + 2 * k ** 1.4), h = (height / PAREDE.altura) * (1.16 + 0.7 * k ** 1.4)
        // As vinte somam 0,9: a parede nunca brilha mais que o filme, nem em volta de uma cena clara.
        parede.globalAlpha = 0.074 * (1 - k) + 0.008
        parede.drawImage(amostra.canvas, (width - w) / 2, (height - h) / 2, w, h)
        parede.globalCompositeOperation = 'lighter'
      }
      acesa = true
      tela.dataset.acesa = ''
    }
    const relogio = setInterval(acender, INTERVALO)
    return () => clearInterval(relogio)
  }, [fonte])

  return <canvas ref={ref} className={estilos.parede} width={102} height={101} aria-hidden="true" />
}
