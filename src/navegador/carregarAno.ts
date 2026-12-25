import { FalhaDoGitHub, type MotivoDaFalha } from '@/dominio/falha'
import { loginValido } from '@/dominio/login'
import type { AnoDeCodigo } from '@/dominio/tipos'
import { buscarAnoPublico, pedir } from '@/github/publico'

declare global {
  /** O pedido que saiu antes deste código chegar: do HTML da página do filme ou do formulário da página inicial. */
  var anoAdiantado: Promise<Response | void> | undefined
}

/** Quando a culpa não é do usuário digitado, vale tentar pelo próprio navegador. */
const CONTORNAVEIS: readonly MotivoDaFalha[] = ['credencial', 'limite', 'indisponivel']

/**
 * Primeiro o nosso servidor, que guarda a resposta por alguns minutos. Se ele estiver sem cota ou fora do ar, o navegador
 * pergunta direto ao GitHub, com a cota do próprio visitante.
 */
export async function carregarAno(login: string, ano: number, sinal?: AbortSignal): Promise<AnoDeCodigo> {
  if (!loginValido(login)) throw new FalhaDoGitHub('inexistente')
  try {
    return await peloServidor(login, sinal)
  } catch (falha) {
    if (!(falha instanceof FalhaDoGitHub) || !CONTORNAVEIS.includes(falha.motivo)) throw falha
    return buscarAnoPublico(login, ano, sinal)
  }
}

async function peloServidor(login: string, sinal?: AbortSignal): Promise<AnoDeCodigo> {
  const endereco = `/api/ano/${encodeURIComponent(login.toLowerCase())}`, adiantado = globalThis.anoAdiantado
  // Uma resposta só pode ser lida uma vez, e só serve para a pessoa certa.
  globalThis.anoAdiantado = undefined
  const adiantada = await adiantado
  const resposta = adiantada?.url.endsWith(endereco) ? adiantada : await pedir(endereco, { signal: sinal })
  const corpo = await resposta.json().catch(() => null)
  if (resposta.ok && corpo?.versao === 1) return corpo as AnoDeCodigo
  throw new FalhaDoGitHub(corpo?.motivo ?? 'indisponivel')
}
