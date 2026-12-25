import { compararComSom, formatarNumero } from '@/dominio/texto'
import type { Alvo, Gpu, Textura } from '../motor/gpu'
import { caber, fonte, larguraDe, quebrar, type Estilo, type Rotulo } from '../motor/letras'
import { LAMPADAS, porLampada } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { BATIDA, misturar, mola, pancada, saida, saidaExpressa, saidaForte, trecho } from '../tempo'
import type { CriarCena } from './cena'

/** Linha do chão na tela, altura dos olhos e distância da parede, em pixels do palco. */
const CHAO = 846, OLHOS = 660, PAREDE = 1450
/** Molde do número: largura, altura e linha de base. */
const MOLDE = { largura: 1080, altura: 680, base: 640 }
const ESPACO = -0.012
/** Linhas de base do texto. */
const LINHAS = { palavra: 1390, conta: 1466 }

/**
 * O número é um furo na parede. Três lâmpadas da cor da foto queimam atrás dela, e a luz atravessa os algarismos
 * e cai no chão: junta perto da parede, quase branca, e depois cada cor segue o próprio caminho.
 * Quanto mais contribuições contadas, mais luz entra.
 */
export const total: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, resumo, fogo, lampadas, tecido } = palco
  const numero = criarNumero(gpu, resumo.total)
  const desfocar = criarDesfoques(gpu, numero.molde)

  const sala = gpu.programa('total', `${LAMPADAS}
uniform sampler2D tecido, m0, m1, m2, m3, m4;
uniform vec3 lampada0, lampada1, lampada2, forca;
uniform float clarao, semente;
out vec4 saida;
const float CHAO = ${CHAO}., OLHOS = ${OLHOS}., PAREDE = ${PAREDE}., BASE = ${MOLDE.base}., ALTO = ${MOLDE.altura}.;
float sorteio(vec2 p) { return fract(52.9829189 * fract(dot(p + semente, vec2(.06711056, .00583715)))); }
// O furo visto com desfoque s: quanto mais longe da parede, mais macia a borda da luz.
float furo(vec2 q, float s) {
  if (q.y < -30.) return 0.;
  vec2 uv = vec2((q.x + 540.) / 1080., (BASE - q.y) / ALTO);
  if (s < 5.) return mix(textureLod(m0, uv, 0.).r, texture(m1, uv).r, s / 5.);
  if (s < 11.) return mix(texture(m1, uv).r, texture(m2, uv).r, (s - 5.) / 6.);
  if (s < 24.) return mix(texture(m2, uv).r, texture(m3, uv).r, (s - 11.) / 13.);
  return mix(texture(m3, uv).r, texture(m4, uv).r, min((s - 24.) / 30., 1.));
}
// Luz de uma lâmpada que chega a um ponto na frente da parede.
float raio(vec3 P, vec3 L, float abertura) {
  float k = P.z / (P.z - L.z);
  vec3 Q = P + (L - P) * k;
  return Q.y > ALTO ? 0. : furo(Q.xy, abertura * k);
}
vec3 raios(vec3 P, float abertura) {
  return vec3(raio(P, lampada0, abertura), raio(P, lampada1, abertura), raio(P, lampada2, abertura)) * forca;
}
void main() {
  vec2 px = noPalco();
  vec4 W = texture(tecido, uvDoAlvo());
  vec3 partes = partesDe(W);
  float tudo = dot(forca, vec3(1.)) / 3., x = px.x - 540., horizonte = CHAO - OLHOS;
  vec4 A;
  if (px.y < CHAO) {
    // A parede tem grossura: olha pela abertura da frente e depois pela de trás.
    vec2 q = vec2(x, CHAO - px.y);
    vec2 uv = vec2(px.x / 1080., (BASE - q.y) / ALTO);
    float aberto = textureLod(m0, uv, 0.).r;
    float rebate = .10 + .30 * tudo * exp(-q.y / 420.) + .30 * tudo * texture(m4, uv).r;
    A = luz(pRepouso, rebate * mix(.8, 1., uvDoAlvo().x));
    if (aberto > .002) {
      vec2 dir = vec2(q.x, q.y - OLHOS) / PAREDE;
      float fundo = 1.;
      for (int i = 1; i <= 20; i++) {
        vec2 p = q + dir * 70. * float(i) / 20.;
        fundo = min(fundo, textureLod(m0, vec2((p.x + 540.) / 1080., (BASE - p.y) / ALTO), 0.).r);
      }
      vec4 fora = luz(mix(partes, pFogo, .45), (1.55 + 1.5 * W.a + 1.1 * smoothstep(520., 0., q.y)) * tudo + clarao * 1.5);
      vec4 dentro = luz(pFogo, (.55 + .5 * smoothstep(420., 0., q.y)) * tudo + clarao * .5);
      A = mix(A, mix(dentro, fora, fundo), aberto);
    }
  } else {
    float s = OLHOS / (px.y - horizonte);
    vec3 P = vec3(x * s, 0., PAREDE - PAREDE * s);
    vec3 b = raios(P, 64.) / (1. + pow(max(P.z, 0.) / 640., 2.6)) * (.98 + clarao * .7);
    A = vec4(b, b.x + b.y + b.z) + luz(pRepouso, .07 + .10 * tudo * exp(-P.z / 300.));
    // Chão polido: um espelho macio do número.
    float F = .05 + .5 * pow(1. - clamp(OLHOS / length(vec3(x * s, OLHOS, PAREDE * s)), 0., 1.), 3.);
    float t = P.z / PAREDE;
    A += luz(partes, furo(vec2(P.x + x * t, (px.y - horizonte) * t), 6. + P.z * .09) * F * 1.1 * tudo);
  }
  // A poeira no ar pega a luz no caminho.
  vec3 ro = vec3(0., OLHOS, PAREDE), rd = vec3(x, horizonte - px.y, -PAREDE), poeira = vec3(0.);
  float fim = px.y < CHAO ? 1. : OLHOS / (px.y - horizonte), j = sorteio(gl_FragCoord.xy);
  const int PASSOS = 11;
  for (int i = 0; i < PASSOS; i++) {
    vec3 P = ro + rd * mix(.30, fim, (float(i) + j) / float(PASSOS));
    if (P.z >= 2.) poeira += raios(P, 170.) / (1. + P.z / 520.);
  }
  poeira *= .26 / float(PASSOS) * (1. + clarao);
  A += vec4(poeira, poeira.x + poeira.y + poeira.z);
  saida = vec4(revelar(A * mix(1., .2, smoothstep(1170., 1350., px.y))), 1.);
}`)

  const palavra = resumo.total === 1 ? 'contribuição' : 'contribuições'
  const estiloDaPalavra = { familia: 'larga', espaco: -0.02, quadradinhos: true } as const
  const tamanho = caber(palavra, LARGURA_UTIL, estiloDaPalavra, 118)
  const rotulo = letras.texto(palavra, { ...estiloDaPalavra, tamanho })
  const [conta, resultado] = compararComSom(resumo.total)
  const daConta: Estilo = { familia: 'texto', tamanho: 50, peso: 560, espaco: -0.004, entrelinha: 1.2 }
  const linhasDaConta = quebrar(semQuebra(`no GitHub em ${ano.ano}. ${conta}`), LARGURA_UTIL, daConta)
  const rotuloDaConta = letras.texto(linhasDaConta, daConta)
  const doResultado = { familia: 'texto', peso: 700, espaco: -0.008 } as const
  const alturaDoResultado = caber(resultado, LARGURA_UTIL, doResultado, 66)
  const rotuloDoResultado = letras.texto(resultado, { ...doResultado, tamanho: alturaDoResultado })

  const CHEGADA = BATIDA * 4
  let pintado = ''

  return {
    desenhar(t) {
      const k = trecho(t, 0, CHEGADA)
      const contados = t >= CHEGADA ? resumo.total : resumo.total * (0.02 + 0.98 * (1 - (1 - k) ** 2.6) * misturar(0.9, 1, k))
      const mostrado = Math.min(resumo.total, Math.max(1, Math.round(contados)))
      const assentou = mola(t - CHEGADA + 0.06, 15, 0.72)
      const chave = `${mostrado}:${assentou.toFixed(4)}`
      if (chave !== pintado) {
        numero.pintar(mostrado, assentou)
        desfocar.refazer()
        pintado = chave
      }

      const clarao = pancada(t - CHEGADA, 5.5) + 0.35 * pancada(t, 7)
      const abriu = saidaForte(trecho(t, CHEGADA - BATIDA * 0.25, CHEGADA + BATIDA * 3.2))
      const intensidade = misturar(0.35, 1, (mostrado / resumo.total) ** 0.8) * misturar(0.7, 1, saidaExpressa(trecho(t, 0, 0.4)))
      tecido.desenhar(t * 0.3 + 9, {
        curva: 0.34, escala: 0.7, maciez: 2, corpo: 0.3, esticar: [1.2, 0.7], girar: 0.5, deslocar: [0.3, 1.1],
      })
      const afastadas = misturar(24, 540, abriu) + 16 * Math.sin(t * 1.3)
      const [lampada0, lampada1, lampada2] = porLampada(
        pessoa, [-afastadas, 860, -640], [afastadas * 0.06, 980, -780], [afastadas, 900, -640],
      )
      const [m1, m2, m3, m4] = desfocar.niveis
      gpu.pintar(sala, palco.quadro, {
        ...lampadas, tecido: tecido.textura, m0: numero.molde, m1, m2, m3, m4, lampada0, lampada1, lampada2,
        forca: porLampada(pessoa, intensidade, 1.02 * intensidade, 0.9 * intensidade),
        clarao, semente: Math.floor(t * 24) % 64,
      })
      palco.medirBrilho(0.7)

      const como = { cor: pessoa.branco, sombra: 0.75, corDaSombra: pessoa.fundo, deslocarSombra: [0, 4] as [number, number] }
      const subir = (rotulo: Rotulo, x: number, y: number, altura: number, inicio: number) => {
        const k = saidaExpressa(trecho(t, inicio, inicio + 0.6))
        if (k <= 0) return
        letras.pintar(rotulo, palco.quadro, x, y + (1 - k) * altura, {
          ...como, corDoQuadradinho: fogo, janela: [0, y - altura * 0.9, 1080, y + altura * 0.3],
        })
      }
      // O que está sendo contado e a comparação aparecem durante a contagem: na chegada só falta ler o resultado.
      subir(rotulo, AREA.esquerda - tamanho * 0.03, LINHAS.palavra, tamanho, BATIDA / 2)
      const b = saida(trecho(t, BATIDA * 1.5, BATIDA * 2.5))
      if (b > 0) letras.pintar(rotuloDaConta, palco.quadro, AREA.esquerda, LINHAS.conta + (1 - b) * 18, { ...como, opacidade: b })
      subir(
        rotuloDoResultado, AREA.esquerda - 2, LINHAS.conta + (linhasDaConta.length - 1) * 60 + 76, alturaDoResultado, CHEGADA + BATIDA / 2,
      )
      palco.revelar(t, 0.3)
    },
  }
}

