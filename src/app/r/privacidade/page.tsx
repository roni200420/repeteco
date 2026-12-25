import type { Metadata } from 'next'
import Link from 'next/link'
import { AUTOR, MARCA } from '@/dominio/marca'
import { appConfigurado } from '@/servidor/app'
import { Marca } from '@/telas/Marca'
import { Rodape } from '@/telas/Rodape'
import estilos from './privacidade.module.css'

export const metadata: Metadata = {
  title: 'Privacidade',
  description: `O que o ${MARCA} lê do seu perfil público no GitHub, por quanto tempo guarda e o que é feito só no seu aparelho.`,
  alternates: { canonical: '/r/privacidade' },
}

export default function Privacidade() {
  return (
    <>
      <main className={estilos.texto}>
        <Link href="/" aria-label="Repeteco, página inicial"><Marca /></Link>
        <h1>Privacidade</h1>

        <h2>O que o Repeteco lê</h2>
        <p>
          Só o que qualquer pessoa vê no seu perfil público do GitHub: nome, foto, data de criação da conta, quantidade de
          contribuições por dia, os totais do ano (commits, issues, pull requests e revisões) e os repositórios públicos em
          que você mexeu, com as linguagens de cada um. Se você marcou Private contributions no seu perfil, a quantidade
          inclui as privadas. Código, mensagens de commit e nomes de repositórios privados nunca chegam aqui.
        </p>
        <p>
          Para montar o filme, o seu navegador busca a foto direto no GitHub. Se o nosso servidor não conseguir os números do
          ano, o navegador busca lá também. Nesses pedidos o GitHub recebe o seu endereço IP, o endereço deste site e o
          perfil que você abriu. A Vercel, que hospeda o Repeteco, também recebe o seu IP.
        </p>

        <h2>O que fica guardado</h2>
        <p>
          Não existe banco de dados nem cadastro. Esses dados ficam em um cache temporário por até meia hora, para o
          GitHub não receber o mesmo pedido várias vezes, e depois perdem a validade.
        </p>

        {appConfigurado() && (
          <>
            <h2>Entrar com o GitHub</h2>
            <p>
              A entrada serve só para descobrir o seu usuário e não dá acesso a nada privado. O acesso é devolvido ao GitHub
              no mesmo instante, e nenhum cookie fica no seu navegador depois.
            </p>
          </>
        )}

        <h2>O vídeo e as imagens</h2>
        <p>
          São feitos no seu aparelho, e nenhum deles é enviado para cá. Só a prévia que aparece quando alguém compartilha o
          link é desenhada no servidor, com nome, foto e total, e vale por até uma hora e meia.
        </p>

        <h2>Não quero aparecer</h2>
        <p>
          O filme só mostra dados públicos, e as páginas dos filmes são marcadas para não aparecer em buscas. Mesmo assim, se quiser que o seu
          usuário deixe de funcionar aqui, fale com <a href={AUTOR.perfil}>{AUTOR.nome}</a> pelo contato que está no perfil.
        </p>
      </main>
      <Rodape />
    </>
  )
}
