import { montarBateria, type Bateria } from './bateria'
import { aoContrario, fazerImpacto, fazerPrato, fazerSubida, fazerVinil } from './efeitos'
import type { Estilo } from './estilo'
import type { Fita, Toque } from './fita'
import { cicloDoBaixo, tocarBaixo, tocarNota, type tocarPiano } from './instrumentos'
import { SEGUNDOS_POR_PASSO, acordeEm, cresce, type Compasso, type Partitura } from './partitura'
import { respirar } from './respirar'
import { ecoar } from './sala'
import { TAXA, amostras, limitar, umaVez, varrer, type Estereo, type Onda } from './som'
import { semear } from './sorteio'

type Piano = typeof tocarPiano

/** Uma semicolcheia do compasso, com a força e o atraso de quem toca: nenhuma batida sai igual à outra. */
interface Semicolcheia {
  compasso: Compasso
  /** De 0 a 15. */
  s: number
  forca: number
  desvio: number
}

/** Força do chimbal e do ganzá em cada semicolcheia do tempo. */
const CHIMBAL = [0.75, 0.4, 0.55, 0.45]
const GANZA = [0.5, 0.65, 1, 0.65]
/** Rolo de palmas nas oito últimas semicolcheias antes de uma das maiores cenas. */
const ROLO = [0.3, 0, 0.4, 0, 0.5, 0.45, 0.65, 0.8]
/** Ordem das vozes no acorde quebrado do ano. */
const ARPEJO = [0, 2, 1, 3, 2, 1, 3, 2]

/** As duas últimas semicolcheias antes de uma cena mais forte ficam quase vazias. */
const calado = (compasso: Compasso, s: number) => cresce(compasso) && s >= 14

export async function gravarRitmo(fita: Fita, partitura: Partitura, piano: Piano) {
  const { estilo, compassos, acordes, bumbos, palmas, final } = partitura
  const sorteio = semear(partitura.login, 'beat'), bateria = await montarBateria(estilo.tonica, sorteio)
  for (const { passo, forca } of bumbos) {
    await respirar()
    fita.gravar(fita.ritmo, bateria.bumbo, passo, { volume: 0.74 * forca })
  }
  for (const { passo, forca } of palmas) {
    await respirar()
    fita.gravar(fita.ritmo, bateria.palma, passo, { volume: 0.46 * forca, sala: 0.12 })
  }
  for (const compasso of compassos) {
    for (let s = 0; s < 16; s++) {
      await respirar()
      const semicolcheia = { compasso, s, forca: 0.85 + 0.3 * sorteio(), desvio: (sorteio() - 0.5) * 0.003 }
      tocarBatida(fita, estilo, bateria, semicolcheia)
      tocarVirada(fita, estilo, bateria, semicolcheia)
      await tocarTeclas(fita, partitura, piano, semicolcheia)
    }
  }
  fita.gravar(fita.ritmo, await piano(acordeEm(acordes, final).vozes, 4, 2.6), final, { volume: 0.3, sala: 0.25 })
}

function tocarBatida(fita: Fita, { congas }: Estilo, bateria: Bateria, { compasso, s, forca, desvio }: Semicolcheia) {
  const { cena, clima, posicao, entrada } = compasso, noAno = cena.id === 'ano', mudo = calado(compasso, s)
  const tocar = (som: Onda | Estereo, toque: Toque) => fita.gravar(fita.ritmo, som, compasso.passo + s, toque)
  if (s < entrada) {
    // Até a primeira semana chegar, só um chimbal que cresce. Quanto mais longa a espera, mais devagar.
    const espera = posicao * 16
    tocar(bateria.chimbal, { volume: 0.03 + 0.096 * ((espera + s) / (espera + entrada)), lado: 0.2 })
    return
  }
  const crescendo = noAno ? limitar((posicao + 0.3) / 3, 0.2, 1) : 1
  if (clima.chimbal && !mudo) {
    tocar(bateria.chimbal, { volume: 0.21 * clima.chimbal * crescendo * forca * CHIMBAL[s % 4], lado: 0.22, desvio })
  }
  if (clima.aberto && s % 4 === 2 && !mudo && (!noAno || posicao >= 2)) {
    tocar(bateria.aberto, { volume: 0.2 * clima.aberto * (0.9 + 0.1 * forca), lado: -0.12 })
  }
  if (clima.ganza) tocar(bateria.ganza, { volume: 0.12 * clima.ganza * forca * GANZA[s % 4], lado: -0.4, desvio })
  if (clima.conga && congas[s] && s % 8 !== 0) {
    const [som, lado] = s % 3 ? [bateria.congaGrave, 0.45] : [bateria.congaAguda, -0.35]
    tocar(som, { volume: 0.17 * clima.conga * forca, lado, sala: 0.15, desvio })
  }
}

