import type { Alvo, Gpu, Valores } from './gpu'
import { desvio, distancia, linearParaOklab, matizECroma, tom, type Rgb } from './cor'
import { limitar, misturar } from '../tempo'
import type { Lampada, Pessoa } from './pessoa'

/**
 * Ruído com derivadas exatas: x é o valor, yzw é a inclinação.
 * Adaptado de Inigo Quilez, com o embaralhador pcg3d de Mark Jarzynski e Marc Olano (MIT, ver public/licencas).
 */
export const RUIDO = `
uint embaralhar(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.x ^ v.y ^ v.z;
}
vec3 direcao(ivec3 p) {
  uint n = embaralhar(uvec3(p + 20000));
  return vec3(uvec3(n, n >> 10u, n >> 20u) & 1023u) / 511.5 - 1.;
}
vec4 ruido(vec3 x) {
  vec3 base = floor(x), w = x - base;
  ivec3 p = ivec3(base);
  vec3 u = w * w * w * (w * (w * 6. - 15.) + 10.), du = 30. * w * w * (w * (w - 2.) + 1.);
  vec3 ga = direcao(p), gb = direcao(p + ivec3(1, 0, 0)), gc = direcao(p + ivec3(0, 1, 0)), gd = direcao(p + ivec3(1, 1, 0));
  vec3 ge = direcao(p + ivec3(0, 0, 1)), gf = direcao(p + ivec3(1, 0, 1)), gg = direcao(p + ivec3(0, 1, 1)), gh = direcao(p + ivec3(1));
  float va = dot(ga, w), vb = dot(gb, w - vec3(1, 0, 0)), vc = dot(gc, w - vec3(0, 1, 0)), vd = dot(gd, w - vec3(1, 1, 0));
  float ve = dot(ge, w - vec3(0, 0, 1)), vf = dot(gf, w - vec3(1, 0, 1)), vg = dot(gg, w - vec3(0, 1, 1)), vh = dot(gh, w - vec3(1));
  float canto = -va + vb + vc - vd + ve - vf - vg + vh;
  float valor = va + u.x * (vb - va) + u.y * (vc - va) + u.z * (ve - va)
    + u.x * u.y * (va - vb - vc + vd) + u.y * u.z * (va - vc - ve + vg) + u.z * u.x * (va - vb - ve + vf) + canto * u.x * u.y * u.z;
  vec3 inclinacao = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.z * (ge - ga)
    + u.x * u.y * (ga - gb - gc + gd) + u.y * u.z * (ga - gc - ge + gg) + u.z * u.x * (ga - gb - ge + gf)
    + (-ga + gb + gc - gd + ge - gf - gg + gh) * u.x * u.y * u.z
    + du * (vec3(vb, vc, ve) - va + u.yzx * vec3(va - vb - vc + vd, va - vc - ve + vg, va - vb - ve + vf)
      + u.zxy * vec3(va - vb - ve + vf, va - vb - vc + vd, va - vc - ve + vg) + u.yzx * u.zxy * canto);
  return vec4(valor, inclinacao);
}`

/**
 * De "quanto de luz de cada lâmpada" para cor. Pouca luz é a cor funda da sala, mais luz é a cor das lâmpadas,
 * muita luz é quase branco. A luz é somada em partes (xyz) e total (w), e só vira cor no fim: assim nada suja.
 */
export const LAMPADAS = `
uniform vec3 cFundo, cSala, cPenumbra, cBranco;
uniform vec3 cLuz0, cLuz1, cLuz2, cMeio0, cMeio1, cMeio2, cSombra0, cSombra1, cSombra2;
uniform vec3 pRepouso, pFogo, pBrasa;

vec3 corDaLuz(vec3 partes) {
  vec3 p = max(partes, 0.);
  p = p * p * p;
  p /= max(p.x, max(p.y, p.z)) + 1e-6;
  vec3 c = cLuz0 * p.x + cLuz1 * p.y + cLuz2 * p.z;
  float m = max(c.r, max(c.g, c.b));
  return m > 1. ? mix(c / m, vec3(1.), clamp((m - 1.) * .28, 0., .5)) : c;
}
// No escuro a lâmpada mais forte decide sozinha: a média de duas cores escuras é lama.
vec3 maisForte(vec3 partes) {
  vec3 p = max(partes, 0.);
  p /= p.x + p.y + p.z + 1e-6;
  p = p * p;
  p = p * p;
  return p / (p.x + p.y + p.z + 1e-9);
}
// As três juntas em partes iguais fazem luz branca, nunca bege.
vec3 neutra(float d) {
  vec3 c = mix(cFundo, cSala, smoothstep(0., .35, d));
  c = mix(c, cPenumbra, smoothstep(.15, .7, d));
  c = mix(c, mix(cPenumbra, cBranco, .62), smoothstep(.55, 1.25, d));
  return mix(c, cBranco, 1. - exp(-max(0., d - 1.05) * 1.1));
}
// d: 0 é escuro, 1 é aceso, 3 ou mais é a luz dobrada sobre ela mesma.
vec3 acesa(vec3 partes, float d) {
  vec3 viva = corDaLuz(partes), p = maisForte(partes);
  vec3 c = mix(cFundo, cSala, smoothstep(0., .35, d));
  c = mix(c, cSombra0 * p.x + cSombra1 * p.y + cSombra2 * p.z, smoothstep(.12, .58, d));
  c = mix(c, cMeio0 * p.x + cMeio1 * p.y + cMeio2 * p.z, smoothstep(.46, .80, d));
  c = mix(c, viva, smoothstep(.70, 1.12, d));
  c = mix(c, mix(viva, cBranco, .62), 1. - exp(-max(0., d - 1.05) * .62));
  c = mix(c, cBranco * 1.06, smoothstep(1.6, 5.2, d));
  vec3 n = partes / max(partes.x + partes.y + partes.z, 1e-5);
  float igual = 1. - smoothstep(.42, .66, max(n.x, max(n.y, n.z)));
  return mix(c, neutra(d), igual * .9);
}
vec4 luz(vec3 partes, float d) { return vec4(partes * d, d); }
vec3 partesDe(vec4 l) { return l.rgb / max(l.r + l.g + l.b, 1e-4); }
vec3 revelar(vec4 l) { return acesa(l.rgb / max(l.a, 1e-4), l.a); }`

