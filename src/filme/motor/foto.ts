import type { Alvo, Gpu, Textura } from './gpu'
import { fonte } from './letras'

export interface Foto {
  imagem: HTMLCanvasElement
  /** Miniatura de 96 × 96, de onde saem as cores do filme. */
  pixels: Uint8ClampedArray
}

const TEMPO_MAXIMO = 9_000

/** A foto vem do GitHub com permissão de uso em canvas. Fundo transparente vira branco. */
export async function carregarFoto(endereco: string): Promise<Foto> {
  const resposta = await fetch(endereco, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(TEMPO_MAXIMO) })
  if (!resposta.ok) throw new Error('A foto de perfil não carregou')
  const original = await createImageBitmap(await resposta.blob())
  const imagem = quadrado(original, Math.min(original.width, original.height, 512))
  original.close()
  return revelada(imagem)
}

/** Sem a foto, a capa é a inicial da pessoa sobre uma cor que é sempre a mesma para o mesmo usuário. */
export function fotoDeReserva(login: string): Foto {
  const tela = document.createElement('canvas'), lado = 460
  tela.width = tela.height = lado
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  const matiz = [...login].reduce((soma, letra) => (soma * 31 + letra.charCodeAt(0)) % 360, 7)
  const fundo = ctx.createLinearGradient(0, 0, lado, lado)
  fundo.addColorStop(0, `hsl(${matiz} 85% 58%)`)
  fundo.addColorStop(1, `hsl(${(matiz + 70) % 360} 80% 42%)`)
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, lado, lado)
  ctx.fillStyle = '#fff'
  ctx.font = fonte('larga', 270)
  ctx.textAlign = 'center'
  ctx.fillText(login[0].toUpperCase(), lado / 2, lado / 2 + 97)
  return revelada(tela)
}

const revelada = (imagem: HTMLCanvasElement): Foto => ({ imagem, pixels: lerPixels(quadrado(imagem, 96)) })

function quadrado(fonte: CanvasImageSource & { width: number; height: number }, lado: number): HTMLCanvasElement {
  const tela = document.createElement('canvas')
  tela.width = tela.height = lado
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, lado, lado)
  ctx.imageSmoothingQuality = 'high'
  const corte = Math.min(fonte.width, fonte.height)
  ctx.drawImage(fonte, (fonte.width - corte) / 2, (fonte.height - corte) / 2, corte, corte, 0, 0, lado, lado)
  return tela
}

const lerPixels = (tela: HTMLCanvasElement) =>
  tela.getContext('2d')!.getImageData(0, 0, tela.width, tela.height).data

/**
 * O GitHub entrega ampliada uma foto que subiu pequena. Reduzir pela metade e comparar mostra isso:
 * se nada se perdeu, o detalhe nunca existiu.
 */
function tamanhoReal(imagem: HTMLCanvasElement): number {
  const n = imagem.width
  if (n <= 260) return n
  const metade = Math.round(n / 2)
  const a = lerPixels(imagem), b = lerPixels(quadrado(quadrado(imagem, metade), n))
  let erro = 0
  for (let i = 0; i < a.length; i++) if (i % 4 < 3) erro += (a[i] - b[i]) ** 2
  const decibeis = 10 * Math.log10(65025 / (erro / (a.length * 0.75)))
  return decibeis > 34 ? metade : n
}

/** Tira o quadriculado do JPEG sem borrar o contorno. */
const LIMPAR = `
uniform sampler2D fonte;
uniform float rigor;
out vec4 saida;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), borda = textureSize(fonte, 0) - 1;
  vec3 centro = texelFetch(fonte, p, 0).rgb, soma = vec3(0.);
  float pesos = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec3 cor = texelFetch(fonte, clamp(p + ivec2(x, y), ivec2(0), borda), 0).rgb, d = cor - centro;
    float peso = exp(-float(x * x + y * y) / 3.2 - dot(d, d) * rigor);
    soma += cor * peso;
    pesos += peso;
  }
  saida = vec4(soma / pesos, 1.);
}`

