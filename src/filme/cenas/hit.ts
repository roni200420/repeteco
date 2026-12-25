import { indiceDaData, porExtenso, semanaDoIndice } from '@/dominio/calendario'
import { formatarNumero } from '@/dominio/texto'
import { criarCamera, entre, type Camera, type Vetor } from '../motor/camera'
import type { Gpu } from '../motor/gpu'
import { LARGA, caber, escrever, larguraDe } from '../motor/letras'
import { LAMPADAS } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { lerPartitura } from '../motor/partitura'
import { BATIDA, degrau, limitar, misturar, pancada, saidaExpressa, trecho } from '../tempo'
import type { CriarCena } from './cena'

/** Na quarta batida o ano se apaga, menos o dia recorde. Na cabeça do segundo compasso a câmera entra nele. */
const APAGAO = BATIDA * 3, MERGULHO = BATIDA * 4
/** Um quadro cai em cima da batida, e a conta de t pode dar um fio antes dela. */
const FIO = 1e-4
/** Metade do vão de uma janela, em proporção à distância entre duas, como no calendário do GitHub. */
const VAO = 0.39
const ESTREITA = { familia: 'estreita', espaco: 0.02, quadradinhos: true } as const
/** Altura dos algarismos, em proporção ao tamanho da letra. */
const ALTURA = 0.715
/** Linhas de base. A palavra fica embaixo do número, onde quer que ele pise. */
const LINHAS = { titulo: 350, data: 456, daBaseAPalavra: 250 }

/**
 * O calendário de contribuições é a fachada de um prédio à noite: um andar por semana, uma janela por dia, cada uma
 * acesa como o dia foi. Cada bumbo joga a câmera pela fachada, até ela parar de frente para o calendário. Aí o ano se
 * apaga, sobra a janela mais forte, e a câmera entra nela: a luz de um dia só toma a tela, e o número desse dia está
 * em pé entre nós e a lâmpada.
 */
