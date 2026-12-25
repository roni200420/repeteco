'use client'

import Link from 'next/link'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Icone } from '../Icones'
import { Parede } from '../Parede'
import estilos from './inicio.module.css'

/** O filme de quem fez o Repeteco, tocando na parede da página de entrada. */
export function Vitrine() {
  const video = useRef<HTMLVideoElement>(null)
  const [tocando, setTocando] = useState(false), [mudo, setMudo] = useState(true)
  const fonte = useCallback(() => video.current, [])

  useLayoutEffect(() => {
    const v = video.current!
    // Quem pediu menos movimento no aparelho decide quando o filme começa.
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) v.play().catch(() => {})
    // Ao sair, o Next só esconde esta página, e o filme daqui tocaria junto com o da pessoa.
    return () => {
      v.pause()
      v.muted = true
      setMudo(true)
    }
  }, [])

  function alternar() {
    if (tocando) video.current!.pause()
    else void video.current!.play()
  }

  function alternarSom() {
    const v = video.current!
    if (v.muted) {
      v.currentTime = 0
      void v.play()
    }
    v.muted = !v.muted
    setMudo(v.muted)
  }

  return (
    <figure className={estilos.vitrine}>
      <Parede fonte={fonte} />
      <div className={estilos.tela}>
        <video
          ref={video} src="/vitrine/filme.mp4" poster="/vitrine/capa.webp" width={540} height={960} muted loop playsInline preload="metadata"
          aria-label="O filme de Ronier Ferreira em 2026: 4.135 contribuições, 56 dias seguidos e um recorde de 80 em um dia."
          onPlay={() => setTocando(true)} onPause={() => setTocando(false)}
        />
        <div className={estilos.controles}>
          <button type="button" onClick={alternar} aria-label={tocando ? 'Pausar o filme' : 'Tocar o filme'}>
            <Icone nome={tocando ? 'pausar' : 'tocar'} />
          </button>
          <button type="button" onClick={alternarSom} className={estilos.ouvir}>
            <Icone nome={mudo ? 'mudo' : 'som'} />
            {mudo ? 'Ouvir' : 'Tirar o som'}
          </button>
        </div>
      </div>
      <figcaption>
        O 2026 de <Link href="/roni200420" prefetch={false}>Ronier Ferreira</Link>, que fez o Repeteco.
      </figcaption>
    </figure>
  )
}
