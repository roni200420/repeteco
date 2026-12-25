'use client'

import Link from 'next/link'
import estilos from '@/telas/filme/sala.module.css'

export default function Erro({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className={estilos.falha}>
      <h1>Algo saiu do ritmo</h1>
      <p>A página encontrou um problema que não esperávamos.</p>
      <div>
        <button type="button" className={estilos.principal} onClick={retry}>Tentar de novo</button>
        <Link href="/" className={estilos.secundario}>Voltar ao início</Link>
      </div>
    </main>
  )
}
