import type { Metadata } from 'next'
import { Suspense } from 'react'
import { EDICAO, MARCA } from '@/dominio/marca'
import { appConfigurado } from '@/servidor/app'
import { Marca } from '@/telas/Marca'
import { Rodape } from '@/telas/Rodape'
import { AvisoDaEntrada } from '@/telas/inicio/AvisoDaEntrada'
import { Faixas } from '@/telas/inicio/Faixas'
import { Ficha } from '@/telas/inicio/Ficha'
import { Formulario } from '@/telas/inicio/Formulario'
import { Partitura } from '@/telas/inicio/Partitura'
import { Perguntas } from '@/telas/inicio/Perguntas'
import { Vitrine } from '@/telas/inicio/Vitrine'
import estilos from '@/telas/inicio/inicio.module.css'

/** Nas buscas aparecem as palavras que as pessoas digitam. Na prévia do link continua a frase da marca, que vem do layout. */
export const metadata: Metadata = {
  title: { absolute: `Retrospectiva GitHub ${EDICAO}: Wrapped em vídeo | ${MARCA}` },
  description: `Digite o seu usuário e veja a sua retrospectiva de ${EDICAO} no GitHub em vídeo, com a sua foto e a música dos seus dias de código. De graça e sem cadastro.`,
  alternates: { canonical: '/' },
}

export default function Inicio() {
  return (
    <div className={estilos.pagina}>
      <Ficha />
      <header className={estilos.cabecalho}><Marca /></header>
      <main>
        <section className={estilos.heroi}>
          <div>
            <h1 aria-label={`Aperta o play no seu ${EDICAO}.`}>Ape<span>r</span>ta o play no seu {EDICAO}.</h1>
            <p className={estilos.resumo}>
              A retrospectiva do seu GitHub em um filme de até 45 segundos, com a sua foto na capa, as cores dela em cada
              cena e uma música feita com os seus dias de código.
            </p>
            <Formulario />
            {appConfigurado() && (
              <p className={estilos.entrar}>
                {/* Com <Link> o Next buscaria a rota antes do clique, e cada visita abriria uma entrada no GitHub. */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/api/entrar">Entrar com o GitHub</a> também serve. A gente só descobre o seu usuário, sem acesso
                a nada privado.
              </p>
            )}
            <Suspense><AvisoDaEntrada /></Suspense>
          </div>
          <Vitrine />
        </section>

        <Faixas />

        <section className={estilos.musica}>
          <div>
            <h2>A música é sua</h2>
            <p>
              Cada semana do ano é um toque curto, com até três notas: os dias mais cheios dela. O dia da semana escolhe a
              altura: domingo é o mais agudo; sábado, o mais grave. Em cada semana, quanto mais contribuições no dia, mais forte
              ele toca. O tom, os acordes e o instrumento da melodia saem do seu usuário, então cada pessoa recebe uma música diferente.
            </p>
          </div>
          <Partitura />
        </section>

        <div className={estilos.dupla}>
          <section>
            <h2>Repositório privado também conta</h2>
            <p>
              O GitHub soma as contribuições privadas quando você permite: no seu perfil, abra Contribution settings e
              marque Private contributions. Dos repositórios privados, o Repeteco recebe só a quantidade de contribuições,
              nunca o código nem o nome. Por isso, as linguagens do filme saem só dos repositórios públicos.
            </p>
          </section>
          <section>
            <h2>Baixe e poste</h2>
            <p>
              O filme vira um vídeo vertical em Full HD, pronto para Reels, Stories, Shorts e LinkedIn, e cada cena também
              vira imagem. O vídeo é gerado no seu aparelho e não passa por nenhum servidor.
            </p>
          </section>
        </div>

        <Perguntas />
      </main>
      <Rodape />
    </div>
  )
}