/** As palmas que chamam uma cena mais forte. */
function tocarVirada(fita: Fita, { virada }: Estilo, { palma }: Bateria, { compasso, s }: Semicolcheia) {
  if (!cresce(compasso)) return
  const forca = (compasso.passagem === 'explode' ? ROLO[s - 8] : virada[s - 12]) ?? 0
  if (forca) fita.gravar(fita.ritmo, palma, compasso.passo + s, { volume: 0.3 * forca, lado: s % 2 ? 0.25 : -0.25, sala: 0.15 })
}

async function tocarTeclas(
  fita: Fita, { estilo, vazio, acordes }: Partitura, piano: Piano, { compasso, s, forca }: Semicolcheia,
) {
  const { cena, clima, entrada } = compasso, passo = compasso.passo + s, { vozes } = acordeEm(acordes, passo)
  if (cena.id === 'ano' && vazio && s >= entrada && s % 2 === 0) {
    // Um ano quase sem notas ganha um acorde quebrado por baixo, para a melodia não ficar sozinha.
    const nota = await piano([vozes[ARPEJO[s / 2]]], 0.8, 0.7)
    fita.gravar(fita.ritmo, nota, passo, { volume: 0.1 * vazio * forca, lado: s % 4 ? 0.3 : -0.3, sala: 0.3 })
  }
  const ataque = ataqueDoPiano(compasso, estilo, s)
  if (ataque && !calado(compasso, s)) {
    fita.gravar(fita.ritmo, await piano(vozes), passo, { volume: 0.25 * clima.piano * ataque * forca, sala: 0.25 })
  }
}

function ataqueDoPiano({ cena, posicao }: Compasso, { ataquesDoPiano }: Estilo, s: number) {
  // No ano o piano só marca o começo do compasso: o resto é da melodia.
  if (cena.id === 'ano') return s === 0 && posicao > 0 ? 1 : 0
  if (ataquesDoPiano[s] === '.') return 0
  return s === 0 ? 1 : 0.8
}

export async function gravarBaixo(fita: Fita, { baixo }: Partitura) {
  await respirar()
  const ciclo = cicloDoBaixo()
  const nota = umaVez((midi: number, duracao: number, abertura: number, queda?: number) =>
    tocarBaixo(ciclo, midi, duracao * SEGUNDOS_POR_PASSO - 0.035, abertura, queda))
  for (const { passo, duracao, midi, volume, abertura, queda } of baixo) {
    fita.gravarBaixo(await nota(midi, duracao, abertura, queda), passo, volume)
  }
}

