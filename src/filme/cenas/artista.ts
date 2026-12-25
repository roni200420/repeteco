import type { IdDeArtista } from '@/dominio/tipos'
import { EMBLEMAS } from '../emblemas'
import { giro, type Vetor } from '../motor/camera'
import type { Alvo } from '../motor/gpu'
import { LARGA, caber, distanciaEntre, larguraDe, quebrar, type Estilo, type Rotulo } from '../motor/letras'
import { LAMPADAS, papeis, porLampada } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { BATIDA, misturar, pancada, saida, saidaExpressa, saidaForte, trecho } from '../tempo'
import type { CriarCena } from './cena'

const FRASE = { familia: 'texto', peso: 560, espaco: -0.004 } as const
const LINHA_DO_NOME = 0.92, LINHA_DA_FRASE = 65
/** O molde guarda a distância até o contorno. O emblema vai de -1 a 1 e sobra margem em volta. */
const MOLDE = { lado: 384, alcance: 1.25 }
/** Vidro: meia grossura e o chanfro, para dentro e para o fundo. Uma unidade é meio emblema. */
const MEIA = 0.2, CHANFRO = { largura: 0.14, altura: 0.09 }
/** Distância da câmera e da parede até o vidro, em pixels do palco. */
const FOCO = 2300, PAREDE = 420
/** Quantos quadradinhos de luz cada lâmpada joga no vidro, de cada lado. */
const CELULAS = 160
/** Como o troféu descansa: de três quartos, com a mesa virada para a luz da parede, que assim atravessa o miolo. */
const POSE = { y: 0.42, x: -0.3, z: -0.1 }
/** O bumbo cai em toda batida; a palma, na segunda e na quarta de cada compasso. */
const BUMBOS = [0, 1, 2, 3, 4, 5, 6, 7], PALMAS = [1, 3, 5, 7]
/** Para que lado a luz da parede pula em cada batida. Na cabeça do segundo compasso, o pulo é dobrado. */
const PULOS = [0, 1, -1, 1, -2, 1, -1, 1]
/** O vidro chega ao lugar com a primeira palma e dá uma volta inteira na cabeça do segundo compasso. */
const CHEGADA = BATIDA, VOLTA = BATIDA * 4

const f = (x: number) => x.toFixed(5)
const norma = Math.hypot(CHANFRO.largura, CHANFRO.altura)

/**
 * Raio contra o bloco de vidro. Quem usa diz como ler o molde, em campo().
 * A entrada na caixa é adaptada de Inigo Quilez (MIT, ver public/licencas).
 */
const VIDRO = `
uniform sampler2D molde;
uniform mat3 vidroGiro;
uniform vec3 vidroPosicao;
uniform vec2 vidroCaixa;
uniform float vidroMetade;
const float MEIA = ${f(MEIA)}, FOCO = ${f(FOCO)}, PAREDE = ${f(PAREDE)}, NO_MOLDE = ${f(0.5 / MOLDE.alcance)};
const vec3 CHANFRO = vec3(${f(CHANFRO.altura / norma)}, ${f(CHANFRO.largura / norma)}, ${f((CHANFRO.largura * CHANFRO.altura) / norma)});
float quina = .008, cuidado = 1.;

// O molde com curva cúbica entre os pontos. Com retas, cada ponto viraria uma lente e a luz se encheria de riscos.
vec3 curvo(vec2 p) {
  vec2 n = vec2(textureSize(molde, 0)), x = (p * NO_MOLDE + .5) * n - .5, i = floor(x), k = x - i, r = 1. - k;
  vec2 w0 = r * r * r / 6., w1 = (4. - 6. * k * k + 3. * k * k * k) / 6., w3 = k * k * k / 6., g0 = w0 + w1, g1 = 1. - g0;
  vec4 h = vec4((i - .5 + w1 / g0) / n, (i + 1.5 + w3 / g1) / n);
  return (textureLod(molde, h.xy, 0.).xyz * g0.x + textureLod(molde, h.zy, 0.).xyz * g1.x) * g0.y
    + (textureLod(molde, h.xw, 0.).xyz * g0.x + textureLod(molde, h.zw, 0.).xyz * g1.x) * g1.y;
}
vec3 campo(vec2 p);
vec3 campoDaFace(vec2 p);
float corte(float a, float b) { return a * CHANFRO.x + b * CHANFRO.y + CHANFRO.z; }
vec3 normalEm(vec3 p) {
  vec3 c = campoDaFace(p.xy);
  float b = abs(p.z) - MEIA;
  vec3 w = exp(clamp(vec3(c.x, b, corte(c.x, b)) / quina, -30., 1.));
  return normalize(vec3(c.yz * (w.x + w.z * CHANFRO.x), sign(p.z) * (w.y + w.z * CHANFRO.y)) + vec3(0., 0., 1e-5));
}
// Do lado de fora até a superfície. Devolve a distância, ou -1, e a menor folga de quem passa direto.
float entrar(vec3 o, vec3 d, out vec3 c, out float perto) {
  vec3 m = 1. / (d + 1e-6), n = m * o, k = abs(m) * vec3(vidroCaixa, MEIA), t1 = -n - k, t2 = -n + k;
  float t = max(max(t1.x, t1.y), max(t1.z, 0.)), fim = min(min(t2.x, t2.y), t2.z);
  c = vec3(1., 0., 0.);
  perto = 1.;
  if (t > fim) return -1.;
  float lado = max(length(d.xy), 1e-4), ritmo = lado * CHANFRO.x + abs(d.z) * CHANFRO.y;
  for (int i = 0; i < 36; i++) {
    vec3 p = o + d * t;
    c = campo(p.xy);
    float x = corte(c.x, abs(p.z) - MEIA), falta = max(c.x / lado, x / ritmo);
    perto = min(perto, max(c.x, x));
    if (falta < .0008) return t;
    t += falta * cuidado;
    if (t > fim) break;
  }
  return -1.;
}
// Por dentro: quica nas faces até achar por onde sair. Quem quica demais volta com -1.
int atravessar(inout vec3 p, inout vec3 d, float n, int limite, out float caminho) {
  int batidas = 0;
  caminho = 0.;
  for (int i = 0; i < 44; i++) {
    vec3 c = campo(p.xy);
    float lado = length(d.xy), a = max(dot(c.yz, d.xy), lado * .34) + 1e-4, z = d.z < 0. ? -1. : 1.;
    float s = min(-c.x / a, (MEIA - p.z * z) / (abs(d.z) + 1e-4));
    float r1 = a * CHANFRO.x + d.z * CHANFRO.y, r2 = a * CHANFRO.x - d.z * CHANFRO.y;
    if (r1 > 1e-3) s = min(s, -corte(c.x, p.z - MEIA) / r1);
    if (r2 > 1e-3) s = min(s, -corte(c.x, -p.z - MEIA) / r2);
    p += d * s;
    caminho += s;
    if (abs(s) > .0012) continue;
    vec3 N = normalEm(p), fora = refract(d, -N, n);
    if (dot(fora, fora) > .5) {
      d = fora;
      return batidas;
    }
    if (++batidas > limite) return -1;
    d = reflect(d, N);
    p -= N * .004;
  }
  return -1;
}
`

