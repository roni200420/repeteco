import { MESES } from '@/dominio/calendario'
import { passoDaSemana, percursoDoAno } from '@/dominio/percurso'
import { lerPartitura } from '../motor/partitura'
import { criarCamera, entre, type Vetor } from '../motor/camera'
import type { Gpu } from '../motor/gpu'
import { LARGA, caber } from '../motor/letras'
import { LAMPADAS } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { SEMICOLCHEIA, degrau, idaEVolta, limitar, misturar, saidaExpressa, trecho } from '../tempo'
import type { CriarCena } from './cena'

/** Altura da torre do dia mais tocado. Uma unidade é a largura de um dia. */
const TORRE = 4.4
const NOMES = MESES.map((m) => m[0].toUpperCase() + m.slice(1))

const MUNDO = `${LAMPADAS}
uniform sampler2D tecido, foto, calendario, brilhoNoChao, fachos;
uniform vec3 olho, eixoX, eixoY, eixoZ, sol;
uniform float foco, solMetade, semana, energia, batida, velocidade, lembranca;
const float TORRE = ${TORRE};

// O céu é o mesmo tecido de luz, de pé atrás do horizonte. Ele clareia a cada dia tocado.
vec4 ceu(vec3 d, float reducao) {
  float alto = d.y / max(length(d.xz), 1e-3), lado = d.x / max(d.z, .12);
  vec2 uv = vec2(.5 + lado * .78, .06 + alto * .86);
  uv.y = uv.y < .8 ? uv.y : .8 + .19 * (1. - exp(-(uv.y - .8) * 2.));
  uv.x = .5 + .49 * tanh((uv.x - .5) * 1.9);
  vec4 w = textureLod(tecido, uv, reducao + smoothstep(.7, 2.2, alto) * 3.);
  w.rgb *= 1. - pBrasa * .78;
  float claro = w.a * mix(.3, .98, energia) * mix(1., .30, smoothstep(.25, 1.05, alto)) * (1. + batida * .12);
  vec3 s = normalize(sol - olho);
  float longe = length(vec2(lado - s.x / s.z, (alto - s.y / s.z) * .9)), tamanho = solMetade / (sol.z - olho.z);
  float halo = exp(-max(longe - tamanho * .95, 0.) / (tamanho * .8 + .05)) * (.4 + .6 * energia);
  float bruma = exp(-abs(alto) * 8.) * (.16 + .42 * energia) * exp(-abs(lado) * .55);
  return luz(mix(partesDe(w), pFogo, exp(-abs(alto) * 5.) * .8), claro) + luz(pFogo, .55 * halo + bruma);
}
// A foto refletida numa superfície: a cor e quanto dela aparece.
vec4 solRefletido(vec3 ro, vec3 rd, float aspereza) {
  if (rd.z <= .001) return vec4(0.);
  float s = (sol.z - ro.z) / rd.z, b = .02 + aspereza * s * .02;
  vec2 q = (ro.xy + rd.xy * s - sol.xy) / solMetade, dentro = smoothstep(vec2(1. + b), vec2(1. - b), abs(q));
  float reducao = clamp(log2(920. * b * .8 + 1.), 0., 8.);
  return vec4(textureLod(foto, clamp(q * vec2(.5, -.5) + .5, .02, .98), reducao).rgb, dentro.x * dentro.y);
}
// A cor sobe com a altura, como no medidor de volume de uma mesa de som.
vec3 medidor(float h) {
  return mix(mix(pRepouso, pFogo, smoothstep(.10, .52, h)), mix(pFogo, pBrasa, .55), smoothstep(.72, 1.15, h));
}
float clarao(vec2 p) { return texture(brilhoNoChao, vec2(p.x / 13. + .5, (p.y + 10.) / 38.)).r * step(p.y, 28.); }
float neblina(float z) { return 1. - exp(-pow(max(z - 5., 0.) * .03, 1.3)); }
// Menos luz atrás do nome do mês.
float sossego() { return mix(1., .30, smoothstep(1280., 1620., noPalco().y)); }
`