/** Os filtros de um DJ na bateria, no piano e no baixo: conduzem o ouvido de uma cena para a outra. */
export async function filtrarPassagens({ ritmo, baixo }: Fita, { compassos }: Partitura) {
  const todas = [...ritmo, baixo]
  const girar = async (
    trilhas: Onda[], de: number, ate: number, tipo: 'passa-baixa' | 'passa-alta', corte: number, destino: number,
    amortecimento?: number,
  ) => {
    const inicio = amostras(de * SEGUNDOS_POR_PASSO), fim = amostras(ate * SEGUNDOS_POR_PASSO)
    for (const trilha of trilhas) {
      await respirar()
      varrer(trilha, inicio, fim, tipo, corte, destino, amortecimento)
    }
  }
  for (const compasso of compassos) {
    const { cena, posicao, passo, passagem } = compasso
    const fim = passo + cena.compassos * 16
    if (cena.id === 'capa' && posicao === 0) {
      // O filme começa como um disco velho em outro cômodo, e a porta se abre até a primeira batida.
      await girar(todas, passo, fim, 'passa-baixa', 650, 5200, 0.8)
      await girar(todas, passo, fim - 6, 'passa-alta', 170, 170)
      await girar(todas, fim - 6, fim, 'passa-alta', 170, 420)
    }
    if (cena.id === 'repeat' && posicao === 0) await girar(ritmo, passo, fim, 'passa-baixa', 1400, 11_000)
    if (passagem === 'fecha') await girar(todas, passo + 12, passo + 16, 'passa-baixa', 14_000, 700)
    if (cresce(compasso) && cena.id !== 'capa') await girar(todas, passo + 10, passo + 16, 'passa-alta', 30, 330)
  }
}

/** Cada dia da semana toca em um lugar, da esquerda para a direita. */
export async function gravarMelodia(fita: Fita, { estilo, vazio, melodia }: Partitura) {
  const nota = umaVez((midi: number, parte: 'macios' | 'brilhantes') => tocarNota(estilo.timbre, parte, midi, vazio))
  for (const { passo, midi, linha, forca, volume } of melodia) {
    await respirar()
    // Tocar a mesma tecla de novo corta a nota anterior.
    const ate = melodia.find((n) => n.midi === midi && n.passo > passo)?.passo
    const lado = (linha - 3) * 0.14
    fita.gravar(fita.frente, nota(midi, 'macios'), passo, { volume: volume * forca, lado, ate })
    fita.gravar(fita.frente, nota(midi, 'brilhantes'), passo, { volume: 1.9 * volume * forca ** 2, lado, ate })
  }
  await ecoar(fita.frente, 3 * SEGUNDOS_POR_PASSO, 0.32, 0.36 + 0.14 * vazio)
}

/** O que anuncia cada cena: o baque, a subida e o acorde ao contrário. Devolve o vinil, que toca por baixo de tudo. */
export async function gravarEfeitos(fita: Fita, partitura: Partitura, piano: Piano): Promise<Estereo> {
  const { estilo, compassos, acordes, impactos } = partitura
  const sorteio = semear(partitura.login, 'fx')
  await respirar()
  const impacto = fazerImpacto(estilo.tonica), prato = await fazerPrato(sorteio)
  const subida = umaVez((passos: number) => fazerSubida(passos * SEGUNDOS_POR_PASSO, sorteio))
  const subir = async (passo: number, passos: number, volume: number) =>
    fita.gravar(fita.frente, await subida(passos), passo, { volume })
  const anunciar = async (passo: number, volume: number) => {
    const acorde = aoContrario(await piano(acordeEm(acordes, passo).vozes), 6 * SEGUNDOS_POR_PASSO)
    fita.gravar(fita.frente, acorde, passo, { volume, desvio: -acorde[0].length / TAXA })
  }

  for (const { passo, forca } of impactos) {
    await respirar()
    fita.gravar(fita.frente, impacto, passo, { volume: 0.34 * forca })
    fita.gravar(fita.frente, prato, passo, { volume: 0.13 * forca })
  }
  for (const { cena, posicao, passo, entrada, passagem } of compassos) {
    await respirar()
    if (passagem === 'sobe') await subir(passo + 8, 8, 0.14)
    if (passagem === 'explode') await subir(passo, 16, 0.2)
    if (passagem === 'final') await subir(passo + 8, 8, 0.12)
    if (passagem !== 'segue') await anunciar(passo + 16, passagem === 'final' ? 0.24 : 0.2)
    if (cena.id === 'ano' && posicao === 0) await subir(passo, entrada, 0.16)
  }
  return fazerVinil(sorteio)
}