/** Cada lâmpada tem uma grade de raios do tamanho do vidro. sombras diz onde ela cairia na parede: centro e meia medida. */
const GRADE = `
uniform vec4 sombras[3];
const int CELULAS = ${CELULAS}, PONTOS = CELULAS + 1;
`

/**
 * O tipo de artista é um troféu: o emblema vira um bloco grosso de vidro lapidado na frente de uma parede. Nada aqui é
 * pintado: a luz das três lâmpadas atravessa o vidro raio por raio, entorta, junta e faz a sombra e os brilhos da parede,
 * e é essa parede que se vê, torta de novo, por dentro dele.
 */
export const artista: CriarCena = (palco) => {
  const { gpu, letras, pessoa, fogo, lampadas, tecido } = palco, { gl } = gpu
  const emblema = medirEmblema(palco.artista.id)
  const [molde, moldeRedondo] = [emblema.molde, emblema.moldeRedondo].map((dados) => {
    const lado = Math.sqrt(dados.length / 4)
    return gpu.textura({ largura: lado, altura: lado, dados }, { formato: 'rgba16f' })
  })

  // Primeiro, onde cada raio de cada lâmpada cai na parede depois do vidro.
  const pouso = gpu.alvo(CELULAS + 1, (CELULAS + 1) * 3)
  const lancar = gpu.programa('artista-raios', `${VIDRO}${GRADE}
uniform vec3 lampada[3];
uniform vec3 indices;
out vec4 saida;
// Para a luz o vidro é mais redondo: as curvas juntam os raios em linhas limpas.
vec3 campo(vec2 p) { return curvo(p); }
vec3 campoDaFace(vec2 p) { return campo(p); }
void main() {
  quina = .03;
  cuidado = .5;
  ivec2 onde = ivec2(gl_FragCoord.xy);
  int i = onde.y / PONTOS;
  onde.y -= i * PONTOS;
  vec3 L = lampada[i];
  vec2 reto = sombras[i].xy + (vec2(onde) / float(CELULAS) * 2. - 1.) * sombras[i].zw;
  vec3 o = (L - vidroPosicao) * vidroGiro / vidroMetade, d = normalize(vec3(reto, -PAREDE) - L) * vidroGiro, c;
  float perto, t = entrar(o, d, c, perto);
  // Quanto o vidro desviou o raio, se ele chegou à parede, e a sombra.
  saida = vec4(0., 0., 0., t > 0. ? 1. : 1. - smoothstep(0., .03, perto));
  if (t < 0.) return;
  vec3 p = o + d * t, N = normalEm(p);
  float caminho;
  d = refract(d, N, 1. / indices[i]);
  p -= N * .003;
  int batidas = atravessar(p, d, indices[i], 1, caminho);
  p = vidroPosicao + vidroGiro * p * vidroMetade;
  d = vidroGiro * d;
  if (d.z < -.1 && batidas >= 0) saida.xyz = vec3(clamp(p.xy + d.xy * ((-PAREDE - p.z) / d.z) - reto, -4000., 4000.), 1.);
}`)

  // Depois, cada raio vira uma mancha de luz onde caiu, esticada como o vidro a esticou. A energia é sempre a mesma: a
  // mancha que encolhe fica mais forte.
  const desviada = gpu.alvo(540, 960, { reducoes: true })
  const desviar = gpu.programa('artista-causticas', `
in vec2 vLonge;
flat in vec3 vLuz;
out vec4 saida;
void main() { saida = vec4(vLuz * exp(-.5 * dot(vLonge, vLonge)), 1.); }`, `${GRADE}
uniform sampler2D pouso;
out vec2 vLonge;
flat out vec3 vLuz;
vec4 raio(int i, ivec2 c) { return texelFetch(pouso, c + ivec2(0, i * PONTOS), 0); }
// Do raio c ao vizinho daquele lado, medido na parede. Vizinho que não chegou lá fica longe demais para contar.
vec2 ate(int i, ivec2 c, vec2 daqui, ivec2 eixo, int lado, vec2 passo) {
  ivec2 v = c + eixo * lado;
  vec4 la = min(v.x, v.y) < 0 || max(v.x, v.y) > CELULAS ? vec4(0.) : raio(i, v);
  return la.z > 0. ? (la.xy - daqui) * float(lado) + vec2(eixo) * passo : vec2(1e4);
}
void main() {
  int i = gl_InstanceID / (PONTOS * PONTOS), k = gl_InstanceID % (PONTOS * PONTOS);
  ivec2 c = ivec2(k % PONTOS, k / PONTOS);
  vec4 s = sombras[i], aqui = raio(i, c);
  vec2 passo = 2. / float(CELULAS) * s.zw, canto = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  gl_Position = vec4(0., 0., -9., 1.);
  vLonge = canto * 2.3;
  vLuz = vec3(0.);
  if (aqui.z <= 0.) return;
  // Quanto a luz se abre em cada direção da grade: a média dos dois lados. Se um caiu bem mais longe, entrou por outra
  // face do vidro e não conta.
  mat2 abre;
  for (int j = 0; j < 2; j++) {
    ivec2 eixo = ivec2(1 - j, j);
    vec2 um = ate(i, c, aqui.xy, eixo, -1, passo), outro = ate(i, c, aqui.xy, eixo, 1, passo);
    float a = length(um), b = length(outro);
    abre[j] = max(a, b) < 6. * min(a, b) ? (um + outro) * .5 : a < b ? um : outro;
  }
  // A mancha é uma gaussiana. A lâmpada tem tamanho, então nem no foco ela vira um ponto.
  mat2 m = .4 * abre * transpose(abre) + mat2(9.);
  float meio = (m[0][0] + m[1][1]) * .5, desvio = length(vec2((m[0][0] - m[1][1]) * .5, m[0][1]));
  float giro = .5 * atan(2. * m[0][1], m[0][0] - m[1][1]);
  vec2 raios = sqrt(vec2(meio + desvio, max(meio - desvio, 9.))), eixo = vec2(cos(giro), sin(giro));
  float densidade = passo.x * passo.y / (6.2832 * raios.x * raios.y);
  // Quanto mais esticada, menos ela é luz de verdade. E o que cai longe se perde.
  densidade *= smoothstep(1., .4, raios.x / (length(passo) * 8.));
  vec2 q = s.xy + (vec2(c) / float(CELULAS) * 2. - 1.) * s.zw + aqui.xy;
  densidade *= exp(-pow(length((q - s.xy) / max(s.z, s.w)) / .65, 8.));
  if (densidade < .01) return;
  vLuz = vec3(i == 0, i == 1, i == 2) * densidade * 1.7;
  q += eixo * vLonge.x * raios.x + vec2(-eixo.y, eixo.x) * vLonge.y * raios.y;
  gl_Position = vec4(q * ${f(FOCO / (FOCO + PAREDE))} / vec2(540., 960.), 0., 1.);
}`)

  // O tecido de luz é desenhado uma vez e desliza pela parede. Refeito a cada quadro, custaria tanto quanto o vidro.
  const dobras = gpu.alvo(540, 960)
  const parede = gpu.alvo(540, 960, { reducoes: true })
  const iluminar = gpu.programa('artista-parede', `${LAMPADAS}${GRADE}
uniform sampler2D dobras, pouso, desviada;
uniform vec2 vento;
uniform vec3 forca;
// Cada refletor é um ovo de luz: a altura do centro, a meia largura e até onde ele vai para cima e para baixo.
uniform vec4 focos[3];
out vec4 saida;
// Quanto da lâmpada i o vidro esconde deste ponto da parede.
float sombra(int i, vec2 w) {
  vec2 q = (w - sombras[i].xy) / sombras[i].zw, onde = (q * .5 + .5) * float(CELULAS) + .5;
  if (max(abs(q.x), abs(q.y)) > 1.) return 0.;
  return texture(pouso, vec2(onde.x, onde.y + float(i * PONTOS)) / vec2(PONTOS, PONTOS * 3)).a;
}
void main() {
  vec2 px = noPalco(), uv = uvDoAlvo(), w = vec2(px.x - 540., 960. - px.y) * ${f((FOCO + PAREDE) / FOCO)};
  // O brilho nítido e um halo em volta dele.
  vec3 c = mix(textureLod(desviada, uv, 0.), textureLod(desviada, uv, 3.), .2).rgb;
  for (int i = 0; i < 3; i++) {
    // A lâmpada tem tamanho, então a beira da sombra é macia.
    float escuro = 0.;
    for (int j = 0; j < 4; j++) escuro += sombra(i, w + mat2(.4, -.9, .9, .4) * (vec2(j & 1, j >> 1) * 12. - 6.)) * .25;
    vec4 foco = focos[i];
    vec2 longe = vec2(px.x - 540., px.y - foco.x) / vec2(foco.y, px.y > foco.x ? foco.w : foco.z);
    c[i] = (c[i] + 1. - escuro) * forca[i] * exp(-dot(longe, longe));
  }
  c *= mix(.8, 1.25, clamp(texture(dobras, .5 + (uv - .5) * .84 + vento).a * .5, 0., 1.));
  saida = vec4(c, c.x + c.y + c.z) + luz(pRepouso, .10);
}`)

  const quadro = gpu.programa('artista', `${LAMPADAS}${VIDRO}
uniform sampler2D parede, joia;
uniform vec3 indices;
uniform float aceso, varredura, rigor;
uniform bool conferir;
out vec4 saida;
vec3 campo(vec2 p) { return textureLod(molde, p * NO_MOLDE + .5, 0.).xyz; }
vec3 campoDaFace(vec2 p) { return curvo(p); }
vec2 uvDaParede(vec2 w) { return (w * (FOCO / (FOCO + PAREDE)) + vec2(540., 960.)) / vec2(1080., 1920.); }
float janela(vec2 p, vec2 c, vec2 h, float s) { vec2 q = abs(p - c) - h; return smoothstep(s, -s, max(q.x, q.y)); }
vec2 naSala(vec3 d) { return d.xy / (max(d.z, 0.) + .06); }
// A sala na frente do vidro, para a luz que quica lá dentro e volta: as lâmpadas do chão e o escuro.
vec4 sala(vec3 d) {
  vec2 p = naSala(d);
  return luz(pRepouso, .10 + .20 * smoothstep(-.6, 1., d.y))
    + luz(pFogo, 2.2 * janela(p, vec2(-.4, -.65), vec2(.5, .3), .1))
    + luz(pBrasa, 1.6 * janela(p, vec2(.5, -.75), vec2(.35, .35), .1))
    + luz(pRepouso, 1.2 * janela(p, vec2(.2, 1.3), vec2(1.2, .3), .1));
}
// O que o vidro reflete por fora: caixas de luz compridas, como numa foto de joia. Atrás dele só há a parede acesa.
vec3 reflexo(vec3 d) {
  vec2 p = naSala(d);
  vec3 caixas = cBranco * 12. * janela(p, vec2(-2.2, .4), vec2(.5, 1.4), .08)
    + cBranco * 12. * janela(p, vec2(1.5 + varredura, -.2), vec2(.18, 1.6), .05)
    + corDaLuz(pFogo) * 8. * janela(p, vec2(0., -1.6), vec2(1.2, .3), .08);
  vec3 frente = mix(cFundo, cSala, smoothstep(-.4, .9, d.y)) * .7;
  return mix(corDaLuz(pBrasa) * .6, frente, smoothstep(-.2, .15, d.z)) + caixas * smoothstep(0., .12, d.z);
}
vec4 vidro(vec2 px) {
  vec3 o = (vec3(0., 0., FOCO) - vidroPosicao) * vidroGiro / vidroMetade;
  vec3 d = normalize(vec3(px.x - 540., 960. - px.y, -FOCO)) * vidroGiro, c;
  float perto, t = entrar(o, d, c, perto);
  if (t < 0.) return vec4(0.);
  vec3 p = o + d * t, N = normalEm(p), partes = vec3(0.);
  float longo = 0., calor = 1. + dot((vidroGiro * p).xy, vec2(.3, -.4));
  // Cada lâmpada entorta um pouco diferente. O limite sempre dá três; escrito assim, o compilador não abre o laço.
  for (int j = 0; j < int(min(vidroMetade, 3.)); j++) {
    vec3 so = vec3(j == 0, j == 1, j == 2), q = p - N * .003;
    float n = dot(indices, so), dono = dot(pFogo, so), caminho, passa;
    vec3 r = refract(d, N, 1. / n);
    int batidas = atravessar(q, r, n, 4, caminho);
    caminho = max(caminho, 0.);
    vec3 P = vidroPosicao + vidroGiro * q * vidroMetade, D = vidroGiro * r;
    longo += max(caminho - ${f(MEIA * 2.3)}, 0.) / 3.;
    if (D.z < -.02) passa = dot(textureLod(parede, clamp(uvDaParede(P.xy + D.xy * ((-PAREDE - P.z) / D.z)), .002, .998), .5).rgb, so);
    else passa = mix(dot(sala(D).rgb, so), (.25 + .5 * dono) * calor, .5);
    // Depois de muitas voltas não sobra imagem, só luz, mais forte do lado das lâmpadas do chão.
    passa = mix(passa, (.25 + .5 * dono) * calor, batidas < 0 ? 1. : smoothstep(1.5, 4., float(batidas)));
    // O vidro é tingido: quanto mais fundo a luz passa, mais fica só a cor dele.
    partes += so * passa * mix(exp(-caminho * .35), 1., dono);
  }
  // Acrílico aceso: a luz presa lá dentro escapa por onde o caminho é comprido e pelas bordas.
  float lado = smoothstep(.96, .15, abs(N.z)), beira = smoothstep(.05, .12, abs(p.z));
  vec4 A = vec4(partes, partes.x + partes.y + partes.z)
    + luz(pFogo, aceso * calor * (.55 * (1. - exp(-longo * 1.6)) + lado * mix(.3, .75, beira)));
  // Cada quina, onde duas faces se encontram, é um fio de luz: ali as duas maiores das três medidas empatam.
  float topo = abs(p.z) - MEIA, corta = corte(c.x, topo), maior = max(max(c.x, topo), corta), menor = min(min(c.x, topo), corta);
  float fio = exp((c.x + topo + corta - maior - menor) / .012) * mix(.35, 1., smoothstep(-.03, 0., c.x));
  float espelho = .04 + .96 * pow(1. - clamp(-dot(d, N), 0., 1.), 5.);
  vec3 cor = mix(revelar(A), reflexo(vidroGiro * reflect(d, N)), espelho);
  return vec4(cor + corDaLuz(pFogo) * aceso * (1.3 * fio + .18 * lado), 1.);
}
void main() {
  vec2 px = noPalco();
  vec4 s = vec4(0.);
  int vezes = 1;
  if (conferir) {
    // Segunda passada: só onde os vizinhos discordam vale a pena olhar o vidro mais vezes.
    ivec2 aqui = ivec2(gl_FragCoord.xy);
    vec4 menor = s = texelFetch(joia, aqui, 0), maior = s;
    for (int i = 0; i < 4; i++) {
      vec4 v = texelFetch(joia, aqui + ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1), 0);
      menor = min(menor, v);
      maior = max(maior, v);
    }
    vec4 salto = sqrt(max(maior, 0.)) - sqrt(max(menor, 0.));
    vezes = max(max(salto.r, salto.g), max(salto.b, salto.a)) > rigor ? 3 : 0;
  }
  for (int i = 0; i < vezes; i++) {
    float a = float(i) * 2.0944 + .4;
    s += vidro(px + (conferir ? vec2(cos(a), sin(a)) * .4 * 1080. / uAlvo.x : vec2(0.)));
  }
  if (!conferir) {
    saida = s;
    return;
  }
  if (vezes > 0) s *= .25;
  saida = vec4(revelar(texture(parede, uvDoAlvo())) * (1. - s.a) + s.rgb, 1.);
}`)
  let joia: Alvo | null = null

  const frase = linhasDaFrase(palco.artista.frase).map((l) => letras.texto(l.texto, l.estilo))
  const baseDaFrase = 1626 - (frase.length - 1) * LINHA_DA_FRASE
  const { linhas, tamanho, passo, baseDoNome, topoDoNome, lugar } = compor(palco.artista.nome, baseDaFrase - 108, emblema.contorno)
  const rotulos = linhas.map((l) => letras.texto(l, { ...LARGA, tamanho }))
  const indices = porLampada(pessoa, 1.44, 1.5, 1.57)

  // Quem acende a parede atrás do vidro é a brasa; atrás do nome, a cor da sala. As duas se encontram logo acima dele.
  // Amarelo e verde só são bonitos bem acesos, e laranja no escuro vira marrom: aí a luz é mais forte e mais larga.
  const papel = papeis(pessoa), { claridade } = pessoa.lampadas[papel.brasa], { matiz } = pessoa.lampadas[papel.repouso]
  const quente = matiz > 35 && matiz < 115, daSala = quente ? 0.85 : 0.4, daParede = claridade < 0.85 ? 0.7 : 1.1
  const encontro = topoDoNome - 60, centro = lugar.y - 20, larga = quente ? 1400 : 800
  const focos = porLampada(pessoa,
    [1500, 900, (1500 - encontro) * (quente ? 2 : 1.4), 600], [700, 800, 800, 900], [centro, larga, larga, encontro - centro],
  ).flat()

  /** Começa colado na câmera, cai e bate no lugar. Depois só respira, até saltar e dar a volta. */
  const colocar = (t: number, bumbo: number) => {
    const perto = 1 - trecho(t, 0, CHEGADA) ** 4, desde = t - CHEGADA
    const volta = 1 - saidaForte(trecho(t, VOLTA, VOLTA + 1.4)), salto = Math.sin(Math.PI * saida(trecho(t, VOLTA, VOLTA + 1)))
    const noLugar = [lugar.x - 540, 960 - lugar.y, salto * 220 + bumbo * 18 - pancada(desde, 8) * Math.sin(desde * 26) * 110]
    // De perto, todo emblema enche a tela do mesmo jeito, qualquer que seja o tamanho dele no lugar.
    const longe = lugar.metade / 950, naCamera = [0, 120 * longe, FOCO * (1 - longe) - t * 300]
    return {
      // Em movimento rápido ninguém vê serrilhado por dentro: aí só o contorno do vidro é conferido.
      rigor: 0.22 + 0.6 * Math.max(perto, salto * 0.6),
      vidroMetade: lugar.metade,
      vidroPosicao: noLugar.map((v, i) => misturar(v, naCamera[i], perto)),
      vidroGiro: giro(
        POSE.y + Math.sin(t * 0.7 + 1) * 0.06 - perto * (1.2 - t * 0.5) - volta * Math.PI * 2,
        POSE.x + perto * 0.5, POSE.z + perto * 0.6,
      ),
    }
  }
  /** A cada batida a luz da parede pula para um lado e volta devagar: a sombra e os brilhos dançam, o vidro e o nome ficam. */
  const acharLampadas = (t: number) => {
    const pulo = PULOS.reduce((soma, para, b) => soma + para * pancada(t - b * BATIDA, 4), 0)
    return porLampada<Vetor>(pessoa,
      [-100, -300, 2200], [-150, 350, 2200], [600 + pulo * 380 + Math.sin(t * 0.9) * 120, -600 + Math.cos(t * 1.1) * 70, 1900],
    )
  }
  /** Onde cai a sombra do vidro para cada lâmpada, com folga: centro e meia medida. */
  const medirSombras = ({ vidroGiro: g, vidroPosicao: [x, y, z] }: ReturnType<typeof colocar>, lampadas: Vetor[]) => {
    const [largura, altura, fundo] = [0, 1, 2].map((i) =>
      (Math.abs(g[i]) * emblema.caixa[0] + Math.abs(g[i + 3]) * emblema.caixa[1] + Math.abs(g[i + 6]) * MEIA) * 1.05 * lugar.metade)
    return lampadas.flatMap(([lx, ly, lz]) => {
      const k = (PAREDE + lz) / (lz - z), dx = (x - lx) / (lz - z), dy = (y - ly) / (lz - z)
      // A luz inclinada também mostra a fundura do vidro.
      return [x + dx * (PAREDE + z), y + dy * (PAREDE + z), (largura + fundo * Math.abs(dx)) * k, (altura + fundo * Math.abs(dy)) * k]
    })
  }

  return {
    preparar() {
      tecido.desenhar(12, { curva: 0.7, escala: 0.45, maciez: 3, corpo: 0.4, esticar: [2.2, 0.35], girar: 0.3, deslocar: [0.8, 0.3] })
      tecido.textura.ligar()
      gl.bindTexture(gl.TEXTURE_2D, dobras.textura)
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, dobras.largura, dobras.altura)
    },
    desenhar(t) {
      if (joia?.largura !== palco.quadro.largura) {
        joia?.apagar()
        joia = gpu.alvo(palco.quadro.largura, palco.quadro.altura)
      }
      const bumbo = bater(t, BUMBOS, 7), palma = bater(t, PALMAS, 5)
      const pose = colocar(t, bumbo), lampada = acharLampadas(t), sombras = medirSombras(pose, lampada)
      const vidro = { ...pose, molde, vidroCaixa: emblema.caixa, indices }
      // A parede está quase apagada até o vidro bater nela.
      const chegou = t >= CHEGADA - 0.001, clarao = chegou ? 1 + 0.6 * pancada(t - CHEGADA, 5) : 0.4

      gpu.pintar(lancar, pouso, { ...vidro, molde: moldeRedondo, lampada: lampada.flat(), sombras })
      desviada.ligar()
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gpu.usar(desviar, { sombras, pouso })
      gpu.cartoes((CELULAS + 1) ** 2 * 3)
      gl.disable(gl.BLEND)
      desviada.resolver()
      gpu.pintar(iluminar, parede, {
        ...lampadas, dobras, sombras, pouso, desviada, focos, vento: [Math.sin(t * 0.6) * 0.06, t * 0.014 - 0.03],
        forca: porLampada(pessoa,
          daSala * Math.min(1, clarao) * (1 + 0.25 * palma), 0.13 * (1 + 0.8 * palma), daParede * clarao * (0.97 + 0.3 * bumbo),
        ),
      })

      const desdeAPalma = ((t / BATIDA + 1) % 2) * BATIDA
      const comum = {
        ...lampadas, ...vidro, parede,
        aceso: 0.9 + 0.3 * bumbo + 0.5 * palma,
        // A cada palma, um risco de luz corre pelas faces.
        varredura: -3.2 * (1 - saida(trecho(desdeAPalma, 0, 0.5))),
      }
      gpu.pintar(quadro, joia, { ...comum, joia: parede, conferir: false })
      gpu.pintar(quadro, palco.quadro, { ...comum, joia, conferir: true })
      palco.medirBrilho(0.95)

      const subir = (rotulo: Rotulo, x: number, y: number, batida: number, altura: number) => {
        const k = saidaExpressa(trecho(t, BATIDA * batida, BATIDA * batida + 0.75))
        if (k <= 0) return
        letras.pintar(rotulo, palco.quadro, x, y + (1 - k) * altura * 1.04, {
          cor: pessoa.branco, corDoQuadradinho: fogo,
          // A luz vem de baixo, da direita: a sombra das letras sobe para a esquerda, como a do vidro.
          sombra: 0.35 * k, corDaSombra: pessoa.fundo, deslocarSombra: [-10, -12],
          janela: [0, y - altura * 0.9, 1080, y + altura * 0.3],
        })
      }
      // Uma linha por batida, e tudo está escrito quando o vidro dá a volta. Um nome de três linhas anda mais rápido.
      const ritmo = rotulos.length > 2 ? 0.5 : 1
      rotulos.forEach((r, i) => subir(r, AREA.esquerda - tamanho * 0.035, baseDoNome + i * passo, 1 + i * ritmo, tamanho))
      frase.forEach((r, i) => subir(r, AREA.esquerda, baseDaFrase + i * LINHA_DA_FRASE, rotulos.length > 1 ? 3 + i / 4 : 2 + i, 54))
      palco.revelar(t, 0.4)
    },
  }
}