/** Ampliação que segue a direção das bordas. Adaptada do EASU, do FSR 1.0 (AMD, MIT, ver public/licencas). */
const AMPLIAR = `
uniform sampler2D fonte;
uniform float contorno;
out vec4 saida;
vec3 px(ivec2 p) { return texelFetch(fonte, clamp(p, ivec2(0), textureSize(fonte, 0) - 1), 0).rgb; }
float brilho(vec3 c) { return c.b * .5 + (c.r * .5 + c.g); }
vec4 cubica(float t) {
  float a = -.6, t2 = t * t, t3 = t2 * t;
  return vec4(a * (t3 - 2. * t2 + t), (a + 2.) * t3 - (a + 3.) * t2 + 1., -(a + 2.) * t3 + (2. * a + 3.) * t2 - a * t, a * (t2 - t3));
}
void amostra(inout vec3 cor, inout float pesos, vec2 onde, vec2 dir, vec2 alcance, float lobo, float limite, vec3 c) {
  vec2 v = vec2(dot(onde, dir), dot(onde, vec2(-dir.y, dir.x))) * alcance;
  float d2 = min(dot(v, v), limite);
  float b = .4 * d2 - 1., a = lobo * d2 - 1.;
  b *= b; a *= a;
  b = 1.5625 * b - .5625;
  cor += c * b * a;
  pesos += b * a;
}
void medir(inout vec2 dir, inout float forca, float w, float a, float b, float c, float d, float e) {
  float dx = d - b, lx = clamp(abs(dx) / max(max(abs(d - c), abs(c - b)), 1e-5), 0., 1.);
  float dy = e - a, ly = clamp(abs(dy) / max(max(abs(e - c), abs(c - a)), 1e-5), 0., 1.);
  dir += vec2(dx, dy) * w;
  forca += (lx * lx + ly * ly) * w;
}
void main() {
  vec2 pp = gl_FragCoord.xy * vec2(textureSize(fonte, 0)) / uAlvo - .5;
  ivec2 o = ivec2(floor(pp));
  vec2 q = pp - vec2(o);
  vec3 b = px(o + ivec2(0, -1)), c = px(o + ivec2(1, -1));
  vec3 e = px(o + ivec2(-1, 0)), f = px(o), g = px(o + ivec2(1, 0)), h = px(o + ivec2(2, 0));
  vec3 i = px(o + ivec2(-1, 1)), j = px(o + ivec2(0, 1)), k = px(o + ivec2(1, 1)), l = px(o + ivec2(2, 1));
  vec3 n = px(o + ivec2(0, 2)), m = px(o + ivec2(1, 2));
  float bl = brilho(b), cl = brilho(c), el = brilho(e), fl = brilho(f), gl = brilho(g), hl = brilho(h);
  float il = brilho(i), jl = brilho(j), kl = brilho(k), ll = brilho(l), nl = brilho(n), ml = brilho(m);
  vec2 dir = vec2(0.);
  float forca = 0.;
  medir(dir, forca, (1. - q.x) * (1. - q.y), bl, el, fl, gl, jl);
  medir(dir, forca, q.x * (1. - q.y), cl, fl, gl, hl, kl);
  medir(dir, forca, (1. - q.x) * q.y, fl, il, jl, kl, nl);
  medir(dir, forca, q.x * q.y, gl, jl, kl, ll, ml);
  float r = dot(dir, dir);
  dir = r < 1. / 32768. ? vec2(1., 0.) : dir / sqrt(r);
  forca *= .5;
  forca *= forca;
  float esticar = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
  vec2 alcance = vec2(1. + (esticar - 1.) * forca, 1. - .5 * forca);
  float lobo = .5 + (.21 - .5) * forca, limite = 1. / lobo;
  vec3 cor = vec3(0.);
  float pesos = 0.;
  amostra(cor, pesos, vec2(0, -1) - q, dir, alcance, lobo, limite, b);
  amostra(cor, pesos, vec2(1, -1) - q, dir, alcance, lobo, limite, c);
  amostra(cor, pesos, vec2(-1, 1) - q, dir, alcance, lobo, limite, i);
  amostra(cor, pesos, vec2(0, 1) - q, dir, alcance, lobo, limite, j);
  amostra(cor, pesos, vec2(0, 0) - q, dir, alcance, lobo, limite, f);
  amostra(cor, pesos, vec2(-1, 0) - q, dir, alcance, lobo, limite, e);
  amostra(cor, pesos, vec2(1, 1) - q, dir, alcance, lobo, limite, k);
  amostra(cor, pesos, vec2(2, 1) - q, dir, alcance, lobo, limite, l);
  amostra(cor, pesos, vec2(2, 0) - q, dir, alcance, lobo, limite, h);
  amostra(cor, pesos, vec2(1, 0) - q, dir, alcance, lobo, limite, g);
  amostra(cor, pesos, vec2(1, 2) - q, dir, alcance, lobo, limite, m);
  amostra(cor, pesos, vec2(0, 2) - q, dir, alcance, lobo, limite, n);
  vec3 menor = min(min(f, g), min(j, k)), maior = max(max(f, g), max(j, k));
  vec3 nitida = min(maior, max(menor, cor / pesos));
  // Um pouco de bicúbica por cima: só o filtro de bordas deixaria a pele com cara de pintura.
  vec4 wx = cubica(q.x), wy = cubica(q.y);
  vec3 macia = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) macia += px(o + ivec2(x - 1, y - 1)) * wx[x] * wy[y];
  saida = vec4(mix(clamp(macia, 0., 1.), nitida, contorno), 1.);
}`

