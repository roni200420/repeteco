import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { EDICAO, MARCA } from '@/dominio/marca'
import { resumir } from '@/dominio/resumo'
import { formatarNumero } from '@/dominio/texto'
import type { AnoDeCodigo } from '@/dominio/tipos'
import { coresDaPessoa, type Cores } from '@/filme/cores'
import { lerPartitura } from '@/filme/motor/partitura'

const LARGURA = 1200, ALTURA = 630
const FOTO = { x: 316, y: 315, lado: 360 }
const COLUNA = { x: 640, largura: 500 }
/** Sem a foto de ninguém, as cores são as da página de entrada. */
const DA_CASA: Cores = {
  fundo: '#000b30', sala: '#082867', penumbra: '#0b48be', branco: '#f5f7ea', fogo: '#ccd912',
}

/** As letras que as fontes da prévia têm. Com qualquer outra, quem desenha buscaria uma fonte fora do site. */
const ALFABETO = /^[ -~\u00a0-\u0148\u014a-\u0161\u0164-\u017e\u0218-\u021b‘’–—]+$/u

const fonte = (nome: string) => readFile(join(process.cwd(), `assets/fontes/special-gothic-${nome}-one.ttf`))
let fontes: Promise<[Buffer, Buffer]> | null = null

/**
 * A imagem que as redes mostram quando alguém cola o endereço de um filme. Sai em JPEG, codificada em base64.
 * Sem o ano ela mostra só a foto, que o GitHub entrega sem contar no limite de consultas.
 */
export async function desenharPrevia(login: string, ano: AnoDeCodigo | null): Promise<string> {
  const [larga, estreita] = await (fontes ??= Promise.all([fonte('expanded'), fonte('condensed')]))
  const foto = await baixarFoto(ano?.foto ?? `https://github.com/${login}.png`)
  const cores = foto ? emHexadecimal(coresDaPessoa(foto.pixels, ano?.linguagens ?? [])) : DA_CASA
  // O ImageResponse só cuida das letras. Quando ele desenhava também as luzes e a foto, a mesma imagem levava segundos,
  // e quem monta a prévia de um link não espera tanto.
  const letras = new ImageResponse(<Letras login={login} ano={ano} cores={cores} />, {
    width: LARGURA - COLUNA.x, height: ALTURA,
    fonts: [{ name: 'larga', data: larga }, { name: 'estreita', data: estreita }],
  })
  const jpeg = await sharp(Buffer.from(desenharCena(cores, ano, foto?.endereco)))
    .composite([{ input: Buffer.from(await letras.arrayBuffer()), left: COLUNA.x, top: 0 }])
    .jpeg({ quality: 86, chromaSubsampling: '4:4:4' })
    .toBuffer()
  return jpeg.toString('base64')
}

/** Quem desenha o SVG não entende a escrita nova do CSS, com espaços no lugar de vírgulas. */
function emHexadecimal(cores: Cores): Cores {
  const converter = (cor: string) => `#${cor.match(/\d+/g)!.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`
  return Object.fromEntries(Object.entries(cores).map(([papel, cor]) => [papel, converter(cor)])) as unknown as Cores
}

