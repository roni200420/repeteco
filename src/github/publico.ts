import { FalhaDoGitHub } from '@/dominio/falha'
import { calendarioValido, converterPublico, type CalendarioPublico, type DadosPublicos } from '@/dominio/publico'
import type { AnoDeCodigo } from '@/dominio/tipos'

/**
 * O ano de alguém com o que o GitHub entrega a qualquer visitante, sem credencial. Serve no navegador e no servidor.
 * Só as linguagens podem faltar, e quem vai guardar a resposta para os próximos pede `tudoOuNada`.
 */
export async function buscarAnoPublico(
  login: string, ano: number, sinal?: AbortSignal, { tudoOuNada = false } = {},
): Promise<AnoDeCodigo> {
  const usuario = encodeURIComponent(login)
  const [perfil, repositorios, calendario] = await Promise.all([
    publico<DadosPublicos['usuario'] & { type: string }>(`https://api.github.com/users/${usuario}`, sinal),
    publico<DadosPublicos['repositorios']>(
      `https://api.github.com/users/${usuario}/repos?type=owner&sort=pushed&per_page=100`, sinal,
    ).catch((falha) => {
      if (tudoOuNada) throw falha
      return []
    }),
    buscarCalendario(login, sinal).catch((falha) => falha as Error),
  ])
  if (perfil.type === 'Organization') throw new FalhaDoGitHub('organizacao')
  if (calendario instanceof Error) throw calendario
  // Ele alcança só as últimas 53 semanas. Em janeiro faltaria o começo do ano, e os números sairiam errados.
  if (calendario.weeks[0].first_day > `${ano}-01-01`) throw new FalhaDoGitHub('credencial', 'O calendário público já não alcança o começo do ano')
  const convertido = converterPublico({ usuario: perfil, repositorios, calendario }, ano)
  if (convertido.dias.every((n) => n === 0)) throw new FalhaDoGitHub('vazio')
  return convertido
}

/** O calendário que aparece no perfil da pessoa. */
export async function buscarCalendario(login: string, sinal?: AbortSignal): Promise<CalendarioPublico> {
  const calendario = await publico<unknown>(`https://github.com/${encodeURIComponent(login)}.contribs`, sinal)
  if (!calendarioValido(calendario)) throw new FalhaDoGitHub('indisponivel', 'O calendário veio em outro formato')
  return calendario
}

async function publico<T>(endereco: string, sinal?: AbortSignal): Promise<T> {
  // Sem cookie. No navegador, o GitHub ainda vê o IP da pessoa e o endereço do site, no cabeçalho Origin.
  const resposta = await pedir(endereco, { credentials: 'omit', signal: sinal })
  // Se a conexão cai no meio da resposta, a culpa não é do aparelho de quem está vendo.
  if (resposta.ok) return await resposta.json().catch((erro) => { throw new FalhaDoGitHub('indisponivel', String(erro)) })
  if (resposta.status === 404) throw new FalhaDoGitHub('inexistente')
  if (resposta.status === 403 || resposta.status === 429) throw new FalhaDoGitHub('limite')
  throw new FalhaDoGitHub('indisponivel', `GitHub respondeu ${resposta.status}`)
}

/** Falta de rede vira FalhaDoGitHub. Desistência continua desistência. */
export async function pedir(endereco: string, opcoes: RequestInit): Promise<Response> {
  try {
    return await fetch(endereco, opcoes)
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') throw erro
    throw new FalhaDoGitHub('indisponivel', String(erro))
  }
}