export const hit: CriarCena = (palco) => {
  const { gpu, letras, pessoa, resumo, fogo, lampadas } = palco
  const dia = resumo.melhorDia!
  const { niveis, semanas } = lerPartitura(palco.ano)
  const semana = semanaDoIndice(palco.ano.ano, indiceDaData(palco.ano.ano, dia.data)), recorde = semana * 7 + dia.diaDaSemana
  const janela: Ponto = [dia.diaDaSemana + 0.5, semana + 0.5]
  const luzes = new Float32Array(niveis.length * 4)
  const calendario = gpu.textura({ largura: 7, altura: semanas, dados: luzes }, { formato: 'rgba16f' })
  const voar = ensaiarVoo(janela, niveis, semanas)
  const fachada = gpu.programa('hit-fachada', FACHADA)

  const texto = formatarNumero(dia.total)
  const { tamanho, grossura, centro, base, lampadaEm, cameraEm } = compor(texto)
  const corpo = esculpir(gpu, texto, tamanho)
  const sala = gpu.programa('hit-sala', SALA)

  const linha = (frase: string, maximo: number) => {
    const doTexto = caber(frase, LARGURA_UTIL, LARGA, maximo)
    return { rotulo: letras.texto(frase, { ...LARGA, tamanho: doTexto }), tamanho: doTexto, x: AREA.esquerda - doTexto * 0.035 }
  }
  const titulo = linha('Seu maior hit', 128)
  // O espaço da fonte larga é estreito demais perto do 1 e do j.
  const data = linha(porExtenso(dia.data).replaceAll(' ', '\u200a '), 84)
  const palavra = linha(dia.total === 1 ? 'contribuição' : 'contribuições', 118)
  const branco = { cor: pessoa.branco, corDoQuadradinho: fogo, corDaSombra: pessoa.fundo }
  const tinta = { cor: pessoa.fundo, corDoQuadradinho: pessoa.lampadas[pessoa.escura].cor }

  // Cada linha sobe de dentro dela mesma.
  const subir = (l: ReturnType<typeof linha>, y: number, desde: number, cores: typeof branco | typeof tinta, sombra = 0) => {
    const k = saidaExpressa(trecho(desde, 0, 0.7))
    if (k <= 0) return
    letras.pintar(l.rotulo, palco.quadro, l.x, y + (1 - k) * l.tamanho * 1.04, {
      ...cores, sombra: sombra * k, janela: [0, y - l.tamanho * 0.9, 1080, y + l.tamanho * 0.3],
    })
  }

  const acender = (t: number, batida: number) => {
    niveis.forEach((nivel, i) => {
      // O escuro se fecha em volta da janela que importa.
      const longe = Math.hypot((i % 7) + 0.5 - janela[0], Math.floor(i / 7) + 0.5 - janela[1])
      const apaga = APAGAO + 0.03 * Math.max(0, 4 - longe)
      const acesa = nivel > 0 ? (0.3 + 1.25 * nivel) * (1 + 0.45 * batida) * (1 - degrau(apaga, apaga + 0.07, t)) : 0
      luzes[i * 4] = i === recorde ? 2.2 + 3 * degrau(APAGAO, MERGULHO, t) + 0.8 * batida : acesa
      // O muro em volta não estoura com o recorde: o clarão dele é calculado à parte.
      luzes[i * 4 + 1] = acesa
    })
    calendario.enviar(luzes)
  }

  const pintarFachada = (t: number) => {
    const batida = bumbo(t, 7), chegando = degrau(MERGULHO - 0.2, MERGULHO, t)
    // A câmera de 1/60 de segundo depois diz quanto cada ponto da fachada borra.
    const camera = voar(t), depois = voar(Math.min(t + 1 / 60, MERGULHO - FIO))
    acender(t, batida)
    gpu.pintar(fachada, palco.quadro, {
      ...lampadas, calendario, janela, semanas,
      olho: camera.posicao, eixoX: camera.direita, eixoY: camera.cima, eixoZ: camera.frente, foco: camera.foco,
      olhoB: depois.posicao, eixoXB: depois.direita, eixoYB: depois.cima, eixoZB: depois.frente, focoB: depois.foco,
      aceso: (1 + 0.45 * batida) * (1 - degrau(APAGAO, APAGAO + 0.1, t)),
      halo: misturar(0.6, 1, degrau(BATIDA * 2.4, APAGAO, t)) * (1 + 0.4 * batida),
      facho: 0.8 * (1 + 0.5 * batida) * (1 - degrau(BATIDA * 2.1, BATIDA * 2.7, t)),
      // A noite pesa em cima, onde mora o título, até a luz chegar.
      noite: 0.85 * (1 - chegando),
    })
    palco.medirBrilho(0.7)
    subir(titulo, LINHAS.titulo, t - BATIDA * 0.25, branco, 0.7 * (1 - chegando))
    if (t > APAGAO) {
      // Onde a janela já passou por trás do título, ele vira tinta.
      const [esquerda, topo] = naTela(camera, [janela[0] - VAO, janela[1] + VAO, 0])
      const [direita, fim] = naTela(camera, [janela[0] + VAO, janela[1] - VAO, 0])
      letras.pintar(titulo.rotulo, palco.quadro, titulo.x, LINHAS.titulo, { ...tinta, janela: [esquerda, topo, direita, fim] })
    }
    palco.revelar(t, 0.3 * (1 - chegando))
  }

  const pintarSala = (t: number) => {
    const d = Math.max(0, t - MERGULHO), pulso = bumbo(t, 5), camera = cameraEm(d, pulso)
    gpu.pintar(sala, palco.quadro, {
      ...lampadas, corpo: corpo.textura, molde: [...centro, corpo.largura, corpo.altura], grossura,
      olho: camera.posicao, eixoX: camera.direita, eixoY: camera.cima, eixoZ: camera.frente, foco: camera.foco,
      lampada: lampadaEm(d), forca: 1 + 0.2 * pulso, veu: 6 * pancada(d, 22), semente: Math.floor(t * 24) % 64,
    })
    letras.pintar(titulo.rotulo, palco.quadro, titulo.x, LINHAS.titulo, tinta)
    subir(palavra, base + LINHAS.daBaseAPalavra, d - BATIDA / 2, tinta)
    subir(data, LINHAS.data, d - BATIDA, tinta)
    // O halo do palco cairia em cima das letras e lavaria a tinta: aqui a luz já transborda no próprio desenho.
    palco.revelar(t, 0)
  }

  return { desenhar: (t) => (t < MERGULHO - FIO ? pintarFachada(t) : pintarSala(t)) }
}

type Ponto = [number, number]

/** O último bumbo ouvido, ainda caindo. */
const bumbo = (t: number, queda: number) => pancada((t + FIO) % BATIDA, queda)

const CAMERA = `
uniform vec3 olho, eixoX, eixoY, eixoZ;
uniform float foco;
vec3 direcao(vec3 x, vec3 y, vec3 z, float f, vec2 px) { return normalize(z * f + x * (px.x - 540.) + y * (960. - px.y)); }`

