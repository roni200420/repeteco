import type { AnoDeCodigo, CenaNoTempo } from '@/dominio/tipos'
import { Fita } from './fita'
import { filtrarPassagens, gravarBaixo, gravarEfeitos, gravarMelodia, gravarRitmo } from './gravacao'
import { tocarPiano } from './instrumentos'
import { masterizar } from './masterizacao'
import { mixar } from './mesa'
import { escreverPartitura } from './partitura'
import { abrirSala } from './sala'
import { umaVez } from './som'

/** Compõe e grava a música do ano: a mesma pessoa e o mesmo ano dão sempre o mesmo som. */
export async function comporMusica(ano: AnoDeCodigo, cenas: CenaNoTempo[]): Promise<AudioBuffer> {
  const partitura = escreverPartitura(ano, cenas), fita = new Fita(partitura)
  // O piano do ritmo e o dos efeitos são o mesmo, e cada acorde é sintetizado uma vez só.
  const piano = umaVez(tocarPiano)
  await gravarRitmo(fita, partitura, piano)
  await gravarBaixo(fita, partitura)
  await filtrarPassagens(fita, partitura)
  await gravarMelodia(fita, partitura)
  const vinil = await gravarEfeitos(fita, partitura, piano)
  await abrirSala(fita)
  return masterizar(await mixar(partitura, fita, vinil))
}
