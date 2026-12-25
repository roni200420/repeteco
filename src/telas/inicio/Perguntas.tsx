import { Fragment } from 'react'
import { AUTOR, EDICAO, ENDERECO, MARCA } from '@/dominio/marca'
import estilos from './inicio.module.css'

const PERGUNTAS: [string, string][] = [
  [
    `O que é o ${MARCA}?`,
    `Um GitHub Wrapped em português: a retrospectiva do seu ano no GitHub em forma de filme. É como o Wrapped do Spotify, só que com os seus dias de código. As contribuições de ${EDICAO} viram um vídeo vertical com trilha própria.`,
  ],
  [
    'É a retrospectiva oficial do GitHub?',
    `Não. É um projeto independente, feito por ${AUTOR.nome}, sem vínculo com o GitHub nem com o Spotify.`,
  ],
  [
    'Como fazer a retrospectiva do GitHub?',
    'Digite o seu usuário do GitHub no começo da página, clique em Ver meu ano e aperte Tocar. Em Salvar e compartilhar, dá para gerar o vídeo e baixar qualquer cena como imagem.',
  ],
  ['Precisa pagar ou criar conta?', 'Não. É de graça, e basta o usuário do GitHub.'],
  [
    'Dá para ver o ano de outra pessoa?',
    `Dá. Digite o usuário dela no começo da página ou abra ${ENDERECO}/usuario. O filme usa só dados públicos, e as páginas dos filmes são marcadas para não aparecer em buscas.`,
  ],
  [
    `Já dá para fazer a retrospectiva de ${EDICAO}?`,
    `Já. O filme conta de 1º de janeiro a 31 de dezembro de ${EDICAO}. Enquanto ${EDICAO} não acaba, ele vai até o dia da visita, e os dias novos entram quando você voltar.`,
  ],
]

export function Perguntas() {
  return (
    <section className={estilos.perguntas} aria-labelledby="perguntas">
      <h2 id="perguntas">Perguntas</h2>
      <div>
        {PERGUNTAS.map(([pergunta, resposta]) => (
          <Fragment key={pergunta}>
            <h3>{pergunta}</h3>
            <p>{resposta}</p>
          </Fragment>
        ))}
      </div>
    </section>
  )
}