/** Uma unidade é a distância entre duas janelas: x é o dia da semana, y é a semana, e o muro está em z = 0. */
const FACHADA = `${LAMPADAS}${CAMERA}
uniform sampler2D calendario;
uniform vec3 olhoB, eixoXB, eixoYB, eixoZB;
uniform vec2 janela;
uniform float focoB, semanas, aceso, halo, facho, noite;
out vec4 saida;
const float VAO = ${VAO}, MURO = .06, VIDRO = .16;
vec2 noMuro(vec3 ro, vec3 rd) { return ro.xy - rd.xy * ro.z / max(rd.z, 1e-3); }
float bordaDoVao(vec2 c) {
  vec2 q = abs(c) - VAO + .10;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .10;
}
// Quanto de vão existe de zero até x: a diferença entre dois pontos é a média exata no trecho.
float vaosAte(float x) { return floor(x) * 2. * VAO + clamp(fract(x) - .5 + VAO, 0., 2. * VAO); }
float ceu(vec3 rd) { return .03 + .07 * exp(-3. * max(rd.y + .15, 0.)); }

// De longe, ou correndo: as janelas viram a média do trecho que passa pelo ponto.
vec4 correndo(vec2 P, vec2 b, vec4 muro) {
  float alto = min(b.y, 5.), y0 = P.y - alto * .5, y1 = y0 + alto, meia = clamp(b.x * .5, .01, .5), soma = 0.;
  float coluna = floor(P.x - .5) + smoothstep(.5 - meia, .5 + meia, fract(P.x - .5)) + .5;
  for (int i = 0; i < 6; i++) {
    float andar = floor(y0) + float(i);
    if (andar >= y1) break;
    if (andar < 0. || andar >= semanas) continue;
    float parte = max(min(y1, andar + .5 + VAO) - max(y0, andar + .5 - VAO), 0.);
    soma += parte * textureLod(calendario, vec2(coluna / 7., (andar + .5) / semanas), 0.).r;
  }
  float vao = (vaosAte(P.x + b.x * .5) - vaosAte(P.x - b.x * .5)) / b.x * step(0., P.x) * step(P.x, 7.);
  return muro + (luz(pFogo, soma) + luz(pRepouso, VIDRO * (vaosAte(y1) - vaosAte(y0)))) * vao / alto;
}

// De perto: o vão no muro, o vidro no fundo dele e um quarto atrás, com a lâmpada em algum lugar do teto.
vec4 parada(vec2 P, vec3 rd, float borrao, vec4 muro, float reflexo) {
  ivec2 id = ivec2(floor(P));
  if (id.x < 0 || id.x > 6 || id.y < 0 || float(id.y) >= semanas) return muro;
  const float FUNDURA = .15, QUARTO = .8;
  float acesa = texelFetch(calendario, id, 0).r, acaso = fract(sin(float(id.y * 7 + id.x) * 12.9898) * 43758.5453);
  vec2 c = fract(P) - .5, v = rd.xy / rd.z, c1 = c + v * FUNDURA, k = abs((sign(v) * .5 - c1) / (v + 1e-5));
  float s0 = bordaDoVao(c), s1 = bordaDoVao(c1), vao = smoothstep(borrao, -borrao, s0), vidro = smoothstep(borrao, -borrao, s1);
  float ate = min(min(k.x, k.y), QUARTO), deitada = smoothstep(-.02, .02, k.x - k.y) * smoothstep(QUARTO, QUARTO - .02, ate);
  vec3 h = vec3(c1 + v * ate, ate) - vec3((acaso - .5) * .5, .34, .30);
  float quarto = mix(1., v.y > 0. ? 1.30 : .80, deitada) * 1.45 / (.80 + 2.1 * dot(h, h));
  vec4 atras = luz(pFogo, acesa * quarto) + luz(pRepouso, VIDRO + reflexo);
  // O batente é mais claro perto do vidro e no peitoril. Nas janelas vizinhas ele pega a luz da mais forte.
  float fundo = clamp(-s0 / max(s1 - s0, 1e-4), 0., 1.);
  vec2 lado = max(abs(c) - VAO + .10, 0.) * sign(c), daForte = vec2(id) + .5 - janela;
  lado /= max(length(lado), 1e-4);
  float pega = max(dot(lado, daForte), 0.) / (.5 + dot(daForte, daForte) * length(daForte));
  vec4 batente = luz(pFogo, acesa * mix(.25, 1., fundo) * mix(.6, 1.1, .5 - .5 * lado.y) + .5 * pega * halo) + luz(pRepouso, .05);
  return mix(muro, mix(batente, atras, vidro), vao);
}

// A luz que transborda da janela mais forte: de perto tem a forma dela, de longe é uma bola.
float transborda(vec2 c) {
  vec2 a = tanh((c + VAO) / .16) - tanh((c - VAO) / .16), b = tanh((c + VAO) / .5) - tanh((c - VAO) / .5);
  return .225 * a.x * a.y + .125 * b.x * b.y + .22 / (1. + .7 * dot(c, c));
}

// O facho que sai dela para a noite. De frente ele não se separa do halo.
float fachoNaNoite(vec3 ro, vec3 rd) {
  vec3 ate = vec3(janela, 0.) - ro, eixo = normalize(vec3(0., -.10, -1.)), cruz = cross(rd, eixo);
  float seno = max(length(cruz), 1e-3), ao = dot(cross(ate, rd), cruz) / (seno * seno);
  float passa = abs(dot(ate, cruz)) / seno / (VAO + .07 * max(ao, 0.));
  float forma = sqrt(max(1. - passa * passa, 0.)) * exp(-max(ao, 0.) / 7.) * smoothstep(-.2, .5, ao);
  return forma * smoothstep(.22, .75, seno) * step(0., dot(cross(ate, eixo), cruz));
}

void main() {
  vec2 px = noPalco();
  vec3 rd = direcao(eixoX, eixoY, eixoZ, foco, px);
  vec2 P = noMuro(olho, rd), Q = noMuro(olhoB, direcao(eixoXB, eixoYB, eixoZB, focoB, px)), ponto = fwidth(P), b = abs(Q - P) + ponto;
  P = (P + Q) * .5;
  vec2 fora = max(vec2(-.46, -.6) - P, P - vec2(7.46, semanas + .6));
  // Perto do horizonte do muro um pixel cobre centenas de andares, e a média acenderia uma linha no céu.
  float predio = smoothstep(b.x, -b.x, fora.x) * smoothstep(b.y, -b.y, fora.y) * smoothstep(.005, .03, rd.z);
  vec4 A = luz(pRepouso, ceu(rd)) + luz(pFogo, .20 * aceso * exp(-length(max(fora, 0.)) / 1.5) * step(0., rd.z));
  if (predio > 0.) {
    float reflexo = ceu(rd) * (.04 + .96 * pow(max(1. - rd.z, 0.), 5.));
    vec4 muro = luz(pRepouso, MURO + reflexo) + luz(pFogo, .13 * textureLod(calendario, P / vec2(7., semanas), 0.).g);
    vec4 janelas = parada(P, rd, max(ponto.x, ponto.y) * .75, muro, reflexo);
    float corre = smoothstep(.10, .40, max(b.x, b.y));
    if (corre > 0.) janelas = mix(janelas, correndo(P, b, muro), corre);
    A = mix(A, janelas, predio);
  }
  A += luz(pFogo, transborda(P - janela) * halo * smoothstep(.005, .1, rd.z));
  A *= 1. - noite * smoothstep(720., 340., px.y);
  saida = vec4(revelar(A + luz(pFogo, fachoNaNoite(olho, rd) * facho)), 1.);
}`