const bater = (t: number, batidas: number[], queda: number) => batidas.reduce((soma, b) => soma + pancada(t - b * BATIDA, queda), 0)

/** O nome vai do maior tamanho que cabe para baixo, até sobrar em cima um lugar digno para o emblema. */
function compor(nome: string, ultimaBase: number, contorno: number[][]) {
  const { linhas, tamanho: maior } = nomeEmLinhas(nome), pose = giro(POSE.y, POSE.x, POSE.z)
  // A cedilha de "Atração" desce até o pingo de "principal": aí as linhas se afastam.
  const vao = Math.max(LINHA_DO_NOME, ...linhas.slice(1).map((l, i) => distanciaEntre(linhas[i], l, { ...LARGA, tamanho: 100 })))
  for (let tamanho = maior; ; tamanho -= 8) {
    const passo = tamanho * vao, baseDoNome = ultimaBase - (linhas.length - 1) * passo, topoDoNome = baseDoNome - tamanho * 0.73
    const fimDaPrimeira = AREA.esquerda + larguraDe(linhas[0], { ...LARGA, tamanho })
    const lugar = enquadrar(contorno, pose, topoDoNome, fimDaPrimeira, topoDoNome + (linhas.length > 1 ? passo - tamanho * 0.07 : 0))
    if (lugar.largura >= 560 || tamanho < maior * 0.7) return { linhas, tamanho, passo, baseDoNome, topoDoNome, lugar }
  }
}