const PAISAGEM = `${MUNDO}
out vec4 saida;
vec4 fachosNoCeu() { return luz(mix(pFogo, pBrasa, .12), texture(fachos, uvDoAlvo()).r); }
vec3 estrada(vec3 d) {
  vec3 p = olho - d * olho.y / d.y, r = vec3(d.x, -d.y, d.z);
  float espelho = .12 + .88 * pow(1. - max(-d.y, 0.), 4.), perto = smoothstep(3., -4.5, p.z);
  // Pedra escura e polida, com um ladrilho de vidro por dia.
  vec2 casa = vec2(p.x + 3.5, p.z + semana + .5), b = abs(fract(casa) - .5) - .315;
  ivec2 id = ivec2(floor(casa));
  float passo = fwidth(p.z) + fwidth(p.x) * .5 + velocidade * .012, suave = clamp(passo * 1.1, .004, .3);
  bool dentro = id.x >= 0 && id.x < 7 && id.y >= 0 && id.y < textureSize(calendario, 0).y;
  vec4 dia = dentro ? texelFetch(calendario, id, 0) : vec4(0.);
  float longe = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .09;
  float ladrilho = dentro ? smoothstep(suave, -suave, longe) * (1. - smoothstep(.15, .9, passo)) : 0.;
  float quina = dentro ? smoothstep(suave + .05, 0., abs(longe)) * (1. - smoothstep(.1, .5, passo)) : 0.;

  vec4 A = luz(pRepouso, .05 + .10 * ladrilho + .10 * quina * (1. - perto));
  vec4 s = solRefletido(p, r, 1.);
  A += ceu(normalize(vec3(r.x, max(r.y, .004), r.z)), 3.6) * espelho * mix(.5 + .5 * smoothstep(.35, .95, espelho), 1., ladrilho) * (1. - s.a * .75);
  A += luz(pFogo, clarao(p.xz) * (.22 + .34 * ladrilho) * mix(1., .5, perto));
  A += luz(mix(medidor(dia.r * .9), pFogo, .35), ladrilho * (dia.g * 1.7 + dia.b) * (.55 + .5 * dia.r));
  // A linha onde cada semana toca.
  float linha = smoothstep(.045 + passo * .7, 0., abs(p.z)) * smoothstep(3.75, 3.5, abs(p.x)) * (1. - smoothstep(1., 20., velocidade));
  A += luz(mix(pFogo, pBrasa, .3), linha * (.75 + batida * 2.2));
  // A neblina é luz e entra antes da cor.
  float nevoa = neblina(p.z);
  A = mix(A * sossego(), ceu(normalize(vec3(d.x, 0., d.z)), 1.5) + fachosNoCeu(), nevoa);
  // A foto chega ao chão mais como luz do que como imagem.
  float reflexo = s.a * espelho * mix(.55, 1.05, ladrilho) * (1. - nevoa);
  A += luz(pFogo, dot(s.rgb, vec3(.3, .6, .1)) * reflexo * .75);
  return revelar(A) + s.rgb * reflexo * .22;
}
void main() {
  vec2 px = noPalco();
  vec3 d = normalize(eixoZ * foco + eixoX * (px.x - 540.) + eixoY * (960. - px.y));
  vec3 c = d.y >= -.0002 ? revelar(ceu(d, 0.) + fachosNoCeu()) : estrada(d);
  // O sol é a foto, de pé no fim da estrada.
  vec3 ate = sol - olho;
  if (d.z > 0.) {
    float s = ate.z / d.z, ponto = ate.z / (foco * solMetade) * 1080. / uAlvo.x;
    vec2 q = (d.xy * s - ate.xy) / solMetade, b = abs(q) - .965;
    float longe = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .035, aparece = smoothstep(ponto, -ponto, longe);
    if (aparece > 0. && olho.y + d.y * s > 0.) {
      vec3 f = textureLod(foto, clamp(q * vec2(.5, -.5) + .5, 0., 1.), max(0., log2(920. * ponto * .5))).rgb;
      f = max(f * (1. + .5 * (f - .3) * (1. - f)), 0.) * (.96 + batida * .16);
      // A quina leva a cor da lâmpada, como no bloco de acrílico da capa.
      c = mix(c, mix(f, revelar(luz(pFogo, 1.28)), smoothstep(-.022, -.004, longe) * .85), aparece);
    }
  }
  saida = vec4(c, 1.);
}`