/** "8 dias" não pode quebrar entre o número e a palavra. */
const semQuebra = (texto: string) => texto.replace(/(\d) /g, '$1\u00a0')

/** Cada algarismo é desenhado uma vez, neste tamanho. */
const GLIFO = { tamanho: 800, largura: 460, altura: 640, base: 612 }
const PONTO = -1, VAZIO = -2

/**
 * O molde do número: onde é branco, a parede está furada. Os dez algarismos moram em uma textura e a placa de vídeo
 * monta o número, então contar custa quase nada. Enquanto conta, todo algarismo ocupa o mesmo espaço; na chegada as
 * colunas se fecham.
 */
function criarNumero(gpu: Gpu, valor: number) {
  const caracteres = [...formatarNumero(valor)], quantos = caracteres.length
  const algarismos = caracteres.filter((c) => c !== '.').length
  const largura = (c: string) => larguraDe(c, { familia: 'estreita', tamanho: 1000 }) / 1000
  const naChegada = caracteres.map(largura)
  const contando = caracteres.map((c) => largura(c === '.' ? '.' : '0'))
  const somar = (l: number[]) => l.reduce((a, b) => a + b, 0) + ESPACO * (l.length - 1)
  const [final, inicial] = [Math.min(LARGURA_UTIL / somar(naChegada), 800), Math.min(LARGURA_UTIL / somar(contando), 752)]

  const montar = gpu.programa('total-numero', `
uniform sampler2D glifos;
// Centro da coluna e o que vai nela: 0 a 9, ${PONTO} é o ponto, ${VAZIO} é vazio.
uniform vec2 colunas[${quantos}];
uniform float tamanho;
out vec4 saida;
const vec2 CELULA = vec2(${GLIFO.largura}., ${GLIFO.altura}.);
void main() {
  float m = 0., escala = tamanho / ${GLIFO.tamanho}.;
  for (int i = 0; i < ${quantos}; i++) {
    vec2 p = gl_FragCoord.xy - vec2(colunas[i].x, ${MOLDE.base}.);
    float qual = colunas[i].y;
    if (qual < -1.5) continue;
    if (qual < 0.) {
      float meio = .061 * tamanho;
      vec2 b = abs(p + vec2(0., meio)) - meio * .52;
      m = max(m, smoothstep(.7, -.7, length(max(b, 0.)) + min(max(b.x, b.y), 0.) - meio * .48));
      continue;
    }
    vec2 g = p / escala + vec2(CELULA.x / 2., ${GLIFO.base}.);
    if (g.x < 1. || g.y < 1. || g.x > CELULA.x - 1. || g.y > CELULA.y - 1.) continue;
    vec2 folha = CELULA * vec2(5., 2.), onde = vec2(mod(qual, 5.), floor(qual / 5. + .01));
    m = max(m, textureGrad(glifos, (onde * CELULA + g) / folha, vec2(1. / escala / folha.x, 0.), vec2(0., 1. / escala / folha.y)).r);
  }
  saida = vec4(m);
}`)
  const glifos = gpu.textura(desenharAlgarismos(), { reducoes: true })
  const molde = gpu.alvo(MOLDE.largura, MOLDE.altura, { formato: 'rgba8', reducoes: true })

  return {
    molde,
    pintar(mostrado: number, assentou: number) {
      const tamanho = misturar(inicial, final, assentou)
      const larguras = naChegada.map((l, i) => misturar(contando[i], l, assentou))
      const texto = String(mostrado).padStart(algarismos, ' '), visiveis = texto.trim().length
      let x = MOLDE.largura / 2 - (somar(larguras) * tamanho) / 2, n = 0
      const colunas = caracteres.flatMap((c, i) => {
        const centro = x + (larguras[i] * tamanho) / 2
        x += (larguras[i] + ESPACO) * tamanho
        if (c === '.') return [centro, visiveis > algarismos - n ? PONTO : VAZIO]
        const algarismo = texto[n++]
        return [centro, algarismo === ' ' ? VAZIO : Number(algarismo)]
      })
      gpu.pintar(montar, molde, { glifos, colunas, tamanho })
    },
  }
}