/** O caminho da câmera pela fachada: três saltos, a parada de frente para o calendário e o mergulho. */
function ensaiarVoo([coluna, andar]: Ponto, niveis: Float32Array, semanas: number) {
  // Sobe a partir do primeiro andar aceso. Se o recorde mora embaixo, o caminho é ao contrário, do topo para baixo.
  const s = andar >= 20 ? 1 : -1
  const primeiro = Math.floor(niveis.findIndex((n) => n > 0) / 7), ultimo = Math.floor(niveis.findLastIndex((n) => n > 0) / 7) + 1
  const partida = s > 0 ? Math.max(0, Math.min(primeiro, andar - 18)) : Math.min(semanas, Math.max(ultimo, andar + 18))
  const no = (caminho: number, mais: number) => misturar(partida, andar, caminho) + mais * s
  // De frente, as sete colunas vão de uma margem à outra, como o título.
  const FOCO = 1150, longe = (FOCO * (6 + 2 * VAO)) / LARGURA_UTIL, meio = limitar(andar, 3.5, semanas - 3.2)
  const pousos: { olho: Vetor, alvo: Vetor, foco: number, rolar: number }[] = [
    { olho: [0.9, no(0, -1), -8], alvo: [4.1, no(0, 15.5), 0], foco: 980, rolar: -0.2 * s },
    { olho: [6.3, no(0.36, -2.4), -2.6], alvo: [2.6, no(0.36, 5), 0], foco: 900, rolar: 0.34 * s },
    { olho: [0.6, no(0.7, -2.6), -3], alvo: [4.4, no(0.7, 4.6), 0], foco: 900, rolar: -0.3 * s },
    { olho: [3.5, meio, -longe], alvo: [3.5, meio, 0], foco: FOCO, rolar: 0 },
  ]

  return (t: number): Camera => {
    if (t < APAGAO) {
      // O bumbo joga a câmera, e ela perde velocidade até a batida seguinte.
      const i = limitar(Math.floor((t + FIO) / BATIDA), 0, 2), a = pousos[i], b = pousos[i + 1]
      const k = 1 - (1 - limitar(t / BATIDA - i)) ** 2.5
      return criarCamera(entre(a.olho, b.olho, k), entre(a.alvo, b.alvo, k), misturar(a.foco, b.foco, k), misturar(a.rolar, b.rolar, k))
    }
    // Prende a respiração e mergulha: a distância encolhe em proporção, como num zoom, e a janela vem para o centro.
    const u = trecho(t, MERGULHO - 0.28, MERGULHO)
    const z = longe * misturar(1, 0.94, trecho(t, APAGAO, MERGULHO)) * (0.3 / longe) ** (u ** 2.2)
    const desvio = (1 - degrau(0, 0.8, u)) * (z / longe), x = misturar(coluna, 3.5, desvio), y = misturar(andar, meio, desvio)
    return criarCamera([x, y, -z], [x, y, 0], FOCO)
  }
}

