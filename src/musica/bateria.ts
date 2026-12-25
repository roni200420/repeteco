import { respirar } from './respirar'
import {
  TAXA, VOLTA, ataque, filtrar, hertz, normalizar, queda, ressoar, saturar, silencio, sintetizar, type Estereo, type Onda,
} from './som'
import { chiado, type Sorteio } from './sorteio'

export interface Bateria {
  bumbo: Onda
  palma: Estereo
  chimbal: Onda
  /** Chimbal aberto. */
  aberto: Onda
  ganza: Onda
  congaGrave: Onda
  congaAguda: Onda
}

export async function montarBateria(tonica: number, sorteio: Sorteio): Promise<Bateria> {
  await respirar()
  const bumbo = fazerBumbo(tonica, sorteio)
  await respirar()
  const palma = fazerPalma(sorteio)
  await respirar()
  const chimbal = fazerChimbal(0.08, 0.02, sorteio), aberto = fazerChimbal(0.3, 0.085, sorteio)
  await respirar()
  const ganza = fazerGanza(sorteio)
  const congaGrave = fazerConga(hertz(tonica - 5), sorteio), congaAguda = fazerConga(hertz(tonica + 2), sorteio)
  return { bumbo, palma, chimbal, aberto, ganza, congaGrave, congaAguda }
}

/** O bumbo toca a tônica ou a quinta do tom, a que cair entre sol 1 e si 1. */
export function hertzDoBumbo(tonica: number) {
  const nota = 24 + (tonica % 12)
  return hertz(nota < 31 ? nota + 7 : nota)
}

/** Um tom grave que despenca, com o estalo da baqueta por cima. */
function fazerBumbo(tonica: number, sorteio: Sorteio): Onda {
  const f = hertzDoBumbo(tonica)
  let fase = 0
  const corpo = sintetizar(0.38, (t) => {
    fase += (VOLTA * f * (1 + 2.3 * queda(t, 0.024) + 8 * queda(t, 0.0035))) / TAXA
    return saturar(1.9 * Math.sin(fase) * ataque(t, 0.001) * queda(Math.max(0, t - 0.02), 0.092))
  })
  const estalo = sintetizar(0.02, (t) => chiado(sorteio) * ataque(t, 0.0004) * queda(t, 0.0035))
  filtrar(estalo, 'passa-faixa', 2700).forEach((v, i) => { corpo[i] += v * 1.1 })
  return normalizar([corpo], 0.05)[0]
}

/** Três palmas quase juntas e a cauda da última. */
function fazerPalma(sorteio: Sorteio): Estereo {
  const lados: Estereo = [silencio(0.3), silencio(0.3)]
  for (let i = 0; i < lados[0].length; i++) {
    const t = i / TAXA
    let volume = 0
    for (const inicio of [0, 0.011, 0.021]) {
      if (t >= inicio) volume += ataque(t - inicio, 0.0004) * queda(t - inicio, 0.0038) * 0.8
    }
    if (t >= 0.031) volume += ataque(t - 0.031, 0.0006) * queda(t - 0.031, 0.055)
    const meio = chiado(sorteio), lado = chiado(sorteio) * 0.55
    lados[0][i] = (meio + lado) * volume
    lados[1][i] = (meio - lado) * volume
  }
  for (const x of lados) {
    const ar = filtrar(filtrar(x.slice(), 'passa-alta', 3200), 'passa-baixa', 9500)
    filtrar(filtrar(x, 'passa-faixa', 1700, 0.75), 'passa-alta', 600)
    ar.forEach((v, i) => { x[i] += v * 0.7 })
    ressoar(x, 196, [[1, 0.035, 0.03]])
  }
  return normalizar(lados, 0.04)
}

/** As seis ondas quadradas do chimbal da TR-808, uma oitava acima, com um pouco de chiado. */
function fazerChimbal(segundos: number, cauda: number, sorteio: Sorteio): Onda {
  const metais = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => ({ fase: sorteio(), avanco: (f * 2.1) / TAXA }))
  const som = sintetizar(segundos, (t) => {
    let metal = 0
    for (const m of metais) {
      m.fase = (m.fase + m.avanco) % 1
      metal += m.fase < 0.5 ? 1 : -1
    }
    return (metal * 0.12 + chiado(sorteio) * 0.6) * ataque(t, 0.0006) * queda(t, cauda)
  })
  filtrar(filtrar(filtrar(som, 'passa-alta', 7200), 'passa-alta', 6000), 'passa-baixa', 14_500, 0.6)
  return normalizar([som], 0.012)[0]
}

function fazerGanza(sorteio: Sorteio): Onda {
  const som = sintetizar(0.11, (t) => chiado(sorteio) * (t < 0.014 ? (t / 0.014) ** 2 : queda(t - 0.014, 0.022)))
  return normalizar([filtrar(filtrar(som, 'passa-faixa', 6200, 0.8), 'passa-alta', 3000)], 0.02)[0]
}

function fazerConga(f: number, sorteio: Sorteio): Onda {
  let fase = 0
  const som = sintetizar(0.24, (t) => {
    fase += (VOLTA * f * (1 + 0.35 * queda(t, 0.012))) / TAXA
    return Math.sin(fase) * ataque(t, 0.0012) * queda(t, 0.055) + chiado(sorteio) * 0.25 * queda(t, 0.004)
  })
  return normalizar([filtrar(som, 'passa-baixa', 4200)], 0.03)[0]
}