function desenharAlgarismos(): HTMLCanvasElement {
  const tela = document.createElement('canvas')
  tela.width = GLIFO.largura * 5
  tela.height = GLIFO.altura * 2
  const ctx = tela.getContext('2d')!
  ctx.fillRect(0, 0, tela.width, tela.height)
  ctx.fillStyle = '#fff'
  ctx.font = fonte('estreita', GLIFO.tamanho)
  ctx.textAlign = 'center'
  for (let d = 0; d < 10; d++) ctx.fillText(String(d), ((d % 5) + 0.5) * GLIFO.largura, Math.floor(d / 5) * GLIFO.altura + GLIFO.base)
  return tela
}

/** Quatro versões do molde, cada vez mais desfocadas. */
function criarDesfoques(gpu: Gpu, molde: Textura) {
  const borrar = gpu.programa('total-desfoque', `
uniform sampler2D fonte;
uniform vec2 direcaoDoBorrao;
uniform float raio;
out vec4 saida;
void main() {
  float soma = 0., pesos = 0.;
  for (int i = -12; i <= 12; i++) {
    float x = float(i) * .25 * raio, peso = exp(-x * x / (2. * raio * raio));
    soma += texture(fonte, uvDoAlvo() + direcaoDoBorrao * x / uAlvo).r * peso;
    pesos += peso;
  }
  saida = vec4(soma / pesos);
}`)
  const passos = [[540, 340, 2.4], [270, 170, 2.5], [135, 85, 2.6], [135, 85, 6]].map(([largura, altura, raio]) => ({
    raio, rascunho: gpu.alvo(largura, altura, { formato: 'rgba8' }), pronto: gpu.alvo(largura, altura, { formato: 'rgba8' }),
  }))
  return {
    niveis: passos.map((p) => p.pronto) as [Alvo, Alvo, Alvo, Alvo],
    refazer() {
      let de: Textura = molde
      for (const { raio, rascunho, pronto } of passos) {
        gpu.pintar(borrar, rascunho, { fonte: de, direcaoDoBorrao: [1, 0], raio })
        gpu.pintar(borrar, pronto, { fonte: rascunho, direcaoDoBorrao: [0, 1], raio })
        de = pronto
      }
    },
  }
}
