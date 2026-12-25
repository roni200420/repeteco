import { MESES, diaDaSemana, indiceDaData } from '@/dominio/calendario'
import { formatarNumero } from '@/dominio/texto'
import type { AnoDeCodigo } from '@/dominio/tipos'
import { LARGA, caber } from '../motor/letras'
import { LAMPADAS, papeis } from '../motor/luz'
import { AREA } from '../motor/palco'
import { lerPartitura } from '../motor/partitura'
import { BATIDA, SEMICOLCHEIA, misturar, mola, pancada, saidaExpressa, trecho } from '../tempo'
import type { CriarCena } from './cena'

const ESTREITA = { familia: 'estreita', espaco: -0.012 } as const
/** Onde a lista começa e a distância entre a primeira capa e as outras. */
const TOPO = 432, VAO = 40
/** Em que batida cada uma vira, da primeira à última da lista, com três, quatro ou cinco meses. */
const CHEGADAS = [[4, 2, 0], [4, 2, 1, 0], [4, 3, 2, 1, 0]]
/** Um mês ocupa no máximo seis semanas. */
const SEMANAS = 6

/**
 * As cinco mais tocadas, como numa lista de músicas. A capa de cada mês é o calendário dele: um quadradinho por dia,
 * aceso pelo que foi feito naquele dia, sobre um pedaço do tecido de luz. As capas são placas de vidro que viram na
 * batida, da quinta para a primeira, e cada uma ilumina a parede com a própria cor.
 */
