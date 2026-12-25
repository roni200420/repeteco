# Repeteco

[![CI](https://github.com/roni200420/repeteco/actions/workflows/ci.yml/badge.svg)](https://github.com/roni200420/repeteco/actions/workflows/ci.yml)

Um GitHub Wrapped em português: a retrospectiva do seu ano em um filme de até 45 segundos, com a sua foto na capa, as cores dela em cada cena e uma música feita com os seus dias de código. Abra **[repetecogit.com](https://repetecogit.com)**, digite o usuário e aperte o play, ou comece pelo **[filme de quem fez](https://repetecogit.com/roni200420)**. Depois dá para baixar o filme em MP4 vertical e qualquer cena como imagem para story ou feed.

[![As nove cenas do filme, da capa com a foto aos créditos, e a marca do Repeteco](docs/cenas.jpg)](https://repetecogit.com/roni200420)

Feito com Next.js 16, React 19 e TypeScript, com WebGL2 e Web Audio direto, sem biblioteca de 3D, de animação ou de som. O [Mediabunny](https://mediabunny.dev) monta o MP4, o sharp monta a prévia do link e o Vitest cuida dos testes. Esta edição conta 2026.

## O que tem

- **As cores saem da foto.** As cores mais vivas da foto de perfil viram três lâmpadas, e todas as cenas são iluminadas só por elas. Quando a foto tem pouca cor, as linguagens completam. Duas pessoas nunca recebem o mesmo filme.
- **O ano é uma partitura.** Cada semana é um passo, os dias mais cheios dela tocam juntos e o dia da semana escolhe a nota. O tom, os acordes e o instrumento da melodia saem do usuário.
- **Onze estilos.** A penúltima cena diz que artista você foi: Metrônomo para quem programou quase todo dia, Grand finale para quem deixou o melhor para o fim, Volta aos palcos para quem parou e voltou.
- **Nada de zero.** Uma cena só entra quando tem o que contar. Quem não teve uma sequência ou uma linguagem recebe um filme um pouco mais curto, e não um "0" de fim de ano.
- **Trabalho privado conta.** Se a pessoa marcou *Private contributions* no perfil, a quantidade diária já vem somada. Código e nomes de repositórios privados nunca passam por aqui.
- **Vídeo feito no aparelho.** O MP4 (1080 × 1920, 30 quadros por segundo, H.264 e AAC) é montado no navegador de quem assiste. Nada é enviado para um servidor.
- **Sem cadastro e sem banco de dados.** O único estado é um cache temporário de dados públicos.

## Como rodar

Precisa do Node 24.

```bash
npm install
npm run dev      # http://127.0.0.1:3000
npm test         # regras, conversão dos dados, servidor, navegador, filme e música (Vitest)
npm run lint
npm run build    # checagem de tipos e build de produção
```

Funciona sem nenhuma chave, com o que o GitHub mostra a qualquer visitante. São três limites:

- O GitHub aceita 60 consultas por hora de cada rede, e cada filme usa duas.
- O filme é de um ano só, o de `EDICAO`, em `src/dominio/marca.ts` (hoje, 2026), e o calendário público só alcança as últimas 53 semanas. Na primeira semana de janeiro ele já não tem o ano inteiro, e os filmes param de abrir até `EDICAO` mudar para o ano novo.
- Pull requests, revisões, repositórios e trabalho privado não vêm separados. Três dos onze estilos (Em turnê, Feat. garantido e Artista de estúdio) não aparecem.

Um GitHub App sem nenhuma permissão resolve os três, mas o filme continua sendo só do ano de `EDICAO`. Para usar um no seu computador, [crie o app](https://github.com/settings/apps/new) com `http://127.0.0.1:3000/api/entrar/volta` em Callback URL e o webhook desligado, instale-o na sua conta e ponha as [quatro variáveis](#como-publicar-uma-cópia) em um arquivo `.env.local`, que o git ignora. A chave em base64 sai do arquivo `.pem` que o GitHub entrega: `node -p "fs.readFileSync('chave.pem', 'base64')"`.

## Como está organizado

```
assets/         fontes em TTF, para a prévia do link que o servidor desenha
docs/           a imagem deste README
public/         fontes do site, a amostra da página inicial e as licenças de terceiros
scripts/        cria o GitHub App, guarda as credenciais na Vercel e publica o site
src/
  dominio/      regras puras, sem navegador: resumo do ano, roteiro, estilos, conversão dos dados
  filme/        o filme em WebGL2: uma função que desenha qualquer instante
    motor/      placa de vídeo, luz, vidro, foto e letras
    cenas/      as nove cenas
  musica/       a trilha, composta e gravada no navegador
  video/        a gravação do MP4
  navegador/    carrega os dados, monta o filme e cuida de tocar, gravar e compartilhar
  github/       leitura do que é público no GitHub, no navegador ou no servidor
  servidor/     GitHub App, entrada, cache e a prévia do link
  telas/        a página de entrada e o tocador, em React
  app/          rotas do Next.js; a página fixa fica em r/, porque /nome é o filme de um usuário
```

Decisões que valem citar, cada uma com o arquivo onde ela está:

- **[O filme é uma função do tempo.](src/filme/Filme.ts)** `desenhar(segundos)` devolve sempre o mesmo quadro. O tocador, o vídeo e as imagens usam a mesma função, então o que a pessoa vê é o que ela baixa.
- **[O relógio é o do som.](src/filme/Tocador.ts)** Com música, cada quadro é escolhido pela posição do áudio, e a imagem cai em cima da batida mesmo quando o aparelho engasga.
- **[A resolução se adapta.](src/filme/calibrar.ts)** O filme mede o aparelho antes de começar e reduz a tela se precisar. O vídeo sai sempre em Full HD.
- **[GitHub App sem permissões no lugar de um token pessoal.](src/servidor/app.ts)** Se a credencial vazar, ela só lê o que já é público. A [entrada](src/servidor/entrada.ts) serve para descobrir o usuário, e o acesso é devolvido na hora.
- **[O total é o do perfil.](src/dominio/publico.ts)** A API do GitHub deixa de fora algumas contribuições, até 5% do ano nos perfis testados. O servidor acerta cada dia pelo calendário público, que é o que a pessoa vê, e usa a API para o que ele ainda não contou.
- **[Página estática, dados no navegador.](src/app/%5Blogin%5D/page.tsx)** O HTML vem pronto da CDN e já pede os números, antes de o resto do código chegar. A resposta fica até meia hora em cache.

## Como publicar uma cópia

Antes, troque o que é do autor. O domínio (`ENDERECO`), o nome e o contato (`AUTOR`) e o endereço do código (`CODIGO`) ficam em `src/dominio/marca.ts`; o contato aparece na página de privacidade, para quem não quer que o filme do seu usuário abra. A amostra da página inicial, em `src/telas/inicio/`, e as imagens e o vídeo citados na [licença](#licença) são trocados à mão.

Com a CLI da Vercel instalada e a pasta ligada ao seu projeto (`vercel link`), rode uma vez, com o endereço do seu site:

```bash
node scripts/configurar-github.mjs --conta seu-usuario --site https://seu-projeto.vercel.app
```

O script abre o GitHub para você criar um GitHub App **sem nenhuma permissão**, com um nome que ninguém usa. Depois ele grava as quatro variáveis direto no projeto da Vercel, sem mostrar segredo no terminal, e **publica esta pasta em produção**: rode só quando ela estiver pronta para ir ao ar. É isso que liga o botão **Entrar com o GitHub**.

| Variável | O que é |
|---|---|
| `GITHUB_APP_CLIENT_ID` | identificador do app |
| `GITHUB_APP_CLIENT_SECRET` | segredo usado na entrada com o GitHub |
| `GITHUB_APP_PRIVATE_KEY_B64` | chave que assina os pedidos do servidor, em base64 |
| `GITHUB_APP_INSTALLATION_ID` | instalação usada para ler os dados públicos: o número no fim do endereço da página dela |

Para trocar de domínio depois, ponha o novo no lugar do antigo no projeto da Vercel, cadastre `https://<domínio>/api/entrar/volta` no GitHub App, mude `ENDERECO` e publique de novo com `vercel --prod`.

## Licença

O código é MIT. As imagens e o vídeo com a foto de Ronier Ferreira (`docs/`, `public/vitrine/` e `src/app/opengraph-image.jpg`) ficam de fora: quem copiar o projeto deve trocá-los pelos seus. As partes de terceiros estão em [public/licencas/avisos.txt](public/licencas/avisos.txt).

Feito por [Ronier Ferreira](https://github.com/roni200420). Projeto independente, sem vínculo com o GitHub.
