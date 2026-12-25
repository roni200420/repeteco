import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { FalhaDoGitHub, type MotivoDaFalha } from '@/dominio/falha'
import { EDICAO } from '@/dominio/marca'
import { comOPerfil } from '@/dominio/publico'
import type { AnoDeCodigo } from '@/dominio/tipos'
import { buscarAnoPublico, buscarCalendario } from '@/github/publico'
import { appConfigurado, credencialDoApp } from './app'
import { buscarAno } from './github'

export type AnoLido = { ano: AnoDeCodigo } | { motivo: MotivoDaFalha }

/** Perguntar de novo daqui a um minuto daria a mesma resposta. */
const DEFINITIVOS: readonly MotivoDaFalha[] = ['inexistente', 'organizacao', 'vazio']
/** Com `expire` colado em `revalidate`, ninguém recebe uma resposta vencida enquanto a nova chega. */
const QUINZE_MINUTOS = { revalidate: 900, expire: 960 }
const UM_MINUTO = 60_000
const ESPERA = 8_000
let pausaAte = 0

/**
 * O ano de uma pessoa, do cache ou do GitHub. Nunca lança. Limite, credencial e queda viram "indisponível": a exceção sai
 * do cache sem dizer qual foi, e o Next já registrou a original.
 */
export async function lerAno(login: string): Promise<AnoLido> {
  try {
    return await guardado(login)
  } catch {
    return { motivo: 'indisponivel' }
  }
}

async function guardado(login: string): Promise<AnoLido> {
  'use cache: remote'
  cacheTag(`ano:${login}`)
  // Aqui dentro a pausa só vale para quem ainda não está guardado, e fora do `try` ela não se renova sozinha.
  if (Date.now() < pausaAte) throw new FalhaDoGitHub('limite')
  try {
    // Sem o GitHub App, o servidor lê o mesmo que qualquer visitante. Funciona, mas com pouca cota.
    const ano = appConfigurado()
      ? await buscarPeloApp(login)
      : await buscarAnoPublico(login, EDICAO, AbortSignal.timeout(ESPERA), { tudoOuNada: true })
    cacheLife(QUINZE_MINUTOS)
    return { ano }
  } catch (falha) {
    const motivo = falha instanceof FalhaDoGitHub ? falha.motivo : 'indisponivel'
    if (motivo === 'limite') pausaAte = Date.now() + UM_MINUTO
    // Uma exceção nunca fica guardada, e o próximo pedido tenta de novo.
    if (!DEFINITIVOS.includes(motivo)) throw falha
    // Quem estava vazio acabou de ler como mostrar o que é privado, e volta logo.
    if (motivo === 'vazio') cacheLife('seconds')
    else cacheLife('minutes')
    return { motivo }
  }
}

/**
 * As contas da API e as do perfil, pedidas ao mesmo tempo. Sem as do perfil o filme abre igual, com um total um pouco
 * menor. Por isso elas têm um prazo curto, e uma segunda chance: esse total ficaria guardado por meia hora.
 */
async function buscarPeloApp(login: string): Promise<AnoDeCodigo> {
  const prazo = AbortSignal.timeout(3_000), pedir = () => buscarCalendario(login, prazo)
  const perfil = pedir().catch(pedir).catch((falha: Error) => falha)
  const ano = await buscarAno({ login, ano: EDICAO, credencial: await credencialDoApp() })
  const calendario = await perfil
  if (!(calendario instanceof Error)) return comOPerfil(ano, calendario)
  console.warn('O calendário do perfil não veio:', calendario)
  return ano
}