/** Uma unidade é um pixel do palco na distância do número: ele pisa em y = 0, com a frente em z = 0 e a lâmpada atrás. */
const SALA = `${LAMPADAS}${CAMERA}
uniform sampler2D corpo;
uniform vec3 lampada;
uniform vec4 molde;
uniform float grossura, forca, veu, semente;
out vec4 saida;
float sorteio(vec2 p) { return fract(52.9829189 * fract(dot(p + semente * 5.588238, vec2(.06711056, .00583715)))); }

// x é a distância até a borda do número, negativa dentro dele. yzw é o número cada vez mais desfocado.
vec4 numero(vec2 p) {
  vec2 uv = (p - molde.xy) / molde.zw + .5, c = clamp(uv, .004, .996);
  vec4 m = textureLod(corpo, vec2(c.x, 1. - c.y), 0.);
  float fora = length((uv - c) * molde.zw);
  return vec4(m.x + fora, m.yzw * exp(-fora * .02));
}
float tapado(vec2 p, float desfoque) {
  vec4 m = numero(p);
  if (desfoque < 16.) return mix(smoothstep(desfoque + 1., -desfoque - 1., m.x), m.y, smoothstep(5., 16., desfoque));
  if (desfoque < 44.) return mix(m.y, m.z, (desfoque - 16.) / 28.);
  return mix(m.z, m.w, min((desfoque - 44.) / 76., 1.));
}
// Quanto do número fica entre um ponto e a lâmpada. Quanto mais longe dele, mais macia é a sombra.
float sombra(vec3 P, float desfoque, float abertura) {
  vec3 L = lampada - P;
  float k = (grossura * .5 - P.z) / L.z;
  return k < 0. ? 0. : tapado(P.xy + L.xy * k, desfoque + abertura * k);
}
float perto(vec3 P) { vec3 L = lampada - P; return lampada.z * lampada.z / dot(L, L); }
// A lâmpada e o ar aceso em volta dela, para quem olha numa direção.
float clareza(vec3 ro, vec3 rd) {
  float r = max(length(ro + rd * max((lampada.z - ro.z) / max(rd.z, 1e-3), 0.) - lampada) - 80., 0.);
  return .45 + forca * (16. * exp(-r / 240.) + 1.2 * exp(-r / 420.));
}
// Na sombra o chão fica na cor cheia da lâmpada, e fora dela estoura para o branco. Longe do número a sombra clareia,
// tanto mais quanto mais escura for a cor dela: a palavra sumiria em cima de um azul ou de um violeta cheio.
float chao(vec3 P, vec3 rd) {
  vec3 r = vec3(rd.x, -rd.y, rd.z);
  float escura = smoothstep(.30, .10, dot(acesa(pFogo, .95), vec3(.2126, .7152, .0722)));
  float cheia = .74 + .8 * escura * smoothstep(60., 460., -P.z);
  float k = max(-P.z / r.z, 0.), espelho = P.z > grossura ? 1. : 1. - tapado(vec2(P.x + r.x * k, max(r.y * k, 8.)), 3. + k * .07);
  return mix(cheia + (1. - sombra(P, 2., 20.)) * forca * (2.2 + 5. * perto(P)), clareza(P, r) * espelho, .04 + .66 * pow(max(1. + rd.y, 0.), 5.));
}

void main() {
  vec2 px = noPalco();
  vec3 ro = olho, rd = direcao(eixoX, eixoY, eixoZ, foco, px);
  float ate = -ro.z / rd.z, aoChao = rd.y < -1e-4 ? -ro.y / rd.y : 1e6, ceu = clareza(ro, rd), d = ceu;
  if (aoChao < 1e5) {
    vec3 P = ro + rd * aoChao;
    d = mix(chao(P, rd), ceu, 1. - exp(-max(P.z - grossura, 0.) / 900.));
  }
  vec4 A = luz(pFogo, d);

  // Primeiro a frente do número, que é plana. Quem passa por ela procura as paredes no caminho até o fundo.
  vec2 v = rd.xy / rd.z, q = ro.xy - v * ro.z;
  vec4 m = numero(q);
  float borrao = ate * 1080. / uAlvo.x / foco, corre = max(length(v), .01), menor = m.x, fundo = 0.;
  float frente = smoothstep(.7, -.7, m.x / borrao) * smoothstep(-borrao, borrao, q.y);
  if (m.x > -borrao && m.x < grossura * corre + borrao) {
    float z = 0., s = m.x;
    for (int i = 0; i < 24; i++) {
      float z1 = min(z + max(abs(s) / corre, grossura * .04), grossura), s1 = numero(q + v * z1).x;
      if (menor > 0. && s1 < menor) fundo = s1 > 0. ? z1 : mix(z, z1, s / (s - s1));
      menor = min(menor, s1);
      if (menor < -borrao || z1 >= grossura) break;
      z = z1;
      s = s1;
    }
  }
  vec3 p = vec3(q + v * fundo, fundo);
  float inteiro = smoothstep(.7, -.7, menor / borrao) * smoothstep(-borrao, borrao, p.y);
  if (inteiro > 0.) {
    vec2 e = vec2(6., 0.), g = frente > .5 ? q : p.xy;
    vec2 n = normalize(vec2(numero(g + e.xy).x - numero(g - e.xy).x, numero(g + e.yx).x - numero(g - e.yx).x) + 1e-4);
    // Nas paredes a lâmpada chega de raspão, mais no fundo do que na frente, e elas ficam na cor cheia.
    vec3 L = lampada - p;
    float raspa = max(dot(n, L.xy) / length(L) + .1, 0.) * perto(p), k = fundo / grossura;
    float parede = min(mix(.34, .82, k) + .45 * min(raspa, 1.) * mix(.4, 1., k), 1.08);
    A = mix(A, luz(mix(pRepouso, pFogo, smoothstep(.1, .45, parede)), parede), max(inteiro - frente, 0.) / max(1. - frente, 1e-3));
    // A frente está na sombra. Nela só chegam o rebate do chão, a luz que dobra a quina e a que transborda por cima da borda.
    vec2 praLuz = lampada.xy - q;
    float porte = grossura / 150., lado = smoothstep(-.6, .9, dot(n, praLuz) / length(vec3(praLuz, 140.)));
    float quina = exp(m.x / (7. * porte)) * (.3 + .7 * lado) * (.35 + .65 * exp(-length(praLuz) / 520.));
    float volta = min(ceu, 8.) * porte * porte * (.22 * (1. - m.y) * (1. - m.y) + .12 * (1. - m.z) + .04 * (1. - m.w));
    float rosto = .05 + .10 * exp(-q.y / 170.) + .7 * quina + volta;
    A = mix(A, luz(mix(pRepouso, pFogo, smoothstep(.12, .7, rosto)), rosto), frente);
  }
  ate = mix(min(ate, aoChao), ate + fundo / rd.z, inteiro);

  // A poeira no ar: a sombra do número vem por ela até quem olha. Cada passo lê o número desfocado na medida do que ele
  // pula, senão os fachos rasantes viram granulado.
  const int PASSOS = 16;
  float soma = 0., comeco = max(ate * .12, ate - 1400.), passo = (ate - comeco) / float(PASSOS), acaso = sorteio(gl_FragCoord.xy);
  for (int i = 0; i < PASSOS; i++) {
    vec3 P = ro + rd * (comeco + (float(i) + acaso) * passo), L = lampada - P;
    float pula = .25 * passo * length(rd.xy - L.xy * rd.z / L.z);
    soma += (1. - sombra(P, 3. + pula, 5. - pula)) * perto(P);
  }
  soma *= passo / 1000. * mix(1., .12, inteiro) * mix(1., .08, frente);
  saida = vec4(revelar(A + luz(pFogo, 4.8 * soma * forca + veu)), 1.);
}`