/** Quem faz o quê: `repouso` enche a sala, `fogo` é a luz que age, `brasa` é o acento. */
export function papeis({ escura }: Pessoa) {
  const fogo = escura === 0 ? 1 : 0
  return { repouso: escura, fogo, brasa: 3 - escura - fogo }
}

/** Valores dados por papel, devolvidos na ordem das lâmpadas. */
export function porLampada<T>(pessoa: Pessoa, repouso: T, fogo: T, brasa: T): [T, T, T] {
  const p = papeis(pessoa)
  const de = (i: number) => (i === p.repouso ? repouso : i === p.fogo ? fogo : brasa)
  return [de(0), de(1), de(2)]
}

export function valoresDasLampadas(pessoa: Pessoa): Valores {
  const { lampadas, escura } = pessoa
  const [s0, s1, s2] = lampadas.map((l) => sombraDe(l, lampadas[escura]))
  const [m0, m1, m2] = [s0, s1, s2].map((sombra, i) => meioDe(lampadas[i], sombra))
  return {
    cFundo: pessoa.fundo, cSala: pessoa.sala, cPenumbra: pessoa.penumbra, cBranco: pessoa.branco,
    cLuz0: lampadas[0].cor, cLuz1: lampadas[1].cor, cLuz2: lampadas[2].cor,
    cSombra0: s0, cSombra1: s1, cSombra2: s2, cMeio0: m0, cMeio1: m1, cMeio2: m2,
    pRepouso: porLampada(pessoa, 1, 0, 0), pFogo: porLampada(pessoa, 0, 1, 0), pBrasa: porLampada(pessoa, 0, 0, 1),
  }
}

/** A sombra de uma cor puxa para a cor da sala: verde-limão no escuro vira verde-azulado, não azeitona. */
function sombraDe(lampada: Lampada, sala: Lampada): Rgb {
  const longe = distancia(lampada.matiz, sala.matiz)
  const quente = lampada.pele || distancia(lampada.matiz, 20) < 45
  const quanto = lampada === sala ? 0 : quente ? (longe > 90 ? 0.16 : 0.3) : longe > 120 ? 0.5 : 0.42
  const matiz = lampada.matiz + desvio(lampada.matiz, sala.matiz) * quanto
  return tom(limitar(lampada.claridade * 0.66, 0.38, 0.56), 0.93, matiz)
}

/** Entre a sombra e a luz o matiz gira com força total, em vez de cortar caminho pelo cinza. */
function meioDe(lampada: Lampada, sombra: Rgb): Rgb {
  const a = linearParaOklab(sombra), b = linearParaOklab(lampada.cor)
  const de = matizECroma(a).matiz, ate = matizECroma(b).matiz
  return tom(misturar(a[0], b[0], 0.55), 0.9, de + desvio(de, ate) * 0.52)
}

export interface Dobras {
  /** Quanto o vidro entorta a luz. */
  curva: number
  escala: number
  /** Desfoque, em pixels do tecido. */
  maciez: number
  ganho?: number
  /** Quanto o brilho da foto aparece no tecido, de 0 a 1. */
  corpo: number
  deslocar?: [number, number]
  esticar?: [number, number]
  girar?: number
}

const LARGURA = 540, ALTURA = 960

/**
 * O tecido de luz: a foto é uma lâmpada, um vidro ondulado entorta os raios e eles caem na parede.
 * Onde a malha dobra, a luz se acumula de verdade, como no fundo de uma piscina.
 */
