import { respirar } from './respirar'
import { TAXA, VOLTA, amostras, type Onda } from './som'

/** Ganho que muda o volume em tantos decibéis. */
const decibeis = (x: number) => 10 ** (x / 20)

/** O volume dos serviços de música, em LUFS. */
const ALVO = -14
/** O pico mais alto que a música alcança: -1,25 dBTP. */
const TETO = decibeis(-1.25)

/** O volume é medido em parcelas de 100 ms, e o limitador decide a cada milissegundo. */
const PARCELA = amostras(0.1)
const MILISSEGUNDO = amostras(0.001)
/** Quantos milissegundos o limitador enxerga à frente. */
const ADIANTE = 5
/** Quanto do caminho de volta ele anda a cada milissegundo. */
const RETORNO = 1 - Math.exp(-1 / 60)

/** Leva a música ao volume certo com um ganho só e um limitador que desce antes de cada pico. */
export async function masterizar(musica: AudioBuffer): Promise<AudioBuffer> {
  const canais = [musica.getChannelData(0), musica.getChannelData(1)]
  const { energia, picos } = await medir(canais)
  await respirar()
  let ganho = decibeis(ALVO - volumeIntegrado(energia)), curva = limitarPicos(picos, ganho)
  for (let volta = 0; volta < 8; volta++) {
    await respirar()
    if (volta === 2) {
      // O ganho já está quase certo: agora vale o custo de procurar os picos entre uma amostra e outra.
      await acharPicosEscondidos(canais, picos, (TETO * 0.72) / ganho)
      curva = limitarPicos(picos, ganho)
      await respirar()
    }
    const falta = ALVO - volumeIntegrado(comLimite(energia, curva, ganho))
    if (volta >= 2 && Math.abs(falta) < 0.02) break
    ganho *= decibeis(falta)
    curva = limitarPicos(picos, ganho)
  }
  await aplicar(canais, curva, ganho)
  return musica
}

/** Tira o que está abaixo de 10 Hz e mede a energia de cada parcela, como o ouvido a sente, e o pico de cada milissegundo. */
async function medir(canais: Onda[]) {
  const total = canais[0].length
  const energia = new Float64Array(Math.floor(total / PARCELA)), picos: Onda = new Float32Array(Math.ceil(total / MILISSEGUNDO))
  const [b0, b1, b2, a1, a2, c1, c2] = ponderacaoK(), kDesvio = 1 - Math.exp((-VOLTA * 10) / TAXA)
  for (const x of canais) {
    let desvio = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let de = 0; de < total; de += PARCELA) {
      await respirar()
      let soma = 0
      for (let i = de, ate = Math.min(total, de + PARCELA); i < ate; i++) {
        desvio += kDesvio * (x[i] - desvio)
        const v = x[i] - desvio, ms = Math.floor(i / MILISSEGUNDO)
        x[i] = v
        picos[ms] = Math.max(picos[ms], Math.abs(v))
        const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        const z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2
        x2 = x1
        x1 = v
        y2 = y1
        y1 = y
        z2 = z1
        z1 = z
        soma += z * z
      }
      const parcela = de / PARCELA
      if (parcela < energia.length) energia[parcela] += soma / PARCELA
    }
  }
  return { energia, picos }
}

/**
 * Os dois filtros da ITU-R BS.1770, que ouvem como uma pessoa: uma prateleira que levanta os agudos (cinco coeficientes)
 * e um corte nos graves (dois, porque os outros são 1, -2 e 1). Adaptados da libebur128 (MIT, ver public/licencas).
 */
function ponderacaoK() {
  const k = Math.tan((Math.PI * 1681.974450955533) / TAXA), q = 0.7071752369554196
  const vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416, a0 = 1 + k / q + k * k
  const g = Math.tan((Math.PI * 38.13547087602444) / TAXA), r = 0.5003270373238773, c0 = 1 + g / r + g * g
  return [
    (vh + (vb * k) / q + k * k) / a0,
    (2 * (k * k - vh)) / a0,
    (vh - (vb * k) / q + k * k) / a0,
    (2 * (k * k - 1)) / a0,
    (1 - k / q + k * k) / a0,
    (2 * (g * g - 1)) / c0,
    (1 - g / r + g * g) / c0,
  ]
}

