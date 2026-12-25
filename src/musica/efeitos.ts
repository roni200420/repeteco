import { hertzDoBumbo } from './bateria'
import { respirar } from './respirar'
import {
  FiltroMovel, TAXA, VOLTA, amostras, ataque, filtrar, normalizar, queda, ressoar, saturar, sintetizar, type Estereo, type Onda,
} from './som'
import { chiado, type Sorteio } from './sorteio'

/** O baque grave que abre cada cena. */
export function fazerImpacto(tonica: number): Onda {
  const f = hertzDoBumbo(tonica) * 0.86
  let fase = 0
  const som = sintetizar(1.5, (t) => {
    fase += (VOLTA * f * (1 + 0.9 * queda(t, 0.07))) / TAXA
    return saturar(1.3 * Math.sin(fase) * ataque(t, 0.004) * queda(t, 0.33))
  })
  return normalizar([som], 0.3)[0]
}

export async function fazerPrato(sorteio: Sorteio): Promise<Estereo> {
  const fazerLado = async () => {
    await respirar()
    const som = sintetizar(1.9, (t) =>
      chiado(sorteio) * ataque(t, 0.002) * (0.55 * queda(t, 0.09) + 0.45 * queda(t, 0.5)))
    await respirar()
    for (let k = 0; k < 9; k++) ressoar(som, 2600 + sorteio() * 6400, [[1, 0.018, 0.25 + 0.3 * sorteio()]])
    return filtrar(filtrar(som, 'passa-alta', 2600), 'passa-baixa', 11_000, 0.6)
  }
  const lados: Estereo = [await fazerLado(), await fazerLado()]
  return normalizar(lados, 0.5)
}

/** Chiado que sobe e para seco na batida seguinte. */
export async function fazerSubida(segundos: number, sorteio: Sorteio): Promise<Estereo> {
  const total = amostras(segundos)
  const fazerLado = async () => {
    await respirar()
    const filtro = new FiltroMovel(0.9)
    return sintetizar(segundos, (_, i) => {
      const u = i / total
      if (i % 64 === 0) filtro.mover(420 * 17 ** u)
      filtro.passar(chiado(sorteio))
      return filtro.faixa * u * u * (0.35 + 0.65 * u)
    })
  }
  const lados: Estereo = [await fazerLado(), await fazerLado()]
  return normalizar(lados, 0.012)
}

/** Uma volta de disco a 33 rotações: chiado, poeira e um risco que volta a cada 1,8 segundo. */
export async function fazerVinil(sorteio: Sorteio): Promise<Estereo> {
  const total = amostras(1.8), emenda = amostras(0.02)
  const fazerLado = async () => {
    await respirar()
    let grave = 0
    const som = sintetizar(1.8 + 0.02, () => {
      grave += 0.25 * (chiado(sorteio) - grave)
      return grave * 0.05
    })
    // O que passa do fim se mistura com o começo, e a volta não tem emenda.
    for (let i = 0; i < emenda; i++) som[i] = som[i] * (i / emenda) + som[total + i] * (1 - i / emenda)
    return som.slice(0, total)
  }
  const lados: Estereo = [await fazerLado(), await fazerLado()]
  for (let k = 0; k < 26; k++) {
    const inicio = Math.floor(sorteio() * (total - emenda))
    const nivel = k === 0 ? 0.9 : 0.12 + 0.4 * sorteio() ** 3, lado = sorteio()
    const poeira = 0.0009 + 0.0015 * sorteio(), f = 900 + 2600 * sorteio()
    ressoar(lados[0], f, [[1, nivel, poeira]], inicio, 1 - 0.6 * lado)
    ressoar(lados[1], f, [[1, nivel, poeira]], inicio, 0.4 + 0.6 * lado)
  }
  return lados
}

/** O acorde tocado ao contrário, que cresce até a cena nova. */
export function aoContrario(acorde: Estereo, segundos: number): Estereo {
  const total = amostras(segundos)
  return acorde.map((x) => x.slice(0, total).reverse().map((v, i) =>
    v * (i / total) ** 1.5 * Math.min(1, (total - 1 - i) / (0.006 * TAXA)))) as Estereo
}