const VERTICE_DA_TORRE = `
layout(location = 0) in vec3 canto;
layout(location = 1) in vec3 normal;
uniform sampler2D calendario;
uniform mat4 projecao;
uniform float semana, espelhada;
// centroid: na borda de uma torre perto da câmera, a placa calcularia o ponto fora do triângulo, a centenas de
// unidades daqui, e a conta da luz estouraria.
centroid out vec3 vPonto;
centroid out vec3 vNormal;
centroid out vec2 vMiolo;
flat out vec4 vDia;
flat out float vDistancia;
void main() {
  ivec2 id = ivec2(gl_InstanceID % 7, gl_InstanceID / 7);
  vDia = texelFetch(calendario, id, 0);
  vDistancia = float(id.y) - semana;
  // Cada vértice pertence a um dos oito cantos: a quina arredondada não estica com a altura.
  float h = max(vDia.a, 0.), raio = min(.075, h * .5 + .001);
  vec3 q = canto * (vec3(.405, h * .5, .405) - raio) + normal * raio;
  vMiolo = q.xz / .405;
  q += vec3(float(id.x - 3), h * .5, vDistancia);
  vPonto = q;
  vNormal = normal;
  if (espelhada > .5) q.y = -q.y;
  gl_Position = vDia.r <= 0. || h < .012 ? vec4(0., 0., -9., 1.) : projecao * vec4(q, 1.);
}`