/** O número do maior tamanho que a página aceita, a lâmpada atrás dele e a câmera, baixa, de onde ele parece um prédio. */
function compor(texto: string) {
  const RAIO = 1000, OLHOS = 150, LARGURA = 930, ALTO = 750, CHAO = 1285, LONGE = 1100
  // Quanto mais algarismos, mais de frente: na perspectiva forte os últimos ficariam pequenos demais.
  const algarismos = texto.replace(/\D/g, '').length, virada = [0.3, 0.3, 0.24, 0.19][Math.min(algarismos, 4) - 1]
  const proporcao = larguraDe(texto, { ...ESTREITA, tamanho: 1000 }) / 1000
  let tamanho = 1000, grossura = 150, x = 0, mira = 0, base = CHAO
  const ver = (giro: number, raio: number, foco: number) =>
    criarCamera([-Math.sin(giro) * raio, OLHOS, grossura / 2 - Math.cos(giro) * raio], [0, OLHOS + mira, grossura / 2], foco)

  // Mudar o tamanho muda a perspectiva, que muda o tamanho: em poucas voltas os dois se acertam.
  for (let vez = 0; vez < 14; vez++) {
    const camera = ver(virada, RAIO, RAIO)
    const cantos = [-0.5, 0.5].flatMap((lado) => [0, 1].flatMap((alto) => [0, grossura].map((z) =>
      naTela(camera, [x + lado * proporcao * tamanho, alto * tamanho * ALTURA, z]))))
    const xs = cantos.map((c) => c[0]), ys = cantos.map((c) => c[1])
    const esquerda = Math.min(...xs), direita = Math.max(...xs), alto = Math.max(...ys) - Math.min(...ys)
    base = Math.max(...ys)
    x += 540 - (esquerda + direita) / 2
    // Número comprido é mais baixo, e sobe um pouco para não abrir um buraco embaixo da data.
    mira += CHAO - Math.max(0, ALTO - alto) * 0.4 - base
    tamanho *= Math.min(LARGURA / (direita - esquerda), ALTO / alto)
    grossura = tamanho * 0.15
  }

  // A lâmpada espia pelo vão entre a primeira metade dos algarismos e o resto.
  const [antes] = texto.match(new RegExp(`(\\D*\\d){${Math.floor(algarismos / 2)}}`))!
  const vao = x + (algarismos < 2 ? 0 : larguraDe(antes, { ...ESTREITA, tamanho }) - (proporcao * tamanho) / 2)
  const [olhoX, olhoY, olhoZ] = ver(virada, RAIO, RAIO).posicao, ateLa = (LONGE - olhoZ) / (grossura / 2 - olhoZ)
  const lampada: Ponto = [misturar(olhoX, vao, ateLa), misturar(olhoY, tamanho * ALTURA * 0.35, ateLa)]
  return {
    tamanho, grossura, base,
    centro: [x, (tamanho * ALTURA) / 2] as Ponto,
    // Ela anda devagar, e as sombras varrem o chão enquanto o quadro segura.
    lampadaEm: (d: number): Vetor => [lampada[0] + 90 * (d - 1.6), lampada[1], LONGE],
    // A câmera chega embalada do mergulho e dá a volta no número. Cada bumbo empurra a lente.
    cameraEm(d: number, pulso: number) {
      const k = saidaExpressa(trecho(d, 0, 0.8))
      return ver(misturar(-0.15, virada, k) + 0.02 * (d - 1.6), RAIO * misturar(1.5, 1, k), RAIO + 6 * d + 7 * pulso)
    },
  }
}

