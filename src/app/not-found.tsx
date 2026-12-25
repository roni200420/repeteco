import type { Metadata } from 'next'
import Link from 'next/link'
import { ENDERECO } from '@/dominio/marca'
import { Marca } from '@/telas/Marca'
import estilos from '@/telas/filme/sala.module.css'

export const metadata: Metadata = { title: 'Página não encontrada', robots: { index: false } }

export default function NaoEncontrada() {
  return (
    <main className={estilos.falha}>
      <Link href="/" aria-label="Repeteco, página inicial"><Marca /></Link>
      <h1>Essa página não existe</h1>
      <p>O endereço de um filme é o usuário do GitHub: {ENDERECO}/usuario.</p>
      <div><Link href="/" className={estilos.principal}>Digitar um usuário</Link></div>
    </main>
  )
}