/** Nitidez que não cria halo. Adaptada do RCAS, do FSR 1.0 (AMD, MIT, ver public/licencas). */
const AFIAR = `
uniform sampler2D fonte;
uniform float nitidez;
uniform bool emLinear;
out vec4 saida;
vec3 px(ivec2 p) { return texelFetch(fonte, clamp(p, ivec2(0), textureSize(fonte, 0) - 1), 0).rgb; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 b = px(p + ivec2(0, -1)), d = px(p + ivec2(-1, 0)), e = px(p), f = px(p + ivec2(1, 0)), h = px(p + ivec2(0, 1));
  vec3 menor = min(min(b, d), min(f, h)), maior = max(max(b, d), max(f, h));
  vec3 folga = max(-min(menor, e) / (4. * maior + 1e-4), (1. - max(maior, e)) / (4. * menor - 4. - 1e-4));
  float lobo = max(-.1875, min(max(folga.r, max(folga.g, folga.b)), 0.)) * nitidez;
  vec3 c = clamp((lobo * (b + d + h + f) + e) / (4. * lobo + 1.), 0., 1.);
  if (emLinear) c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  saida = vec4(c, 1.);
}`

/** Uma foto de 200 pixels precisa aguentar o tamanho de um pôster. A textura nasce vazia e `ampliar` a preenche. */
export function criarFotoGrande(gpu: Gpu, { imagem }: Foto): { textura: Textura; ampliar(): void } {
  const limpar = gpu.programa('foto-limpar', LIMPAR)
  const ampliar = gpu.programa('foto-ampliar', AMPLIAR)
  const afiar = gpu.programa('foto-afiar', AFIAR)

  const inicial = tamanhoReal(imagem)
  const pequena = inicial < imagem.width || inicial <= 260
  const lados: number[] = []
  for (let lado = inicial; lado < 900;) lados.push((lado = Math.min(1024, lado * 2)))
  const final = lados[lados.length - 1] ?? inicial
  const pronta = gpu.alvo(final, final, { formato: 'srgb8', reducoes: true })

  return {
    textura: pronta,
    ampliar() {
      const original = gpu.textura(inicial === imagem.width ? imagem : quadrado(imagem, inicial), { suave: false })
      const rascunhos: Alvo[] = []
      const rascunho = (lado: number) => {
        const alvo = gpu.alvo(lado, lado, { formato: 'rgba8' })
        rascunhos.push(alvo)
        return alvo
      }
      let atual: Textura = original
      if (pequena) {
        const limpa = rascunho(inicial)
        gpu.pintar(limpar, limpa, { fonte: atual, rigor: 700 })
        atual = limpa
      }
      for (const lado of lados) {
        const maior = rascunho(lado), nitida = rascunho(lado)
        gpu.pintar(ampliar, maior, { fonte: atual, contorno: pequena ? 0.55 : 0.7 })
        gpu.pintar(afiar, nitida, { fonte: maior, nitidez: pequena ? 0.62 : 0.45, emLinear: false })
        atual = nitida
      }
      gpu.pintar(afiar, pronta, { fonte: atual, nitidez: pequena ? 0.2 : 0.15, emLinear: true })
      rascunhos.forEach((r) => r.apagar())
      original.apagar()
    },
  }
}
