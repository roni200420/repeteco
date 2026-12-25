import type { Estilo } from './estilo'
import type { Fita } from './fita'
import { ciclosDaCama, tocarCama } from './instrumentos'
import { SEGUNDOS_POR_PASSO, cresce, instante, type Compasso, type Partitura } from './partitura'
import { respirar } from './respirar'
import { TAXA, paraBuffer, umaVez, type Estereo } from './som'
import { semear } from './sorteio'

const VOLUME_DO_BAIXO = 0.33
const VOLUME_DA_CAMA = 0.05

/**
 * Junta a fita com a cama de acordes e o vinil. A cama passa por um filtro que acompanha cada cena
 * e abaixa a cada bumbo, como se ele empurrasse o resto para trás.
 */
export async function mixar(partitura: Partitura, fita: Fita, vinil: Estereo): Promise<AudioBuffer> {
  await respirar()
  const contexto = new OfflineAudioContext(2, fita.baixo.length, TAXA)
  const ganho = (valor: number, destino: AudioNode) => {
    const no = contexto.createGain()
    no.gain.value = valor
    no.connect(destino)
    return no
  }
  const tocar = (som: AudioBuffer, destino: AudioNode, quando = 0) => {
    const fonte = contexto.createBufferSource()
    fonte.buffer = som
    fonte.connect(destino)
    fonte.start(quando)
    return fonte
  }

  // Nenhuma soma junta mais de dois sons. Com três, a ordem em que o navegador soma muda o último bit,
  // e a mesma música não daria o mesmo arquivo duas vezes.
  const seco = ganho(1, contexto.destination), molhado = ganho(1, contexto.destination)
  const baixo = ganho(VOLUME_DO_BAIXO, seco), pulso = ganho(1, molhado), chiado = ganho(0, molhado)
  const cama = ganho(0, pulso), filtro = criarFiltro(contexto, cama)
  const acordes = ganho(1, filtro), agudos = ganho(0, filtro)
  tocar(paraBuffer(fita.frente), seco)
  await respirar()
  tocar(paraBuffer([fita.baixo]), baixo)
  tocar(paraBuffer(vinil), chiado).loop = true

  const gravarAcorde = prepararCama(partitura)
  for (const { vozes, passo, duracao } of partitura.acordes) {
    const { base, agudo } = await gravarAcorde(vozes, duracao)
    tocar(base, acordes, passo * SEGUNDOS_POR_PASSO)
    tocar(agudo, agudos, passo * SEGUNDOS_POR_PASSO)
  }

  mover(partitura, {
    baixo: baixo.gain, pulso: pulso.gain, cama: cama.gain, agudos: agudos.gain, chiado: chiado.gain, filtro: filtro.frequency,
  })
  return contexto.startRendering()
}

/** Cada acorde é gravado uma vez e tocado de novo sempre que volta com a mesma duração. */
function prepararCama({ login, estilo }: Partitura) {
  const sorteio = semear(login, 'pad'), ciclos = ciclosDaCama(semear(login, 'waves'))
  return umaVez(async (vozes: number[], duracao: number) => {
    const gravar = async (notas: number[]) =>
      paraBuffer(await tocarCama(notas, duracao * SEGUNDOS_POR_PASSO, estilo.desafinacao, ciclos, sorteio))
    return { base: await gravar(vozes.slice(0, 4)), agudo: await gravar(vozes.slice(4)) }
  })
}

function criarFiltro(contexto: BaseAudioContext, destino: AudioNode) {
  const filtro = contexto.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.frequency.value = 1200
  filtro.Q.value = 2
  // Um corte novo a cada 128 amostras soa igual a um por amostra e custa um quarto.
  try {
    for (const p of [filtro.frequency, filtro.Q, filtro.gain, filtro.detune]) p.automationRate = 'k-rate'
  } catch {
    // Onde não dá para escolher, o filtro só fica mais lento.
  }
  filtro.connect(destino)
  return filtro
}

type Controles = Record<'baixo' | 'pulso' | 'cama' | 'agudos' | 'chiado' | 'filtro', AudioParam>

/** Move os botões da mesa ao longo da música. */
function mover({ estilo, compassos, bumbos, final, passos }: Partitura, controles: Controles) {
  const { baixo, pulso, cama, agudos, chiado, filtro } = controles
  for (const { passo } of bumbos) {
    const quando = instante(estilo, passo)
    abaixar(pulso, 1, quando, 0.8, 0.085)
    abaixar(baixo, VOLUME_DO_BAIXO, quando, 0.72, 0.05)
  }
  for (const compasso of compassos) {
    const { clima, posicao, passo } = compasso, inicio = passo * SEGUNDOS_POR_PASSO
    if (posicao === 0) {
      deslizar(cama, VOLUME_DA_CAMA * clima.cama, inicio, passo ? 0.03 : 0.08)
      deslizar(agudos, clima.agudo, inicio, 0.05)
      deslizar(chiado, clima.vinil, inicio, 0.2)
    }
    if (cresce(compasso)) deslizar(cama, VOLUME_DA_CAMA * clima.cama * 0.55, (passo + 10) * SEGUNDOS_POR_PASSO, 0.25)
    moverFiltro(estilo, compasso, filtro)
    // Sem bumbo, a pausa continua respirando no mesmo pulso.
    if (!clima.bumbo) for (const s of [0, 4, 8, 12]) abaixar(pulso, 1, instante(estilo, passo + s), 0.4, 0.12)
  }

  // O acorde final se abre de uma vez e vai se apagando até o fim.
  const inicio = final * SEGUNDOS_POR_PASSO, resto = passos * SEGUNDOS_POR_PASSO - inicio
  deslizar(filtro, 8000, inicio, 0.01)
  deslizar(filtro, 600, inicio + 0.25, resto * 0.36)
  deslizar(cama, 0.06, inicio, 0.01)
  deslizar(cama, 0, inicio + 1.2, resto * 0.32)
}

/** Chega ao valor aos poucos: em `segundos` já andou dois terços do caminho. */
const deslizar = (controle: AudioParam, valor: number, quando: number, segundos: number) =>
  controle.setTargetAtTime(valor, quando, segundos)

/** Baixa o volume e o devolve logo em seguida. */
function abaixar(controle: AudioParam, volume: number, quando: number, quanto: number, volta: number) {
  deslizar(controle, volume * (1 - quanto), quando, 0.006)
  deslizar(controle, volume, quando + 0.05, volta)
}

function moverFiltro(estilo: Estilo, { cena, clima, posicao, passo, passagem, entrada }: Compasso, filtro: AudioParam) {
  const [de, ate] = clima.filtro
  const corte = (s: number) => {
    const caminho = (posicao * 16 + s) / (cena.compassos * 16)
    // A caminho da pausa ele vai se fechando.
    const fechando = passagem === 'fecha' && s >= 12 ? 0.75 ** (s - 11) : 1
    return 1.65 * de * (ate / de) ** caminho * fechando
  }
  for (let s = 0; s < 16; s++) {
    const quando = instante(estilo, passo + s)
    if (cena.id !== 'ano' && estilo.ataquesDoPiano[s] === 'x') {
      // O piano abre o filtro por um instante, e a cama parece responder a ele.
      deslizar(filtro, corte(s) * 2.2, quando, 0.007)
      deslizar(filtro, corte(s) * 0.8, quando + 0.035, 0.08)
    } else if (s % 4 === 0 || (passagem === 'fecha' && s > 12)) {
      deslizar(filtro, corte(s) * (s < entrada ? 0.5 : 1), quando, 0.08)
    }
  }
}