const TORRES = `
centroid in vec3 vPonto;
centroid in vec3 vNormal;
centroid in vec2 vMiolo;
flat in vec4 vDia;
flat in float vDistancia;
uniform float espelhada;
${MUNDO}
out vec4 saida;
void main() {
  vec3 N = normalize(vNormal), v = normalize(vPonto - vec3(olho.x, espelhada > .5 ? -olho.y : olho.y, olho.z)), R = reflect(v, N);
  vec3 ateSol = normalize(sol - vPonto);
  float vidro = .045 + .955 * pow(1. - clamp(-dot(N, v), 0., 1.), 5.);
  float h = vPonto.y / TORRE, topo = vDia.a / TORRE, cima = max(N.y, 0.);

  // Antes de tocar: vidro escuro. A luz do sol atravessa e se junta perto da ponta.
  float contraluz = pow(max(dot(v, ateSol), 0.), 2.), ponta = smoothstep(.55, 0., (topo - h) * TORRE / 1.7);
  float d = .07 + .10 * h + contraluz * (.10 + .34 * ponta * h + .12 * h);
  d += lembranca * (.28 + .72 * h) * mix(.6, 1.15, exp(-vMiolo.x * vMiolo.x * 2.));
  vec4 A = luz(mix(pRepouso, medidor(h), .85), d);

  float quina = smoothstep(.04, .5, 1. - max(max(abs(N.x), abs(N.y)), abs(N.z))), praLa = max(dot(N, ateSol), 0.);
  vec4 em_volta = R.z > 0. ? ceu(normalize(vec3(R.x, max(R.y, .01), R.z)), 3.5) : luz(pRepouso, .12);
  vec4 s = solRefletido(vPonto, R, 1.4);
  float k = clamp(vidro + cima * .26 + quina * (.32 + .5 * praLa), 0., .9);
  A = A * (1. - k * .6) + em_volta * k * (1. - s.a * .6) + luz(pFogo, quina * (.16 + .5 * praLa) * (.4 + .6 * h));
  A += luz(pFogo, clarao(vPonto.xz + N.xz * .75) * (.12 + .34 * (1. - cima)) * exp(-vPonto.y * .5));

  // Tocada: acende por dentro, com um filamento mais quente no meio e na ponta.
  float lado = abs(N.x) > abs(N.z) ? vMiolo.y : vMiolo.x;
  float miolo = mix(exp(-lado * lado * 2.6), exp(-dot(vMiolo, vMiolo) * 1.5), cima);
  float queima = vDia.g * (.9 + .95 * vDia.r) + vDia.b * .78;
  vec3 cor = mix(medidor(h), pFogo, clamp(vDia.g * 1.2 + vDia.b * .9, 0., .9) * (1. - smoothstep(.55, 1.05, h)));
  A += luz(cor, queima * mix(.34, 1.25, miolo) * (.5 + .7 * smoothstep(-.1, .9, h / max(topo, .04))));
  // Quem está para tocar esquenta antes, para a batida ser um acento e não um pisca-pisca.
  float esquenta = smoothstep(3.4, .2, vDistancia) * (1. - step(1e-4, vDia.g + vDia.b)) * (1. - smoothstep(1., 20., velocidade));
  A += luz(cor, esquenta * (.16 + .42 * vDia.r) * mix(.5, 1.1, miolo));
  A += luz(mix(pFogo, pBrasa, .4), exp(-abs(vPonto.z) * 14.) * (1. - smoothstep(1., 20., velocidade)) * (.35 + vDia.g));

  // A foto aparece no vidro como luz, não como cor: os marrons dela sujariam as torres.
  A += luz(pFogo, dot(s.rgb, vec3(.3, .6, .1)) * s.a * k * .9);
  A *= sossego();
  float nevoa = neblina(vPonto.z) * mix(.9, .62, clamp(h, 0., 1.)), a = 1.;
  if (espelhada > .5) {
    A *= .62 * exp(-vPonto.y * .55);
    a = .92 * exp(-vPonto.y * .32) * (1. - nevoa);
    nevoa = 0.;
  }
  A = mix(A, ceu(normalize(vec3(v.x, 0., max(v.z, .05))), 1.5), nevoa);
  saida = vec4(revelar(A) * a, a);
}`

/**
 * O ano é uma estrada e a foto é o sol no fim dela. Sete pistas, uma semana por semicolcheia. A cena abre voltando de
 * dezembro ao começo e depois toca: cada dia é uma torre de vidro, escura até chegar à linha. Ali ela acende e afunda
 * como uma tecla.
 */