/** A frase quebra na pausa da leitura, se as duas partes cabem numa letra boa. Senão, em linhas parecidas. */
function linhasDaFrase(frase: string): { texto: string; estilo: Estilo }[] {
  const pausa = frase.search(/[.,] /) + 1, partes = [frase.slice(0, pausa), frase.slice(pausa + 1)]
  const cabe = Math.min(54, ...partes.map((l) => caber(l, LARGURA_UTIL, FRASE))), naPausa = pausa > 0 && cabe >= 46
  const estilo: Estilo = { ...FRASE, tamanho: naPausa ? cabe : 54 }
  return (naPausa ? partes : quebrar(frase, LARGURA_UTIL, estilo)).map((texto) => ({ texto, estilo }))
}

/** De uma a três linhas. Mais uma linha só vale se a letra crescer bastante, e preposição não fica sozinha. */
function nomeEmLinhas(nome: string): { linhas: string[]; tamanho: number } {
  const palavras = nome.split(' '), n = palavras.length
  const juntar = (de: number, ate: number) => palavras.slice(de, ate).join(' ')
  const quebras = [[juntar(0, n)]]
  for (let i = 1; i < n; i++) {
    quebras.push([juntar(0, i), juntar(i, n)])
    for (let j = i + 1; j < n; j++) quebras.push([juntar(0, i), juntar(i, j), juntar(j, n)])
  }
  const opcoes = quebras.map((linhas) => {
    const cabe = Math.min(...linhas.map((l) => caber(l, LARGURA_UTIL, LARGA)))
    const tamanho = Math.floor(Math.min(300, 560 / (linhas.length * LINHA_DO_NOME), cabe))
    const sozinha = linhas.some((l, i) => i > 0 && l.length < 4)
    return { linhas, tamanho, nota: tamanho * 0.8 ** linhas.length * (sozinha ? 0.6 : 1) }
  })
  return opcoes.reduce((a, b) => (b.nota > a.nota ? b : a))
}

