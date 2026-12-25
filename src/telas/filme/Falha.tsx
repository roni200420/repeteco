import Link from 'next/link'
import type { ReactNode } from 'react'
import { EDICAO } from '@/dominio/marca'
import type { MotivoDaSessao } from '@/navegador/Sessao'
import { Marca } from '../Marca'
import estilos from './sala.module.css'

const AVISOS: Record<MotivoDaSessao, (usuario: ReactNode) => { titulo: ReactNode; texto: string; deNovo?: boolean }> = {
  inexistente: (usuario) => ({
    titulo: <>Não achamos {usuario} no GitHub</>,
    texto: 'Confira se digitou certo. O usuário é o que aparece no endereço do perfil: github.com/usuario.',
  }),
  organizacao: (usuario) => ({
    titulo: <>{usuario} é uma organização</>,
    texto: 'O Repeteco só faz filme de pessoas. Digite o usuário de alguém que programa nela.',
  }),
  vazio: (usuario) => ({
    titulo: <>{usuario} não tem contribuições públicas em {EDICAO}</>,
    texto: 'Se o código é fechado, abra seu perfil no GitHub, clique em Contribution settings e marque Private contributions. Depois espere alguns minutos e tente de novo.',
    deNovo: true,
  }),
  limite: () => ({
    titulo: 'O GitHub pediu uma pausa',
    texto: 'Saíram pedidos demais desta rede em pouco tempo. O GitHub libera de novo em até uma hora. Se tiver pressa, use outra rede, como a do celular.',
    deNovo: true,
  }),
  credencial: () => ({
    titulo: 'O GitHub não entregou o ano inteiro',
    texto: `A página pública dele só mostra as últimas 53 semanas, e o começo de ${EDICAO} já ficou de fora. O problema é do site, e não do seu perfil.`,
    deNovo: true,
  }),
  indisponivel: () => indisponivel,
  semWebgl: () => ({
    titulo: 'Este navegador não consegue desenhar o filme',
    texto: 'O filme usa a placa de vídeo. Abra este endereço no Chrome, no Edge ou no Safari atualizado.',
    deNovo: true,
  }),
}

const indisponivel = { titulo: 'O GitHub não respondeu', texto: 'Confira sua conexão e tente de novo.', deNovo: true }

export function Falha({ login, motivo, tentarDeNovo }: { login: string; motivo: MotivoDaSessao; tentarDeNovo: () => void }) {
  const { titulo, texto, deNovo } = AVISOS[motivo](<span className={estilos.usuario}>@{login}</span>)
  return (
    <main className={estilos.falha}>
      <Link href="/" aria-label="Repeteco, página inicial"><Marca /></Link>
      <h1>{titulo}</h1>
      <p role="alert">{texto}</p>
      <div>
        {deNovo && <button type="button" className={estilos.principal} onClick={tentarDeNovo}>Tentar de novo</button>}
        <Link href="/" className={deNovo ? estilos.secundario : estilos.principal}>Digitar outro usuário</Link>
      </div>
    </main>
  )
}
