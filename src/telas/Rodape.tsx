import Link from 'next/link'
import estilos from './rodape.module.css'

export function Rodape() {
  return (
    <footer className={estilos.rodape}>
      <p>Feito por <a href="https://github.com/roni200420">Ronier Ferreira</a></p>
      <p>Projeto independente, sem vínculo com o GitHub.</p>
      <p><Link href="/r/privacidade">Privacidade</Link> <a href="/licencas/avisos.txt">Licenças</a></p>
    </footer>
  )
}