function naTela({ posicao, direita, cima, frente, foco }: Camera, p: Vetor): Ponto {
  const eixo = (e: Vetor) => (p[0] - posicao[0]) * e[0] + (p[1] - posicao[1]) * e[1] + (p[2] - posicao[2]) * e[2]
  return [540 + (foco * eixo(direita)) / eixo(frente), 960 - (foco * eixo(cima)) / eixo(frente)]
}

/** O número como matéria: para cada ponto do plano, a distância até a borda e três versões desfocadas, para as sombras. */
function esculpir(gpu: Gpu, texto: string, tamanho: number) {
  const ESCALA = 0.5, MARGEM = 170, estilo = { ...ESTREITA, tamanho }
  const l = Math.ceil((larguraDe(texto, estilo) + MARGEM * 2) * ESCALA), a = Math.ceil((tamanho * ALTURA + MARGEM * 2) * ESCALA)
  const tela = document.createElement('canvas')
  tela.width = l
  tela.height = a
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  ctx.fillRect(0, 0, l, a)
  ctx.globalCompositeOperation = 'lighter'
  ctx.scale(ESCALA, ESCALA)
  escrever(ctx, texto, MARGEM, MARGEM + tamanho * ALTURA, estilo)
  const pixels = ctx.getImageData(0, 0, l, a).data
  const cheio = new Float32Array(l * a).map((_, i) => Math.max(pixels[i * 4], pixels[i * 4 + 2]) / 255)
  const camadas = [medirDistancia(cheio, l).map((d) => d / ESCALA), ...[10, 32, 84].map((raio) => borrar(cheio, l, raio * ESCALA))]
  const dados = new Float32Array(l * a * 4).map((_, i) => camadas[i % 4][i >> 2])
  return { textura: gpu.textura({ largura: l, altura: a, dados }, { formato: 'rgba16f' }), largura: l / ESCALA, altura: a / ESCALA }
}