export const ano: CriarCena = (palco) => {
  const { gpu, letras, pessoa, resumo, fogo, lampadas, tecido } = palco
  const { gl } = gpu
  const partitura = lerPartitura(palco.ano), { semanas, niveis, forca, acumulado, comecoDoMes } = partitura
  const percurso = percursoDoAno(palco.ano), { inicio, fim } = percurso
  const chegada = (semana: number) => passoDaSemana(percurso, semana) * SEMICOLCHEIA
  const PARTIDA = chegada(inicio), FIM = chegada(fim), VIRADA = PARTIDA * 0.93

  // Por dia: nível, clarão da batida, calor que sobra e altura agora.
  const estado = new Float32Array(niveis.length * 4)
  const calendario = gpu.textura({ largura: 7, altura: semanas, dados: estado }, { formato: 'rgba16f', suave: false })
  const brilhoNoChao = gpu.alvo(64, 192)
  const espalhar = gpu.programa('ano-clarao', `
uniform sampler2D calendario;
uniform float semana;
out vec4 saida;
void main() {
  vec2 p = uvDoAlvo() * vec2(13., 38.) - vec2(6.5, 10.);
  float soma = 0.;
  int aqui = int(floor(p.y + semana + .5));
  for (int s = max(aqui - 3, 0); s <= min(aqui + 3, ${semanas - 1}); s++) for (int i = 0; i < 7; i++) {
    vec4 dia = texelFetch(calendario, ivec2(i, s), 0);
    float e = dia.g * 1.8 + dia.b * .4;
    vec2 d = p - vec2(float(i - 3), float(s) - semana);
    soma += e * (.15 + dia.r) * exp(-dot(d, d) * .62);
  }
  saida = vec4(vec3(soma), 1.);
}`)
  const paisagem = gpu.programa('ano-paisagem', PAISAGEM)
  const torres = gpu.programa('ano-torres', TORRES, VERTICE_DA_TORRE)
  // Os dias mais fortes jogam um facho para o céu. Ele enche e esvazia ao longo de várias notas.
  const fachos = gpu.alvo(270, 480)
  const subirFachos = gpu.programa('ano-fachos', `
in vec2 vQ;
flat in float vForca;
out vec4 saida;
void main() {
  float x = 1. - vQ.x * vQ.x;
  saida = vec4(x * x * pow(max(1. - vQ.y, 0.), 1.3) * vForca * 1.15);
}`, `
uniform sampler2D calendario;
uniform mat4 projecao;
uniform vec3 eixoX;
uniform float semana;
out vec2 vQ;
flat out float vForca;
void main() {
  ivec2 id = ivec2(gl_InstanceID % 7, gl_InstanceID / 7);
  vec4 dia = texelFetch(calendario, id, 0);
  vForca = .62 * pow(dia.g, .52) * smoothstep(.42, 1.05, dia.r);
  vQ = vec2(float(gl_VertexID & 1) * 2. - 1., float(gl_VertexID >> 1));
  vec3 p = vec3(float(id.x - 3), dia.a * .55 + vQ.y * (3. + 10. * dia.r), float(id.y) - semana) + eixoX * vQ.x * (.42 + .25 * vQ.y);
  gl_Position = vForca < .01 ? vec4(0., 0., -9., 1.) : projecao * vec4(p, 1.);
}`)
  const caixa = criarCaixa(gpu)

  const tamanho = Math.min(...NOMES.map((m) => caber(m, 940, LARGA)))
  const nomes = NOMES.map((m) => letras.texto(m, { ...LARGA, tamanho }))
  const aviso = 'Quem toca a melodia são os seus dias.', doAviso = { familia: 'texto', peso: 600 } as const
  const legenda = letras.texto(aviso, { ...doAviso, tamanho: caber(aviso, LARGURA_UTIL, doAviso, 52) })
  const mesDaSemana = (semana: number) => comecoDoMes.reduce((m, s, i) => (s >= 0 && s <= semana ? i : m), 0)
  const primeiroMes = mesDaSemana(inicio)

  const semanaEm = (t: number) => {
    const tocada = inicio + (t - PARTIDA) / SEMICOLCHEIA
    if (t < VIRADA) return misturar(Math.max(inicio, Math.min(46, fim - 5)), tocada, idaEVolta(trecho(t, -0.12, VIRADA)))
    const parada = fim + 0.3
    return tocada < parada ? tocada : parada + 0.7 * (1 - Math.exp((parada - tocada) / 0.7))
  }

  /** Escreve o estado de cada dia e devolve a força da batida agora. */
  const tocar = (t: number, valendo: boolean) => {
    let batida = 0
    for (let s = 0; s < semanas; s++) {
      const passou = valendo ? t - chegada(s) : -1
      if (passou >= 0) batida = Math.max(batida, forca[s] ** 1.3 * Math.exp(-passou * 5))
      // O último acorde continua soando.
      const segura = degrau(fim - 6.5, fim - 5, s)
      for (let d = 0; d < 7; d++) {
        const nivel = niveis[s * 7 + d], i = (s * 7 + d) * 4, n = Math.min(1, nivel)
        estado[i] = nivel
        if (nivel <= 0) continue
        if (passou < 0) {
          estado[i + 1] = estado[i + 2] = 0
          estado[i + 3] = nivel * TORRE * (valendo ? 1 - 0.05 * Math.exp(passou * 22) : 1)
          continue
        }
        const solta = 1 - (1 - segura) * degrau(misturar(0.04, 0.09, n), misturar(0.31, 0.45, n), passou)
        estado[i + 1] = 0.88 * Math.exp(-passou * misturar(8.2, 3.9, n))
        estado[i + 2] = Math.max(Math.exp(-passou * 2.1), segura * 0.75) * (0.25 + 0.75 * nivel)
        estado[i + 3] = nivel * TORRE * misturar(0.035, 1, solta) * (1 + 0.2 * Math.exp(-passou * 15) * n)
      }
    }
    calendario.enviar(estado)
    return batida
  }

  return {
    desenhar(t) {
      const valendo = t >= VIRADA, semana = semanaEm(t)
      const velocidade = Math.max(0, Math.abs(semanaEm(t + 0.004) - semanaEm(t - 0.004)) / 0.008 - 8)
      const batida = tocar(t, valendo)
      const tocada = Math.floor(inicio + (t - PARTIDA) / SEMICOLCHEIA + 1e-6)
      const jaFoi = valendo && tocada >= 0 ? acumulado[Math.min(tocada, semanas - 1)] : 0
      const chegando = idaEVolta(trecho(t, FIM - 1.3, FIM + 0.4)), lembranca = 1 - degrau(PARTIDA * 0.33, PARTIDA, t)
      const energia = limitar(misturar(0.3 + 0.42 * jaFoi ** 0.6 + 0.28 * chegando, 0.86, lembranca))

      const mergulho = idaEVolta(trecho(t, 0.1, PARTIDA + 0.1)), balanco = Math.sin(t * 0.8) * 0.3 * mergulho
      const posicao: Vetor = entre(entre([2.5, 8.6, -11.4], [balanco, 5.2, -7.3], mergulho), [0, 6.6, -13.2], chegando)
      const mira: Vetor = entre(entre([0.35, 3.35, 6], [balanco * 0.4, 1.05, 5.2], mergulho), [0, 4.35, 5.2], chegando)
      posicao[1] -= batida * 0.12
      const camera = criarCamera(
        posicao, mira, misturar(1130, 1200, mergulho) * (1 + batida * 0.014),
        misturar(-0.09, 0, mergulho) + Math.sin(t * 0.55) * 0.006,
      )
      // O sol fica com os pés na estrada e cresce enquanto o ano acaba.
      const andou = valendo ? trecho(t, PARTIDA, FIM + 0.2) : 0
      const distancia = misturar(misturar(60, 26, andou), 23, chegando)
      const naTela = misturar(misturar(560, 292, mergulho), 372, andou) + 330 * chegando
      const solMetade = ((naTela / 2) * distancia) / camera.foco

      tecido.desenhar(t * 0.3 + 2.2, {
        curva: 0.5 + 0.08 * batida, escala: 0.56, maciez: 1.8, corpo: 0.35,
        esticar: [1.35, 0.62], girar: 0.12 + t * 0.02, deslocar: [0.9, 2.2],
      })
      gpu.pintar(espalhar, brilhoNoChao, { calendario, semana })
      const valores = {
        ...lampadas, tecido: tecido.textura, foto: palco.foto, calendario, brilhoNoChao, fachos,
        olho: posicao, eixoX: camera.direita, eixoY: camera.cima, eixoZ: camera.frente, foco: camera.foco, projecao: camera.projecao,
        sol: [0, solMetade * 0.985 + 0.02, posicao[2] + distancia], solMetade, semana, energia, batida, velocidade, lembranca,
      }
      fachos.ligar()
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gpu.usar(subirFachos, valores)
      gpu.cartoes(semanas * 7)
      gl.disable(gl.BLEND)

      const volume = palco.volume()
      gpu.pintar(paisagem, volume, valores, { resolver: false })

      volume.ligar()
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(true)
      gl.clearDepth(1)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.CULL_FACE)
      // Primeiro o reflexo no chão, depois as torres.
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.frontFace(gl.CCW)
      gpu.usar(torres, { ...valores, espelhada: 1 })
      caixa.desenhar(semanas * 7)
      gl.disable(gl.BLEND)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.frontFace(gl.CW)
      gpu.usar(torres, { ...valores, espelhada: 0 })
      caixa.desenhar(semanas * 7)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.DEPTH_TEST)
      gl.frontFace(gl.CCW)
      palco.achatar()
      palco.medirBrilho(0.62)

      const y = 1532, x = AREA.esquerda - tamanho * 0.035
      const escreverMes = (m: number, k: number, opacidade: number, sombra: number) => letras.pintar(nomes[m], palco.quadro, x, y + k * tamanho * 1.05, {
        cor: pessoa.branco, corDoQuadradinho: fogo, opacidade, sombra, corDaSombra: pessoa.fundo,
        janela: [0, y - tamanho * 0.87, 1080, y + tamanho * 0.27],
      })
      if (!valendo) escreverMes(mesDaSemana(Math.round(semana)), 0, 0.92, 0.7)
      else {
        for (let m = primeiroMes; m < 12 && comecoDoMes[m] >= 0; m++) {
          const de = m === primeiroMes ? -1 : chegada(comecoDoMes[m]), ate = comecoDoMes[m + 1] >= 0 ? chegada(comecoDoMes[m + 1]) : 1e9
          const entrou = saidaExpressa(trecho(t, de - 0.02, de + 0.3)), saiu = saidaExpressa(trecho(t, ate - 0.02, ate + 0.3))
          if (entrou > 0 && saiu < 1) escreverMes(m, 1 - entrou - saiu, resumo.meses[m] > 0 ? 1 : 0.42, 0.7 * entrou * (1 - saiu) ** 2)
        }
      }
      const k = saidaExpressa(trecho(t, PARTIDA, PARTIDA + 0.7))
      if (k > 0) {
        letras.pintar(legenda, palco.quadro, AREA.esquerda, 1622 + (1 - k) * 34, {
          cor: pessoa.branco, opacidade: k, sombra: 0.7 * k, corDaSombra: pessoa.fundo,
        })
      }
      palco.revelar(t, 0.24)
    },
  }
}