/**
 * O maior tamanho em que o emblema, já girado, cabe acima do nome. Quando a primeira linha é curta, ele pode ir para a
 * direita e descer ao lado dela, até perto da segunda.
 */
function enquadrar(contorno: number[][], g: number[], topoDoNome: number, fimDaPrimeira: number, topoDaSegunda: number) {
  const pontos = contorno.flatMap(([x, y]) => [-MEIA, MEIA].map((z) => [g[0] * x + g[3] * y + g[6] * z, -(g[1] * x + g[4] * y + g[7] * z)]))
  const [xs, ys] = [0, 1].map((i) => pontos.map((p) => p[i]))
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const FOLGA = 60, topo = AREA.topo + 14, teto = 940 / Math.max(x1 - x0, y1 - y0)
  let melhor = { metade: 0, x: 540, y: 0, largura: 0, nota: -1 }
  for (let metade = teto; metade > teto * 0.5; metade -= 8) for (let meio = 540; meio <= 720; meio += 30) {
    const x = meio - ((x0 + x1) / 2) * metade
    // Sair do meio custa um pouco: só vale se o emblema crescer.
    const nota = metade - (meio - 540) * 0.15
    if (nota <= melhor.nota || x + x1 * metade > AREA.direita - 10) continue
    // Até onde dá para descer sem encostar nas letras.
    const chao = (px: number) => (x + px * metade > fimDaPrimeira + FOLGA ? topoDaSegunda : topoDoNome) - FOLGA
    const y = pontos.reduce((menor, [px, py]) => Math.min(menor, chao(px) - py * metade), Infinity)
    if (y + y0 * metade >= topo) {
      melhor = { metade, x, y: Math.min((topo - y0 * metade + y) / 2, topo + 460 - ((y0 + y1) / 2) * metade), largura: (x1 - x0) * metade, nota }
    }
  }
  return melhor
}