function Letras({ login, ano, cores }: { login: string; ano: AnoDeCodigo | null; cores: Cores }) {
  const nome = ano && ALFABETO.test(ano.nome) ? ano.nome : `@${ano?.login ?? login}`
  const total = ano ? resumir(ano).total : 0, numero = formatarNumero(total)
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', color: cores.branco, fontFamily: 'larga' }}>
      <div style={{ position: 'absolute', left: 0, top: 56, width: COLUNA.largura, display: 'flex', alignItems: 'center', fontSize: 34, letterSpacing: -0.5, paddingLeft: 41.75 }}>
        {MARCA}
        <span style={{ marginLeft: 'auto' }}>{EDICAO}</span>
      </div>
      <div style={{ position: 'absolute', left: 0, bottom: 56, width: COLUNA.largura, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', lineHeight: 1, letterSpacing: -1.5, ...letraDoNome(nome) }}>{nome}</div>
        {ano && (
          <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 20 }}>
            <span style={{ fontFamily: 'estreita', fontSize: letraDoNumero(numero), lineHeight: 0.8, letterSpacing: -1.5, flexShrink: 0 }}>{numero}</span>
            <span style={{ fontSize: 30, marginLeft: 16, flexShrink: 0 }}>{total === 1 ? 'contribuição' : 'contribuições'}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/** O sinal de repetição da marca. */
const sinal = (cores: Cores, x: number, y: number, altura: number) => `<g transform="translate(${x} ${y}) scale(${altura / 100})">
<path fill="${cores.branco}" d="M34.5 0H42v100h-7.5zM55 0h20v100H55z"/>
<g fill="${cores.fogo}"><rect y="21.6" width="21.5" height="21.5" rx="5.4"/><rect y="56.9" width="21.5" height="21.5" rx="5.4"/></g>
</g>`

/** A capa: a foto, inclinada, por cima de um cartão da cor mais viva dela. */
function capa(cores: Cores, foto: string): string {
  const x = FOTO.x - FOTO.lado / 2, y = FOTO.y - FOTO.lado / 2, quadro = `width="${FOTO.lado}" height="${FOTO.lado}"`
  return `<g transform="rotate(-3 ${FOTO.x} ${FOTO.y})">
<rect x="${x + 11}" y="${y + 5}" ${quadro} rx="12" fill="${cores.fogo}"/>
<clipPath id="moldura"><rect x="${x}" y="${y}" ${quadro} rx="12"/></clipPath>
<image href="${foto}" x="${x}" y="${y}" ${quadro} clip-path="url(#moldura)"/>
</g>`
}

/**
 * Tudo o que não é letra. Cada dia do ano é um raio em volta da foto, em sentido horário a partir de janeiro, como na
 * última cena do filme.
 */
function desenharCena(cores: Cores, ano: AnoDeCodigo | null, foto?: string): string {
  const { x, y, lado } = FOTO, metade = lado / 2 - 8
  const partitura = ano && lerPartitura(ano)
  let raios = ''
  partitura?.niveis.forEach((nivel, i) => {
    if (nivel <= 0) return
    const angulo = ((i / 7) / partitura.semanas) * Math.PI * 2
    const dx = Math.sin(angulo), dy = -Math.cos(angulo)
    const de = metade / Math.max(Math.abs(dx), Math.abs(dy)), ate = de + 60 + 420 * nivel ** 1.15
    raios += `M${(x + dx * de).toFixed(1)} ${(y + dy * de).toFixed(1)}L${(x + dx * ate).toFixed(1)} ${(y + dy * ate).toFixed(1)}`
  })
  const parar = (onde: number, cor: string, opacidade: number) => `<stop offset="${onde}" stop-color="${cor}" stop-opacity="${opacidade}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="${ALTURA}">
<defs>
<radialGradient id="sala" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="900">${parar(0, cores.penumbra, 1)}${parar(0.5, cores.sala, 1)}${parar(1, cores.fundo, 1)}</radialGradient>
<radialGradient id="clarao" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="430">${parar(0.3, cores.fogo, 0.55)}${parar(1, cores.fogo, 0)}</radialGradient>
<radialGradient id="raio" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="640">${parar(0.28, cores.branco, 1)}${parar(0.36, cores.fogo, 1)}${parar(0.5, cores.fogo, 0.5)}${parar(0.78, cores.fogo, 0)}</radialGradient>
<radialGradient id="chao" gradientUnits="userSpaceOnUse" cx="${LARGURA / 2}" cy="${ALTURA + 90}" r="620" gradientTransform="translate(0 ${(ALTURA + 90) * 0.68}) scale(1 .32)">${parar(0, cores.fogo, 0.9)}${parar(1, cores.penumbra, 0)}</radialGradient>
<filter id="halo" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect width="100%" height="100%" fill="url(#sala)"/>
${ano ? '' : '<rect width="100%" height="100%" fill="url(#clarao)"/>'}
<path d="${raios}" stroke="url(#raio)" stroke-width="7" opacity=".7" filter="url(#halo)"/>
<path d="${raios}" stroke="url(#raio)" stroke-width="3.4" stroke-linecap="round"/>
<rect width="100%" height="100%" fill="url(#chao)"/>
${foto ? capa(cores, foto) : sinal(cores, FOTO.x - 112, FOTO.y - 150, 300)}
${sinal(cores, COLUNA.x, 60, 37)}
</svg>`
}

/** Quanto a palavra ocupa na fonte larga, em relação ao tamanho da letra. A estreita usa pouco mais da metade. */
const ocupa = (palavra: string) => Array.from(palavra).reduce(
  (soma, letra) => soma + (/[ijlI1.,'’·-]/u.test(letra) ? 0.38 : /[mwMW@]/.test(letra) ? 1.15 : 0.76), 0,
)
const PROPORCAO = { larga: 1, estreita: 0.57 }, ESPACO = 0.3

/** O número divide a linha com a palavra "contribuições". */
const letraDoNumero = (numero: string) => Math.min(132, Math.floor((COLUNA.largura - 264) / (ocupa(numero) * PROPORCAO.estreita)))

/** O maior tamanho em que o nome cabe em três linhas. Palavra comprida demais para a fonte larga vai na estreita. */
function letraDoNome(nome: string): { fontFamily: keyof typeof PROPORCAO; fontSize: number } {
  const palavras = nome.split(' ').map(ocupa)
  for (const fontFamily of ['larga', 'estreita'] as const) {
    for (let fontSize = 84; fontSize >= 44; fontSize -= 4) {
      const cabe = COLUNA.largura / (fontSize * PROPORCAO[fontFamily])
      let linhas = 1, usada = 0
      for (const palavra of palavras) {
        if (usada && usada + ESPACO + palavra > cabe) [linhas, usada] = [linhas + 1, 0]
        usada += palavra + (usada ? ESPACO : 0)
      }
      if (linhas <= 3 && palavras.every((palavra) => palavra <= cabe)) return { fontFamily, fontSize }
    }
  }
  return { fontFamily: 'estreita', fontSize: Math.min(44, Math.floor(COLUNA.largura / (Math.max(...palavras) * PROPORCAO.estreita))) }
}

async function baixarFoto(endereco: string) {
  try {
    const url = new URL(endereco)
    url.searchParams.set('s', '460')
    const resposta = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!resposta.ok) return null
    const original = sharp(await resposta.arrayBuffer()).rotate()
    const jpeg = await original.clone().resize(720, 720, { fit: 'cover' }).jpeg({ quality: 92 }).toBuffer()
    const pixels = await original.resize(96, 96, { fit: 'cover' }).ensureAlpha().raw().toBuffer()
    return { endereco: `data:image/jpeg;base64,${jpeg.toString('base64')}`, pixels: new Uint8ClampedArray(pixels) }
  } catch {
    return null
  }
}
