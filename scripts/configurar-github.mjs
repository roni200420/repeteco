import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, sign } from 'node:crypto'
import { on, once } from 'node:events'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { parseArgs } from 'node:util'

/**
 * Cria o GitHub App do site, guarda as credenciais na Vercel e publica. São dois cliques no navegador:
 *   node scripts/configurar-github.mjs --conta seu-login --site https://seu-site.vercel.app
 * As credenciais ficam só na memória: chegam do GitHub e seguem pela entrada padrão do comando da Vercel.
 */
const PROJETO = path.resolve(import.meta.dirname, '..')
const MEUS_APPS = 'https://github.com/settings/apps'
const RECOMECO = `Apague o app recém-criado em ${MEUS_APPS} e rode de novo.`
const UMA_HORA = 60 * 60_000

try {
  const { conta, site, trocar } = lerOpcoes()
  conferirVercel(trocar)
  const app = await criarApp(site, conta)
  const instalacao = await esperarInstalacao(app)
  // Daqui em diante, Ctrl+C só derruba o comando da Vercel, e o script ainda conta o que ficou pela metade.
  process.on('SIGINT', () => {})
  guardar(app, instalacao)
  publicar(site)
  if (trocar) console.log(`Falta só apagar o app antigo em ${MEUS_APPS}`)
} catch (erro) {
  console.error(`\n${erro.message}`)
  process.exitCode = 1
}

function lerOpcoes() {
  try {
    const { values } = parseArgs({
      options: {
        conta: { type: 'string', default: '' },
        site: { type: 'string', default: '' },
        trocar: { type: 'boolean' },
      },
    })
    const { origin, protocol } = new URL(values.site)
    // Um "@login" só seria recusado depois de o app existir.
    if (protocol === 'https:' && /^[\w-]*$/.test(values.conta)) return { ...values, site: origin }
  } catch {
    // Opção desconhecida, valor faltando ou endereço torto: a resposta é a mesma.
  }
  throw new Error('Uso: node scripts/configurar-github.mjs --site https://... [--conta login] [--trocar]')
}

/** Vem antes de tudo, para um problema na Vercel não deixar um app perdido no GitHub. */
function conferirVercel(trocar) {
  if (!existsSync(path.join(PROJETO, '.vercel', 'project.json'))) {
    throw new Error('Este projeto ainda não está ligado à Vercel. Rode "vercel link" na pasta dele e tente de novo.')
  }
  const { status, stdout } = vercel('env ls --environment production', { stdio: ['ignore', 'pipe', 'inherit'] })
  if (status !== 0) {
    throw new Error('A Vercel não respondeu, e o motivo está logo acima. Pode faltar "npm i -g vercel" ou "vercel login".')
  }
  // É a última a ser guardada: se está lá, as outras também estão.
  if (stdout.includes('GITHUB_APP_INSTALLATION_ID') && !trocar) {
    throw new Error([
      'Este projeto já tem um GitHub App, e nada foi mudado.',
      'Para trocar, rode de novo com --trocar e dê outro nome ao app na página do GitHub.',
    ].join('\n'))
  }
}

/** Leva a pessoa ao GitHub, troca o código da volta pelo app e deixa a aba na página de instalação. */
async function criarApp(site, conta) {
  const { codigo, resposta } = await irAoGitHub(site)
  try {
    const app = await trocarCodigo(codigo, conta)
    resposta.writeHead(303, { location: paginaDeInstalacao(app) }).end()
    return app
  } catch (erro) {
    resposta.writeHead(502).end('Não deu certo. A explicação está no terminal.')
    throw erro
  }
}

/** Abre o cadastro preenchido no navegador e espera a volta em uma porta que só esta máquina alcança. */
async function irAoGitHub(site) {
  const servidor = createServer().listen(0, '127.0.0.1')
  // Uma conexão que o navegador deixe aberta não pode segurar o fim do script.
  servidor.on('connection', (conexao) => conexao.unref())
  await once(servidor, 'listening')
  const local = `http://127.0.0.1:${servidor.address().port}`
  const estado = randomBytes(24).toString('base64url')
  const pagina = formulario(cadastro(site, `${local}/volta`), estado)

  abrirNavegador(`${local}/${estado}`)
  console.log('\n1 de 2. No navegador, dê ao app um nome que ninguém usa e aperte "Create GitHub App".')
  console.log(`Se a página não abriu, ou se você precisou entrar no GitHub antes, abra:\n${local}/${estado}`)
  const volta = await receberVolta(servidor, pagina, estado)
  servidor.close()
  return volta
}

/** Só quem conhece o estado abre a página ou conclui a volta. Sem isso, outro programa entregaria um app dele. */
async function receberVolta(servidor, pagina, estado) {
  for await (const [pedido, resposta] of on(servidor, 'request')) {
    const [caminho, parametros] = pedido.url.split('?')
    const volta = new URLSearchParams(parametros)
    resposta.setHeader('content-type', 'text/html; charset=utf-8').setHeader('cache-control', 'no-store')
    if (caminho === `/${estado}`) resposta.end(pagina)
    else if (caminho === '/volta' && volta.get('state') === estado) return { codigo: volta.get('code'), resposta }
    else resposta.writeHead(400).end('Pedido recusado.')
  }
}

/** Sem permissão e sem evento nenhum. Também não há webhook: só de citar um, o GitHub exige o endereço dele. */
function cadastro(site, volta) {
  return {
    name: 'Repeteco App',
    url: site,
    description: 'Transforma o seu ano de contribuições no GitHub em um filme de até 45 segundos, com música.',
    redirect_url: volta,
    callback_urls: [`${site}/api/entrar/volta`, 'http://127.0.0.1:3000/api/entrar/volta'],
    public: true,
    request_oauth_on_install: false,
    default_permissions: {},
  }
}