/** Desenha o emblema uma vez e mede, em cada ponto, a distância até o contorno e para que lado ele fica. */
function medirEmblema(id: IdDeArtista) {
  const { lado, alcance } = MOLDE, total = lado * lado
  const tela = document.createElement('canvas')
  tela.width = tela.height = lado
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  const pintar = (escala: number, cx: number, cy: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, lado, lado)
    ctx.setTransform(escala, 0, 0, escala, lado / 2 - cx * escala, lado / 2 - cy * escala)
    ctx.fillStyle = ctx.strokeStyle = '#fff'
    ctx.save()
    EMBLEMAS[id](ctx)
    ctx.restore()
    const { data } = ctx.getImageData(0, 0, lado, lado), tinta = new Float32Array(total)
    for (let i = 0; i < total; i++) tinta[i] = data[i * 4 + 3] / 255
    return tinta
  }

  // Primeiro acha a caixa do desenho, depois redesenha centrado e do maior tamanho possível.
  const antes = 3, rascunho = pintar(antes, 50, 50)
  let x0 = lado, y0 = lado, x1 = 0, y1 = 0
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) if (rascunho[y * lado + x] > 0.5) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x + 1)
    y0 = Math.min(y0, y)
    y1 = y + 1
  }
  const [w, h] = [(x1 - x0) / antes, (y1 - y0) / antes], maior = Math.max(w, h), unidade = lado / (2 * alcance)
  const tinta = pintar((2 * unidade) / maior, ((x0 + x1 - lado) / 2) / antes + 50, ((y0 + y1 - lado) / 2) / antes + 50)

  // A cobertura de cada pixel da borda conta por onde, dentro dele, o contorno passa.
  const bordas: number[] = [], [bx, by, nx, ny] = [0, 1, 2, 3].map(() => new Float32Array(total))
  for (let y = 1; y < lado - 1; y++) for (let x = 1; x < lado - 1; x++) {
    const i = y * lado + x, a = tinta[i]
    if (a === 0 || (a === 1 && tinta[i - 1] * tinta[i + 1] * tinta[i - lado] * tinta[i + lado] > 0)) continue
    const diagonal = tinta[i + lado + 1] - tinta[i - lado - 1], outra = tinta[i - lado + 1] - tinta[i + lado - 1]
    const gx = diagonal + outra + 1.414 * (tinta[i + 1] - tinta[i - 1]), gy = diagonal - outra + 1.414 * (tinta[i + lado] - tinta[i - lado])
    const n = Math.hypot(gx, gy) || 1, d = foraDoPixel(Math.abs(gx) / n, Math.abs(gy) / n, a)
    nx[i] = gx / n
    ny[i] = gy / n
    bx[i] = x + nx[i] * d
    by[i] = y + ny[i] * d
    bordas.push(i)
  }
  const quem = maisProximos(bordas, lado), distancia = new Float32Array(total)
  for (let i = 0; i < total; i++) {
    const q = quem[i], x = i % lado, dx = bx[q] - x, dy = by[q] - (i - x) / lado, avanco = dx * nx[q] + dy * ny[q]
    // Numa borda reta vale a distância até a reta, senão cada pixel da borda vira um dentinho no vidro.
    const longe = Math.sqrt(dx * dx + dy * dy), reta = Math.abs(avanco), fora = q === i ? avanco > 0 : tinta[i] < 0.5
    distancia[i] = ((longe - reta < 0.4 ? reta : longe) * (fora ? 1 : -1)) / unidade
  }
  // As quinas de vidro polido são um pouco redondas. No dorso, onde os dois lados se encontram, mais ainda: ali os
  // pontos da grade viravam dentinhos.
  const quina = suavizar(distancia, lado, 2), dorso = suavizar(distancia, lado, 4)
  const d = quina.map((v, i) => v + (dorso[i] - v) * trecho(-v, 0.03, 0.08))

  // Para a luz o vidro é mais redondo, e metade dos pontos basta.
  const metade = lado / 2, redondo = suavizar(Float32Array.from({ length: total / 4 }, (_, i) => {
    const j = Math.floor(i / metade) * 2 * lado + (i % metade) * 2
    return (quina[j] + quina[j + 1] + quina[j + lado] + quina[j + lado + 1]) / 4
  }), metade, 3.2)
  return {
    molde: comInclinacao(d, lado),
    moldeRedondo: comInclinacao(redondo, metade),
    contorno: bordas.filter((_, i) => i % 16 === 0).map((i) => [(bx[i] + 0.5 - lado / 2) / unidade, (lado / 2 - by[i] - 0.5) / unidade]),
    caixa: [w / maior + 0.03, h / maior + 0.03],
  }
}