export const meses: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, resumo, fogo, lampadas, tecido } = palco
  const mais = resumo.maisTocados.slice(0, 5), n = mais.length
  const { passo, capas } = arrumar(n)
  const { dados, semanas } = lerCalendarios(ano, mais.map((m) => m.mes))
  const dias = gpu.textura({ largura: 7, altura: SEMANAS * 5, dados }, { formato: 'rgba16f', suave: false })

  const lista = gpu.programa('meses', `${LAMPADAS}
uniform sampler2D tecido, dias;
uniform vec4 capas[5];
uniform vec3 cores[5], vizinhas[5];
uniform float acesas[5], semanas[5], ondas[5];
uniform int quantas;
uniform float brilhoDaParede, reflexo;
out vec4 saida;
const vec3 CAMERA = vec3(540., 960., 2100.);
const float GROSSURA = .11;
float caixa(vec2 p) {
  vec2 q = abs(p) - .91;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .09;
}
// O calendário do mês i: quanto o ponto está dentro de uma janelinha, e a luz do dia (negativa fora do mês).
vec2 dia(vec2 p, int i, float fino) {
  const float PASSO = 1.72 / 7.;
  vec2 q = (p + vec2(.86, semanas[i] * PASSO * .5)) / PASSO, casa = floor(q);
  if (casa.x < 0. || casa.x > 6. || casa.y < 0. || casa.y >= semanas[i]) return vec2(0., -1.);
  vec2 r = abs(q - casa - .5) * PASSO - PASSO * .22;
  float d = length(max(r, 0.)) + min(max(r.x, r.y), 0.) - PASSO * .17;
  vec4 v = texelFetch(dias, ivec2(int(casa.x), i * ${SEMANAS} + int(casa.y)), 0);
  // A luz corre os dias em ordem, do primeiro ao último.
  float passou = ondas[i] - v.g * 1.3, chegou = smoothstep(0., .1, passou);
  return vec2(smoothstep(fino, -fino, d), v.r < 0. ? -1. : v.r * chegou + step(.001, v.r) * .7 * chegou * exp(-max(passou, 0.) * 5.));
}
void main() {
  vec2 px = noPalco();
  float real = 1080. / uAlvo.x;
  // Uma redução menor mostraria os próprios pontos, em degraus. Nove leituras de uma maior dão a mesma maciez.
  vec4 w = vec4(0.);
  for (int j = 0; j < 9; j++) w += textureLod(tecido, uvDoAlvo() + (vec2(j % 3, j / 3) - 1.) * vec2(.016, .009), 3.5) / 9.;
  vec4 parede = luz(mix(pRepouso, partesDe(w), .15), brilhoDaParede * (.6 + .3 * min(w.a, 2.)) * smoothstep(1500., 200., distance(px, vec2(420., 760.))));
  vec3 vidro = vec3(0.);
  float cobre = 0.;
  for (int i = 0; i < quantas; i++) {
    float m = capas[i].z, s = sin(capas[i].w), c = cos(capas[i].w), perto = max(caixa((px - capas[i].xy) / m), 0.);
    // A placa ilumina a parede em volta, mais para baixo do que para cima.
    float cai = .5 + .5 * smoothstep(-1.2, 1.4, (px.y - capas[i].y) / m);
    parede += luz(cores[i], acesas[i] * max(c, 0.) * (i > 0 ? .72 : 1.) * (.09 / (1. + perto * perto * 60.) + .24 * cai / (1. + perto * perto * 2.6)));
    if (perto > .3) continue;
    // O raio da câmera no espaço da placa, que gira em torno do eixo vertical: onde ele corta a frente e o fundo.
    vec3 ro = CAMERA - vec3(capas[i].xy, 0.), rd = vec3(px - CAMERA.xy, -CAMERA.z);
    ro = vec3(ro.x * c - ro.z * s, ro.y, ro.x * s + ro.z * c) / m;
    rd = vec3(rd.x * c - rd.z * s, rd.y, rd.x * s + rd.z * c);
    if (abs(rd.z) < 40.) rd.z = rd.z < 0. ? -40. : 40.;
    float lado = ro.z > 0. ? 1. : -1.;
    vec2 p = ro.xy + rd.xy * ((lado * GROSSURA - ro.z) / rd.z), fundo = ro.xy + rd.xy * ((-lado * GROSSURA - ro.z) / rd.z);
    float fino = real * .8 / (m * max(abs(c), .1)), d = caixa(p);
    // Entre a frente e o fundo, o ponto que passa mais perto do meio decide se o raio pega a lateral.
    float k = clamp(p.x / (abs(p.x - fundo.x) < 1e-4 ? 1e-4 : p.x - fundo.x), 0., 1.);
    float corte = min(d, min(caixa(fundo), caixa(mix(p, fundo, k))));
    float inteira = smoothstep(fino, -fino, corte), frente = smoothstep(fino, -fino, d);
    if (inteira <= 0.) continue;
    // A lateral é acrílico: a luz de dentro escapa por ela.
    float ligada = acesas[i] * step(0., lado);
    vec3 cor = mix(cPenumbra * .7, mix(corDaLuz(cores[i]), cBranco, .35) * min(ligada, 1.3), smoothstep(0., .5, ligada));
    // Desligada, a placa ainda é vidro: só a borda aparece.
    vec3 face = revelar(luz(pRepouso, .30 + .07 * (1. - p.y)));
    if (lado > 0.) {
      vec4 arte = textureLod(tecido, vec2(.5 + .22 * sin(float(i) * 2.4 + 1.), .5 + .24 * cos(float(i) * 1.7)) + p * vec2(.26, -.146), 1.);
      // Cada capa vai de uma lâmpada para outra, na diagonal, com as dobras do tecido por cima.
      vec3 partes = mix(partesDe(arte), mix(cores[i], vizinhas[i], smoothstep(-.9, 1.1, dot(p, vec2(.42, .72)))), .88);
      float corpo = .70 + .24 * min(arte.a, 2.6);
      vec3 pintura = revelar(luz(partes, ligada * corpo * (.60 - .10 * dot(p, p))));
      vec2 v = dia(p, i, fino * 1.1);
      vec3 janela = v.y > .004 ? revelar(luz(partes, min(ligada, 1.2) * corpo * (.80 + 3.2 * v.y * v.y))) : pintura * .5;
      pintura = mix(pintura, janela, v.x * step(-.5, v.y));
      pintura += cBranco * .06 * smoothstep(.36, 0., abs(dot(p, vec2(.8, .6)) - reflexo));
      face = mix(face, pintura, smoothstep(0., .4, ligada));
    }
    float beira = smoothstep(-.03, -.002, d);
    face = mix(face, mix(cPenumbra, cBranco, .5), beira * (.16 + .26 * max(0., dot(normalize(p + 1e-4), vec2(-.6, -.8)))));
    vidro = mix(vidro, mix(cor, face, frente), inteira);
    cobre = max(cobre, inteira);
  }
  saida = vec4(mix(revelar(parede), vidro, cobre), 1.);
}`)

  // Cada capa tem um par de lâmpadas, para a lista não parecer a mesma imagem cinco vezes.
  const papel = papeis(pessoa)
  const so = (qual: number) => [0, 1, 2].map((i) => (i === qual ? 1 : 0))
  const cores = [papel.fogo, papel.brasa, papel.repouso, papel.fogo, papel.brasa].flatMap(so)
  const vizinhas = [papel.brasa, papel.repouso, papel.fogo, papel.repouso, papel.fogo].flatMap(so)

  const titulo = 'As mais tocadas'
  const rotuloDoTitulo = letras.texto(titulo, { ...LARGA, tamanho: caber(titulo, AREA.direita - AREA.esquerda, LARGA, 108) })
  const nomes = mais.map((m) => MESES[m.mes][0].toUpperCase() + MESES[m.mes].slice(1))
  const numeros = mais.map((m) => formatarNumero(m.total))
  const [primeira] = capas, xDaPrimeira = primeira.x + primeira.metade + 44, larguraDaPrimeira = AREA.direita - xDaPrimeira
  const doNome = caber(nomes[0], larguraDaPrimeira, LARGA, 108)
  const doNumero = Math.min(caber(numeros[0], larguraDaPrimeira, ESTREITA), (primeira.metade * 2 - doNome * 0.72 - 64) / 0.715)
  const nomeMenor = Math.min(...nomes.slice(1).map((nome) => caber(nome, 470, LARGA, passo * 0.38))), numeroMenor = passo * 0.62
  const linhas = capas.map(({ x, y, metade }, i) => {
    const [a, b] = i ? [nomeMenor, numeroMenor] : [doNome, doNumero]
    const nome = letras.texto(nomes[i], { ...LARGA, tamanho: a }), numero = letras.texto(numeros[i], { ...ESTREITA, tamanho: b })
    return i
      ? { nome, numero, a, b, x: x + metade + 36, xDoNumero: AREA.direita - numero.largura, yDoNome: y + a * 0.357, yDoNumero: y + b * 0.357 }
      : { nome, numero, a, b, x: xDaPrimeira - a * 0.03, xDoNumero: xDaPrimeira - b * 0.02, yDoNome: y - metade + a * 0.72, yDoNumero: y + metade }
  })
  // Enquanto não vira, a placa mostra a posição: a lista é uma contagem regressiva.
  const posicoes = capas.map(({ metade }, i) => letras.texto(String(i + 1), { ...ESTREITA, tamanho: metade * 1.25 }))
  // A última da lista já está lá no primeiro tempo, e a primeira cai no segundo compasso.
  const chegada = (i: number) => BATIDA * CHEGADAS[n - 3][i]
  const cinco = <T,>(lista: T[], vazio: T) => Array.from({ length: 5 }, (_, i) => lista[i] ?? vazio)

  return {
    desenhar(t) {
      tecido.desenhar(t * 0.35 + 15, {
        curva: 0.42, escala: 0.8, maciez: 1.6, corpo: 0.3, esticar: [1.3, 0.7], girar: -0.5, deslocar: [2.3, 0.6],
      })
      // A placa começa a virar antes, para ficar de frente na batida.
      const viradas = capas.map((_, i) => mola(t - chegada(i) + 0.2, 10.5, 0.66))
      const pulso = pancada(t % BATIDA, 7) * 0.08
      gpu.pintar(lista, palco.quadro, {
        ...lampadas, tecido: tecido.textura, dias, quantas: n, cores, vizinhas, semanas: cinco(semanas, 5),
        // A placa balança de leve depois de virar, para a luz correr no vidro.
        capas: cinco(capas.map((c, i) => [c.x, c.y, c.metade, (1 - viradas[i]) * -Math.PI + Math.sin(t * 1.1 + i * 0.9) * 0.045 * viradas[i]]), [0, 0, 1, 0]).flat(),
        acesas: cinco(capas.map((_, i) => saidaExpressa(trecho(t, chegada(i) - 0.06, chegada(i) + 0.5)) * (1 + pulso) + pancada(t - chegada(i), 4) * (i ? 0.5 : 0.9)), 0),
        ondas: cinco(capas.map((_, i) => (t - chegada(i) + 0.03) / (i ? 0.45 : 0.85)), 0),
        brilhoDaParede: 0.24 + pancada(t - chegada(0), 3) * 0.14,
        reflexo: Math.sin(t * 0.9) * 0.9,
      })
      palco.medirBrilho(0.75)

      const k = saidaExpressa(trecho(t, 0, 0.6))
      if (k > 0) {
        letras.pintar(rotuloDoTitulo, palco.quadro, AREA.esquerda - 4, 340 + (1 - k) * 40, {
          cor: pessoa.branco, corDoQuadradinho: fogo, opacidade: k,
        })
      }
      posicoes.forEach((posicao, i) => {
        const { x, y, metade } = capas[i], opacidade = 0.55 * k * (1 - trecho(t, chegada(i) - 0.2, chegada(i) - 0.1))
        if (opacidade > 0) letras.pintar(posicao, palco.quadro, x - posicao.largura / 2, y + metade * 0.446, { cor: pessoa.branco, opacidade })
      })
      linhas.forEach((l, i) => {
        // A letra sobe de dentro da própria linha.
        const subir = (rotulo: typeof l.nome, x: number, y: number, tamanho: number, atraso: number, perna: number) => {
          const k = saidaExpressa(trecho(t, chegada(i) + atraso, chegada(i) + atraso + 0.65))
          if (k <= 0) return
          letras.pintar(rotulo, palco.quadro, x, y + (1 - k) * tamanho, {
            cor: pessoa.branco, corDoQuadradinho: fogo, janela: [0, y - tamanho * 0.9, 1080, y + tamanho * perna],
          })
        }
        subir(l.nome, l.x, l.yDoNome, l.a, -0.04, 0.25)
        subir(l.numero, l.xDoNumero, l.yDoNumero, l.b, SEMICOLCHEIA / 4, 0.03)
      })
      palco.revelar(t, 0.2)
    },
  }
}