/**
 * Distância até a borda, em pixels: negativa dentro da letra. Junto da borda ela sai do cinza da letra um pouco
 * desfocada, que muda a cada fração de pixel. Dali para longe é só somar os passos de um pixel ao vizinho.
 */
function medirDistancia(cheio: Float32Array, l: number): Float32Array {
  const DESVIO = Math.SQRT2, FAIXA = 2
  const d = borrar(cheio, l, DESVIO).map((cinza) => {
    const c = limitar(cinza, 1e-3, 1 - 1e-3), perto = (DESVIO / 1.7) * Math.log((1 - c) / c)
    return Math.abs(perto) < FAIXA ? perto : Math.sign(perto) * 1e4
  })
  const levar = (de: number, para: number, passo: number) => {
    if (d[para] >= FAIXA) d[para] = Math.min(d[para], d[de] + passo)
    else if (d[para] <= -FAIXA) d[para] = Math.max(d[para], d[de] - passo)
  }
  const varrer = (i: number, sentido: number) => {
    levar(i - sentido, i, 1)
    levar(i - sentido * l, i, 1)
    levar(i - sentido * (l + 1), i, Math.SQRT2)
    levar(i - sentido * (l - 1), i, Math.SQRT2)
  }
  for (let i = l + 1; i < d.length; i++) varrer(i, 1)
  for (let i = d.length - l - 2; i >= 0; i--) varrer(i, -1)
  return d
}

/** Três médias móveis seguidas valem por um desfoque gaussiano. */
function borrar(fonte: Float32Array, l: number, desvio: number): Float32Array {
  const r = Math.max(1, Math.round(Math.sqrt(desvio * desvio + 0.25) - 0.5)), a = fonte.length / l
  let de = fonte, para: Float32Array = new Float32Array(fonte.length)
  const passar = (inicio: number, passo: number, fim: number) => {
    let soma = de[inicio] * (r + 1)
    for (let i = 1; i <= r; i++) soma += de[Math.min(inicio + i * passo, fim)]
    for (let i = inicio; i <= fim; i += passo) {
      para[i] = soma / (2 * r + 1)
      soma += de[Math.min(i + (r + 1) * passo, fim)] - de[Math.max(i - r * passo, inicio)]
    }
  }
  for (let vez = 0; vez < 6; vez++) {
    if (vez % 2) for (let x = 0; x < l; x++) passar(x, l, x + (a - 1) * l)
    else for (let y = 0; y < a; y++) passar(y * l, 1, y * l + l - 1)
    const usada = de
    de = para
    para = vez ? usada : new Float32Array(fonte.length)
  }
  return de
}