/** Volume integrado da BS.1770, em LUFS: blocos de 400 ms, sem os mudos nem os 10 dB abaixo da média. */
function volumeIntegrado(parcelas: ArrayLike<number>): number {
  const blocos = Array.from({ length: parcelas.length - 3 }, (_, i) =>
    (parcelas[i] + parcelas[i + 1] + parcelas[i + 2] + parcelas[i + 3]) / 4)
  const lufs = (energia: number) => -0.691 + 10 * Math.log10(energia + 1e-20)
  const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
  const audiveis = blocos.filter((e) => lufs(e) > -70), porta = lufs(media(audiveis)) - 10
  return lufs(media(audiveis.filter((e) => lufs(e) > porta)))
}

/** Energia de cada parcela depois do ganho e do limitador. */
function comLimite(energia: Float64Array, curva: Onda, ganho: number): number[] {
  const duracao = PARCELA / MILISSEGUNDO
  return Array.from(energia, (e, parcela) => {
    let soma = 0
    for (let ms = 0; ms < duracao; ms++) soma += curva[parcela * duracao + ms] ** 2
    return e * ganho * ganho * (soma / duracao)
  })
}

/** Quanto o limitador deixa passar em cada milissegundo: desce antes do pico, volta devagar e nunca dá um salto. */
function limitarPicos(picos: Onda, ganho: number): Onda {
  const total = picos.length
  const exigido: Onda = new Float32Array(total), antecipado: Onda = new Float32Array(total), curva: Onda = new Float32Array(total)
  for (let ms = 0; ms < total; ms++) {
    const pico = Math.max(picos[ms], picos[ms - 1] ?? 0, picos[ms + 1] ?? 0)
    exigido[ms] = Math.min(1, TETO / (ganho * pico + 1e-12))
  }
  let atual = 1
  for (let ms = 0; ms < total; ms++) {
    let alvo = exigido[ms]
    for (let k = 1; k < ADIANTE && ms + k < total; k++) alvo = Math.min(alvo, exigido[ms + k])
    atual = Math.min(alvo, atual + (1 - atual) * RETORNO)
    antecipado[ms] = atual
  }
  // A média dos últimos milissegundos arredonda os degraus.
  let soma = 0
  for (let ms = 0; ms < total; ms++) {
    soma += antecipado[ms] - (ms >= ADIANTE ? antecipado[ms - ADIANTE] : 0)
    curva[ms] = soma / Math.min(ADIANTE, ms + 1)
  }
  return curva
}

/** Pesos que calculam a onda a 1/4, 1/2 e 3/4 do caminho entre duas amostras. */
const ENTRE_AMOSTRAS = [0.25, 0.5, 0.75].map((d) => {
  const pesos = Array.from({ length: 16 }, (_, i) => {
    const x = i - 7 - d
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / 17) ** 2
  })
  const soma = pesos.reduce((a, b) => a + b, 0)
  return pesos.map((peso) => peso / soma)
})

/** A onda que sai do alto-falante pode passar por cima dos pontos. Procura onde o limitador está perto de agir. */
async function acharPicosEscondidos(canais: Onda[], picos: Onda, perto: number) {
  const total = canais[0].length
  for (let ms = 0; ms < picos.length; ms++) {
    if (ms % 16 === 0) await respirar()
    if (picos[ms] <= perto) continue
    let pico = picos[ms]
    for (const x of canais) {
      for (let i = Math.max(8, ms * MILISSEGUNDO), ate = Math.min(total - 9, (ms + 1) * MILISSEGUNDO); i < ate; i++) {
        if (Math.abs(x[i]) < picos[ms] * 0.6) continue
        for (const pesos of ENTRE_AMOSTRAS) {
          let v = 0
          for (let k = 0; k < 16; k++) v += pesos[k] * x[i - 7 + k]
          pico = Math.max(pico, Math.abs(v))
        }
      }
    }
    picos[ms] = pico
  }
}

/** Aplica o ganho e a curva, e apaga o último meio segundo para o arquivo terminar em silêncio. */
async function aplicar([esquerda, direita]: Onda[], curva: Onda, ganho: number) {
  const total = esquerda.length, saida = amostras(0.45)
  for (let ms = 0; ms < curva.length; ms++) {
    if (ms % 1000 === 0) await respirar()
    const a = curva[ms], b = curva[Math.min(curva.length - 1, ms + 1)]
    for (let i = ms * MILISSEGUNDO, k = 0; k < MILISSEGUNDO && i < total; i++, k++) {
      const resta = total - 1 - i
      const v = ganho * (a + ((b - a) * k) / MILISSEGUNDO) * (resta < saida ? Math.sin((Math.PI / 2) * (resta / saida)) ** 2 : 1)
      esquerda[i] *= v
      direita[i] *= v
    }
  }
}
