import { artistaDoAno } from '@/dominio/artista'
import { resumir } from '@/dominio/resumo'
import type { AnoDeCodigo, Artista, Resumo } from '@/dominio/tipos'
import type { Rgb } from './cor'
import { criarFotoGrande, type Foto } from './foto'
import { Gpu, type Alvo, type Textura, type Valores } from './gpu'
import { criarLetras, type Letras } from './letras'
import { criarTecido, papeis, valoresDasLampadas, type Tecido } from './luz'
import { lerPessoa, type Pessoa } from './pessoa'

/** Tudo é desenhado num palco de 1080 × 1920, qualquer que seja o tamanho da tela. */
export const LARGURA = 1080
export const ALTURA = 1920

/** O Instagram cobre o topo e a base do story: nada importante sai desta área. */
export const AREA = { esquerda: 64, direita: 1016, topo: 250, base: 1640 } as const
export const LARGURA_UTIL = AREA.direita - AREA.esquerda

/** O que todas as cenas dividem: a placa de vídeo, a foto, as três luzes e as letras. */
export interface Palco {
  gpu: Gpu
  ano: AnoDeCodigo
  resumo: Resumo
  artista: Artista
  pessoa: Pessoa
  foto: Textura
  tecido: Tecido
  letras: Letras
  /** Valores das lâmpadas para qualquer shader que use LAMPADAS. */
  lampadas: Valores
  /** Cor da lâmpada que age. */
  fogo: Rgb
  /** Onde a cena é desenhada, em luz linear. */
  quadro: Alvo
  /** Quanto a câmera está aberta: 1 é o normal. O filme mexe nela na passagem de uma cena para outra. */
  exposicao: number
  /** Grão que aguenta a compressão, para o vídeo e as imagens. Ao vivo o grão é o da película, que se mexe. */
  graoFixo: boolean
  /** O que só pode ser desenhado depois de os programas compilarem. */
  preparar(): void
  /** Igual ao quadro, com bordas suaves e profundidade, para cenas com malha 3D. */
  volume(): Alvo
  /** Passa o volume para o quadro. */
  achatar(): void
  /** Mede a luz que vai transbordar. Vem antes das letras, para elas continuarem nítidas. */
  medirBrilho(limiar?: number): void
  /** Leva o quadro para a tela, com a luz medida transbordando. */
  revelar(t: number, brilho?: number): void
  redimensionar(largura: number): void
}

export function criarPalco(tela: HTMLCanvasElement, ano: AnoDeCodigo, foto: Foto, largura: number): Palco {
  const gpu = new Gpu(tela)
  const pessoa = lerPessoa(foto.pixels, ano.linguagens)
  const resumo = resumir(ano)
  const { fogo } = papeis(pessoa)
  const revelador = criarRevelador(gpu)
  const grande = criarFotoGrande(gpu, foto)
  const copiar = gpu.programa('copiar', `
uniform sampler2D fonte;
out vec4 saida;
void main() { saida = texelFetch(fonte, ivec2(gl_FragCoord.xy), 0); }`)
  let volume: Alvo | null = null

  const palco: Palco = {
    gpu, ano, resumo, pessoa,
    artista: artistaDoAno(ano, resumo),
    foto: grande.textura,
    tecido: criarTecido(gpu, pessoa),
    letras: criarLetras(gpu),
    lampadas: valoresDasLampadas(pessoa),
    fogo: pessoa.lampadas[fogo].cor,
    quadro: undefined as unknown as Alvo,
    exposicao: 1,
    graoFixo: false,
    preparar: grande.ampliar,
    volume: () => (volume ??= gpu.alvo(tela.width, tela.height, { amostras: 4, profundidade: true })),
    achatar() {
      const cheio = palco.volume()
      cheio.resolver()
      gpu.pintar(copiar, palco.quadro, { fonte: cheio })
    },
    medirBrilho: (limiar = 0.55) => revelador.medir(palco.quadro, limiar),
    revelar: (t, brilho = 0.18) => revelador.revelar(palco.quadro, t, brilho, palco.exposicao, palco.graoFixo),
    redimensionar(nova) {
      if (palco.quadro && tela.width === nova) return
      tela.width = nova
      tela.height = Math.round((nova * ALTURA) / LARGURA)
      palco.quadro?.apagar()
      volume?.apagar()
      volume = null
      palco.quadro = gpu.alvo(tela.width, tela.height)
      revelador.redimensionar(tela.width, tela.height)
    },
  }
  palco.redimensionar(largura)
  return palco
}

/** Um ponto com valor infinito ou inválido vira escuro. Sem isto, o brilho o espalharia em um quadrado preto. */
const VALIDO = `
vec3 valido(vec3 c) {
  uvec3 expoente = floatBitsToUint(c) & 0x7f800000u;
  return any(equal(expoente, uvec3(0x7f800000u))) ? vec3(0.) : c;
}`

/**
 * Da luz para a tela: o brilho que transborda, a curva que segura o branco e um pouco de grão.
 * O grão é sorteado com o mesmo pcg3d de luz.ts (MIT, ver public/licencas).
 */