export function criarTecido(gpu: Gpu, pessoa: Pessoa) {
  const { gl } = gpu
  const mapa = gpu.textura(
    { largura: pessoa.mapa.lado, altura: pessoa.mapa.lado, dados: pessoa.mapa.dados },
    { formato: 'rgba16f', reducoes: true },
  )
  const dobrar = gpu.programa('tecido', `
in vec2 vOrigem;
in vec2 vUv;
uniform sampler2D mapa;
uniform vec2 passo;
uniform float ganho, corpo;
out vec4 saida;
void main() {
  // Quanto de área original cabe neste pixel: dobra concentra, estica espalha.
  vec2 a = dFdx(vOrigem), b = dFdy(vOrigem);
  float densidade = min(abs(a.x * b.y - a.y * b.x) / (passo.x * passo.y), 6.);
  vec4 m = textureLod(mapa, vec2(vUv.x, 1. - vUv.y), 0.);
  float d = densidade * mix(1., m.a * 1.5 + .15, corpo) * ganho;
  saida = vec4(m.rgb * d, d);
}`, `
layout(location = 0) in vec2 q;
uniform float t, curva, escala, girar;
uniform vec2 deslocar, esticar, proporcao;
out vec2 vOrigem;
out vec2 vUv;
${RUIDO}
void main() {
  vec2 p = q * 1.5 * proporcao;
  float c = cos(girar), s = sin(girar);
  mat2 giro = mat2(c, s, -s, c);
  vec3 onde = vec3((giro * p) * escala * esticar + deslocar, t);
  vec2 d = ruido(onde).yz + .3 * ruido(vec3(onde.xy * 1.9 + 7.7, t * 1.2 + 3.)).yz;
  d = (d * esticar) * giro;
  vOrigem = p;
  vUv = q * .5 + .5;
  gl_Position = vec4((p - d * curva) / proporcao, 0., 1.);
}`)
  const borrar = gpu.programa('tecido-desfoque', `
uniform sampler2D fonte;
uniform vec2 direcaoDoBorrao;
out vec4 saida;
void main() {
  vec2 px = 1. / vec2(textureSize(fonte, 0));
  vec4 soma = vec4(0.);
  float pesos = 0.;
  for (int i = -4; i <= 4; i++) {
    float peso = exp(-float(i * i) / 8.);
    soma += texture(fonte, (gl_FragCoord.xy + direcaoDoBorrao * float(i)) * px) * peso;
    pesos += peso;
  }
  saida = soma / pesos;
}`)
  const malha = grade(gpu, 300, 534)
  const cru = gpu.alvo(LARGURA, ALTURA, { amostras: 4 })
  const meio = gpu.alvo(LARGURA, ALTURA)
  const pronto: Alvo = gpu.alvo(LARGURA, ALTURA, { reducoes: true })
  const proporcao = [1, ALTURA / LARGURA]

  return {
    /** rgb é quanto de cada lâmpada, a é o total. */
    textura: pronto,
    desenhar(t: number, dobras: Dobras) {
      const { curva, escala, maciez, corpo, ganho = 1, deslocar = [0, 0], esticar = [1, 1], girar = 0 } = dobras
      cru.ligar()
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gpu.usar(dobrar, {
        t, curva, escala, girar, deslocar, esticar, proporcao, mapa, ganho, corpo,
        passo: [2 / LARGURA, (2 / ALTURA) * proporcao[1]],
      })
      malha.desenhar()
      gl.disable(gl.BLEND)
      cru.resolver()
      gpu.pintar(borrar, meio, { fonte: cru, direcaoDoBorrao: [maciez, 0] })
      gpu.pintar(borrar, pronto, { fonte: meio, direcaoDoBorrao: [0, maciez] })
    },
  }
}

export type Tecido = ReturnType<typeof criarTecido>

function grade(gpu: Gpu, colunas: number, linhas: number) {
  const pontos = new Float32Array((colunas + 1) * (linhas + 1) * 2)
  let n = 0
  for (let y = 0; y <= linhas; y++) {
    for (let x = 0; x <= colunas; x++) {
      pontos[n++] = (x / colunas) * 2 - 1
      pontos[n++] = (y / linhas) * 2 - 1
    }
  }
  const indices = new Uint32Array(colunas * linhas * 6)
  n = 0
  for (let y = 0; y < linhas; y++) {
    for (let x = 0; x < colunas; x++) {
      const a = y * (colunas + 1) + x, b = a + 1, c = a + colunas + 1, d = c + 1
      // A diagonal alterna para a malha não criar um padrão de listras.
      indices.set((x + y) & 1 ? [a, b, d, a, d, c] : [a, b, c, b, d, c], n)
      n += 6
    }
  }
  return gpu.malha({ dados: pontos, tamanhos: [2] }, indices)
}