/** Cada ponto da textura leva a distância e para que lado ela cresce. A textura é de cabeça para baixo. */
function comInclinacao(d: Float32Array, lado: number): Float32Array {
  const dados = new Float32Array(lado * lado * 4), unidade = lado / (2 * MOLDE.alcance)
  for (let y = 2; y < lado - 2; y++) for (let x = 2; x < lado - 2; x++) {
    const i = y * lado + x, j = ((lado - 1 - y) * lado + x) * 4
    dados[j] = d[i]
    dados[j + 1] = ((d[i + 2] - d[i - 2]) * unidade) / 4
    dados[j + 2] = ((d[i - lado * 2] - d[i + lado * 2]) * unidade) / 4
  }
  return dados
}

/** Desfoque suave, um eixo de cada vez. A beirada da grade, sempre vazia, fica como está. */
function suavizar(fonte: Float32Array, lado: number, sigma: number): Float32Array {
  const raio = Math.ceil(sigma * 2.5)
  const pesos = Array.from({ length: raio + 1 }, (_, k) => Math.exp((-k * k) / (2 * sigma * sigma)))
  const soma = pesos.reduce((a, b) => a + b * 2, -1)
  return [1, lado].reduce((antes, passo) => {
    const depois = antes.slice()
    for (let y = raio; y < lado - raio; y++) for (let x = raio; x < lado - raio; x++) {
      const i = y * lado + x
      let v = antes[i]
      for (let k = 1; k <= raio; k++) v += (antes[i - k * passo] + antes[i + k * passo]) * pesos[k]
      depois[i] = v / soma
    }
    return depois
  }, fonte)
}