/** A primeira capa é grande, com nome e número ao lado; as outras viram linhas da lista até a base da área segura. */
function arrumar(n: number) {
  const passo = misturar(255, 192, (n - 3) / 2)
  const livre = AREA.base - TOPO - VAO - (n - 1) * passo, lado = Math.min(520, livre)
  const topo = TOPO + (livre - lado) / 2, menor = (passo - 28) / 2
  return {
    passo,
    capas: Array.from({ length: n }, (_, i) => i === 0
      ? { x: AREA.esquerda + lado / 2, y: topo + lado / 2, metade: lado / 2 }
      : { x: AREA.esquerda + menor, y: topo + lado + VAO + (i - 1) * passo + menor, metade: menor }),
  }
}

/** Um calendário de parede por mês: colunas de domingo a sábado, uma linha por semana. Vermelho é o nível, verde a ordem. */
function lerCalendarios(ano: AnoDeCodigo, quais: number[]) {
  const { niveis } = lerPartitura(ano)
  const deslocamento = diaDaSemana(`${ano.ano}-01-01`)
  const dados = new Float32Array(7 * SEMANAS * 5 * 4)
  for (let i = 0; i < dados.length; i += 4) dados[i] = -1
  const semanas = quais.map((mes, qual) => {
    const primeiro = `${ano.ano}-${String(mes + 1).padStart(2, '0')}-01`
    const comeco = diaDaSemana(primeiro), indice = indiceDaData(ano.ano, primeiro)
    const total = new Date(Date.UTC(ano.ano, mes + 1, 0)).getUTCDate()
    for (let d = 0; d < total; d++) {
      const casa = (qual * SEMANAS * 7 + comeco + d) * 4
      dados[casa] = niveis[indice + d + deslocamento] ?? 0
      dados[casa + 1] = d / total
    }
    return Math.ceil((comeco + total) / 7)
  })
  return { dados, semanas }
}