/** O GitHub só recebe o cadastro por um formulário do navegador. Este se envia sozinho. */
function formulario(dados, estado) {
  const valor = JSON.stringify(dados).replace(/[&<"]/g, (letra) => `&#${letra.charCodeAt(0)};`)
  return `<!doctype html>
<html lang="pt-BR">
<title>Repeteco</title>
<form method="post" action="${MEUS_APPS}/new?state=${estado}">
<input type="hidden" name="manifest" value="${valor}">
<button>Continuar no GitHub</button>
</form>
<script>document.forms[0].submit()</script>
</html>`
}

/** O código vale uma vez, e esta resposta é a única em que o GitHub mostra a chave do app. */
async function trocarCodigo(codigo, conta) {
  const { corpo: app } = await pedir(`/app-manifests/${encodeURIComponent(codigo)}/conversions`, { method: 'POST' })
  if (!app) throw new Error(`O GitHub não entregou as credenciais do app.\n${RECOMECO}`)
  if (conta && app.owner.login.toLowerCase() !== conta.toLowerCase()) {
    throw new Error(`O app foi criado na conta ${app.owner.login}, que é a do navegador, e não na ${conta}.\n${RECOMECO}`)
  }
  return app
}

function paginaDeInstalacao({ slug }) {
  return `https://github.com/apps/${slug}/installations/new`
}

async function esperarInstalacao(app) {
  console.log(`\n2 de 2. App criado na conta ${app.owner.login}. Na mesma aba, escolha essa conta e aperte "Install".`)
  console.log(`Se a aba fechou, abra:\n${paginaDeInstalacao(app)}`)
  const limite = performance.now() + UMA_HORA
  let hora = Date.now()
  while (performance.now() < limite) {
    const authorization = `Bearer ${cracha(app, hora)}`
    const resposta = await pedir(`/users/${app.owner.login}/installation`, { headers: { authorization } })
    if (resposta.corpo) return String(resposta.corpo.id)
    // O GitHub recusa crachá com a hora errada. Se o relógio daqui não presta, a próxima tentativa usa o dele.
    hora = resposta.hora
    await esperar(3_000)
  }
  throw new Error(`Passou uma hora e o app não foi instalado.\n${RECOMECO}`)
}

/** O mesmo crachá de src/servidor/app.ts, que o Node sozinho não consegue importar por causa do atalho "@/". */
function cracha({ client_id: id, pem }, agora) {
  const segundos = Math.floor(agora / 1000)
  const parte = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const corpo = `${parte({ alg: 'RS256', typ: 'JWT' })}.${parte({ iat: segundos - 60, exp: segundos + 540, iss: id })}`
  return `${corpo}.${sign('RSA-SHA256', Buffer.from(corpo), pem).toString('base64url')}`
}

/** O corpo vem nulo quando algo falha, sem o motivo: um erro de leitura citaria um pedaço das credenciais. */
async function pedir(caminho, opcoes) {
  const headers = {
    accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10', 'user-agent': 'repeteco', ...opcoes.headers,
  }
  try {
    const resposta = await fetch(`https://api.github.com${caminho}`, { ...opcoes, headers, signal: AbortSignal.timeout(30_000) })
    const corpo = await resposta.json()
    return { corpo: resposta.ok ? corpo : null, hora: Date.parse(resposta.headers.get('date')) }
  } catch {
    return { corpo: null, hora: Date.now() }
  }
}

/** As variáveis que src/servidor/app.ts lê. Só no fim, para uma desistência não misturar as novas com as antigas. */
function guardar(app, instalacao) {
  console.log('\nApp instalado. Guardando as credenciais na Vercel. Leva alguns segundos.')
  const variaveis = {
    GITHUB_APP_CLIENT_ID: app.client_id,
    GITHUB_APP_CLIENT_SECRET: app.client_secret,
    GITHUB_APP_PRIVATE_KEY_B64: Buffer.from(app.pem).toString('base64'),
    GITHUB_APP_INSTALLATION_ID: instalacao,
  }
  for (const [nome, valor] of Object.entries(variaveis)) {
    const { status, stderr } = vercel(`env add ${nome} --environment production --sensitive --force --yes`, { input: valor })
    if (status !== 0) {
      // O motivo ajuda, mas uma credencial repetida nele não pode ir para a tela.
      const motivo = stderr.replace(/\S{20,}/g, '…').trim()
      throw new Error(`A Vercel não guardou ${nome}:\n${motivo}\n${RECOMECO}`)
    }
  }
}

function publicar(site) {
  console.log('\nPublicando esta pasta em produção, para o site usar as credenciais.')
  const { status } = vercel('--prod', { stdio: 'inherit' })
  if (status !== 0) throw new Error('As credenciais estão guardadas, mas a publicação falhou. Rode "vercel --prod" de novo.')
  console.log(`\nPronto. Experimente entrar com o GitHub em ${site}`)
}

/** No Windows "vercel" é um arquivo .cmd, que só abre pelo shell. Por isso a linha leva só textos fixos daqui. */
function vercel(comando, opcoes) {
  return spawnSync(`vercel ${comando}`, { cwd: PROJETO, shell: true, encoding: 'utf8', ...opcoes })
}

function abrirNavegador(endereco) {
  const comando = { win32: 'explorer.exe', darwin: 'open' }[process.platform] ?? 'xdg-open'
  const processo = spawn(comando, [endereco], { detached: true, stdio: 'ignore' })
  // Se nada abrir, o endereço está no terminal.
  processo.on('error', () => {})
  processo.unref()
}
