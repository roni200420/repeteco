'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { lerLogin, loginValido } from '@/dominio/login'
import estilos from './inicio.module.css'

/** O ano é pedido junto com a página do filme, e não só depois que o código dela chega. */
function adiantar(login: string) {
  globalThis.anoAdiantado = fetch(`/api/ano/${login}`).catch(() => {})
}

export function Formulario() {
  const router = useRouter(), campo = useRef<HTMLInputElement>(null)
  const aviso = useRef<HTMLParagraphElement>(null)
  const [erro, setErro] = useState(''), [abrindo, setAbrindo] = useState(false)

  // Ao sair, o Next só esconde esta página. Quem voltar precisa achar o botão livre.
  useLayoutEffect(() => () => setAbrindo(false), [])

  // Em uma conexão lenta dá para enviar antes de o JavaScript chegar, e aí o usuário vem no endereço.
  useEffect(() => {
    const login = lerLogin(new URLSearchParams(location.search).get('usuario') ?? '')
    if (!loginValido(login)) return
    adiantar(login)
    router.replace(`/${login}`)
  }, [router])

  // Em um celular pequeno o aviso nasce abaixo do fim da tela.
  useEffect(() => {
    if (erro) aviso.current!.scrollIntoView({ block: 'nearest' })
  }, [erro])

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    const login = lerLogin(campo.current!.value)
    if (!loginValido(login)) {
      setErro(login
        ? 'O usuário só tem letras sem acento, números e hífen. É o que aparece no endereço do seu perfil.'
        : 'Digite o seu usuário para começar.')
      campo.current!.focus()
      return
    }
    setErro('')
    setAbrindo(true)
    adiantar(login)
    router.push(`/${login}`)
  }

  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <label htmlFor="usuario">Seu usuário no GitHub</label>
      <div className={estilos.linha}>
        <span className={estilos.campo}>
          <span aria-hidden="true">@</span>
          <input
            ref={campo} id="usuario" name="usuario" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off"
            spellCheck={false} enterKeyHint="go" aria-invalid={erro !== ''} aria-describedby="erro-do-usuario"
          />
        </span>
        <button type="submit" className={estilos.principal} disabled={abrindo}>{abrindo ? 'Abrindo' : 'Ver meu ano'}</button>
      </div>
      <p ref={aviso} id="erro-do-usuario" className={estilos.erro} role="alert">{erro}</p>
    </form>
  )
}