/** A que distância do centro do pixel passa uma borda reta que cobre a parte `a` dele (Gustavson e Strand, MIT, ver public/licencas). */
function foraDoPixel(nx: number, ny: number, a: number): number {
  const [maior, menor] = nx > ny ? [nx, ny] : [ny, nx], canto = menor / maior / 2
  if (a < canto) return (maior + menor) / 2 - Math.sqrt(2 * maior * menor * a)
  if (a < 1 - canto) return (0.5 - a) * maior
  return -(maior + menor) / 2 + Math.sqrt(2 * maior * menor * (1 - a))
}

/**
 * Para cada ponto da grade, qual da lista está mais perto: uma linha e depois uma coluna de cada vez (Felzenszwalb e
 * Huttenlocher). Adaptada do tiny-sdf (Mapbox, BSD, ver public/licencas).
 */
function maisProximos(pontos: number[], lado: number): Int32Array {
  const longe = new Float64Array(lado * lado).fill(1e12), quem = new Int32Array(lado * lado)
  for (const i of pontos) {
    longe[i] = 0
    quem[i] = i
  }
  const f = new Float64Array(lado), dono = new Int32Array(lado), v = new Uint16Array(lado), z = new Float64Array(lado + 1)
  for (const [entre, passo] of [[lado, 1], [1, lado]]) {
    for (let linha = 0; linha < lado; linha++) {
      const inicio = linha * entre
      v[0] = 0
      z[0] = -Infinity
      z[1] = Infinity
      f[0] = longe[inicio]
      dono[0] = quem[inicio]
      for (let q = 1, k = 0, s = 0; q < lado; q++) {
        f[q] = longe[inicio + q * passo]
        dono[q] = quem[inicio + q * passo]
        do {
          const r = v[k]
          s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
        } while (s <= z[k] && --k > -1)
        k++
        v[k] = q
        z[k] = s
        z[k + 1] = Infinity
      }
      for (let q = 0, k = 0; q < lado; q++) {
        while (z[k + 1] < q) k++
        longe[inicio + q * passo] = f[v[k]] + (q - v[k]) ** 2
        quem[inicio + q * passo] = dono[v[k]]
      }
    }
  }
  return quem
}