function criarRevelador(gpu: Gpu) {
  let halos: Alvo[] = []
  const reduzir = gpu.programa('revelar-reduzir', `
uniform sampler2D fonte;
uniform float limiar;
out vec4 saida;
${VALIDO}
void main() {
  vec2 px = 1. / vec2(textureSize(fonte, 0)), uv = gl_FragCoord.xy * 4. * px;
  vec3 soma = vec3(0.);
  float pesos = 0.;
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) {
    vec3 c = valido(texture(fonte, uv + vec2(x, y) * px).rgb);
    float l = max(c.r, max(c.g, c.b)), peso = 1. / (1. + l);
    soma += c * smoothstep(limiar, limiar + .6, l) * peso;
    pesos += peso;
  }
  saida = vec4(soma / pesos, 1.);
}`)
  const borrar = gpu.programa('revelar-desfoque', `
uniform sampler2D fonte;
uniform vec2 direcaoDoBorrao;
out vec4 saida;
void main() {
  vec3 soma = vec3(0.);
  float pesos = 0.;
  for (int i = -7; i <= 7; i++) {
    float peso = exp(-float(i * i) / 18.);
    soma += texture(fonte, uvDoAlvo() + direcaoDoBorrao / uAlvo * float(i)).rgb * peso;
    pesos += peso;
  }
  saida = vec4(soma / pesos, 1.);
}`)
  const revelar = gpu.programa('revelar', `
uniform sampler2D fonte, haloPerto, haloLonge;
uniform float brilho, exposicao, semente;
uniform bool graoFixo;
out vec4 saida;
${VALIDO}
uint embaralhar(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  return v.x ^ (v.y >> 3u);
}
float sorteio(uint k) { return float(embaralhar(uvec3(uvec2(gl_FragCoord.xy) + 4096u, k + uint(semente) * 977u)) & 65535u) / 65535.; }
// A compressão apaga o grão que se mexe, e sem grão o escuro vira degraus. Este não muda de um quadro para o outro
// e tem células de 2 pixels: custa poucos bits e continua lá até depois de a rede social comprimir de novo.
float celula(uvec2 p) { return float((embaralhar(uvec3(p, 1u)) & 65535u) + (embaralhar(uvec3(p, 2u)) & 65535u)) / 65535. - 1.; }
float grao() {
  vec2 g = gl_FragCoord.xy / 2., f = smoothstep(0., 1., fract(g));
  uvec2 p = uvec2(g);
  return mix(mix(celula(p), celula(p + uvec2(1, 0)), f.x), mix(celula(p + uvec2(0, 1)), celula(p + uvec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 c = valido(texelFetch(fonte, ivec2(gl_FragCoord.xy), 0).rgb);
  c += (texture(haloPerto, uvDoAlvo()).rgb * .55 + texture(haloLonge, uvDoAlvo()).rgb * .8) * brilho * exposicao;
  c *= exposicao;
  // Perto do branco a curva freia sem trocar a cor. Só a luz mais forte estoura.
  float m = max(c.r, max(c.g, c.b));
  if (m > .86) {
    float n = .86 + .14 * (1. - exp(-(m - .86) / .42));
    c = mix(c * (n / m), vec3(n), clamp((m - 1.) * .22, 0., .6));
  }
  c = clamp(c, 0., 1.);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float y = dot(c, vec3(.3, .6, .1));
  // No branco das letras o grão fixo pareceria sujeira.
  if (graoFixo) c += grao() * mix(8., 2., smoothstep(.5, .95, y)) / 255.;
  else {
    c += (sorteio(1u) + sorteio(2u) - 1.) * .022 * (.35 + 2.6 * y * (1. - y));
    c += (sorteio(3u) - .5) / 255.;
  }
  saida = vec4(c, 1.);
}`)

  return {
    redimensionar(largura: number, altura: number) {
      halos.forEach((h) => h.apagar())
      halos = [4, 4, 16, 16].map((n) => gpu.alvo(Math.ceil(largura / n), Math.ceil(altura / n)))
    },
    medir(cena: Alvo, limiar: number) {
      const [perto, pertoB, longe, longeB] = halos
      const desfocar = (alvo: Alvo, rascunho: Alvo) => {
        gpu.pintar(borrar, rascunho, { fonte: alvo, direcaoDoBorrao: [1, 0] })
        gpu.pintar(borrar, alvo, { fonte: rascunho, direcaoDoBorrao: [0, 1] })
      }
      gpu.pintar(reduzir, perto, { fonte: cena, limiar })
      desfocar(perto, pertoB)
      gpu.pintar(reduzir, longe, { fonte: perto, limiar: -1 })
      desfocar(longe, longeB)
    },
    revelar(cena: Alvo, t: number, brilho: number, exposicao: number, graoFixo: boolean) {
      gpu.pintar(revelar, null, {
        fonte: cena, haloPerto: halos[0], haloLonge: halos[2], brilho, exposicao, graoFixo,
        // O grão troca 24 vezes por segundo, como em película.
        semente: Math.floor(t * 24 + 1e-4) % 4096,
      })
    },
  }
}