/** Caixa de quinas arredondadas, sem o fundo. Cada vértice leva o canto a que pertence e a direção para fora. */
function criarCaixa(gpu: Gpu) {
  const PASSOS = 2
  const perfil: [canto: number, quina: number][] = []
  for (let i = PASSOS; i >= 0; i--) perfil.push([-1, i / PASSOS])
  for (let i = 0; i <= PASSOS; i++) perfil.push([1, i / PASSOS])
  const vertices: number[] = [], indices: number[] = []
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 0, 2, 1], [2, 0, 1, 1], [2, 0, 1, -1]]
  for (const [eixo, u, v, sinal] of faces) {
    const base = vertices.length / 6
    for (const [su, au] of perfil) {
      for (const [sv, av] of perfil) {
        const canto = [0, 0, 0], normal = [0, 0, 0]
        canto[eixo] = normal[eixo] = sinal
        canto[u] = su
        canto[v] = sv
        normal[u] = su * au
        normal[v] = sv * av
        const n = Math.hypot(...normal)
        vertices.push(...canto, ...normal.map((x) => x / n))
      }
    }
    const lado = perfil.length, inverter = (eixo === 1 ? -sinal : sinal) > 0
    for (let i = 0; i < lado - 1; i++) {
      for (let j = 0; j < lado - 1; j++) {
        const p = base + i * lado + j, q = p + lado
        indices.push(...(inverter ? [p, q, q + 1, p, q + 1, p + 1] : [p, q + 1, q, p, p + 1, q + 1]))
      }
    }
  }
  return gpu.malha({ dados: new Float32Array(vertices), tamanhos: [3, 3] }, new Uint16Array(indices))
}
