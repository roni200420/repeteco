import { FAIXAS } from '@/dominio/faixas'
import { LARGA, caber, type Rotulo } from '../motor/letras'
import { LAMPADAS, papeis } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { BATIDA, SEMICOLCHEIA, mola, pancada, saidaExpressa, trecho } from '../tempo'
import type { CriarCena } from './cena'

/** A foto ocupa a tela de um lado a outro, entre estas alturas. Os nomes ficam embaixo, na mesma linha de base. */
const FOTO = { topo: 400, base: 1184, corte: 0.06 }
const LINHA_DE_BASE = 1604
/** Coluna mais estreita que isto não tem lugar para o nome, nem em pé. */
const MENOR_COLUNA = 104
const ESTREITA = { familia: 'estreita', espaco: -0.012 } as const

/**
 * Uma mesa de luz branca, a foto da pessoa e um vidro colorido por linguagem em cima dela. Cada vidro tem a largura da
 * fatia dele e a cor de uma das lâmpadas, e entorta a foto do seu jeito: o rosto continua inteiro, feito das três cores.
 */
export const genero: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, lampadas, tecido, foto } = palco
  const maiores = ano.linguagens.filter((l) => l.fatia >= 0.04).slice(0, 3)
  const linguagens = maiores.length > 0 ? maiores : ano.linguagens.slice(0, 1)
  const n = linguagens.length
  const larguras = repartir(linguagens.map((l) => l.fatia))
  const divisas = larguras.reduce((x, largura) => [...x, x[x.length - 1] + largura], [0])

  const mesa = gpu.programa('genero', `${LAMPADAS}
uniform sampler2D foto, tecido;
uniform vec2 divisas;
uniform vec3 batidas;
uniform float zoom, reflexo;
out vec4 saida;
const float TOPO = ${FOTO.topo}., BASE = ${FOTO.base}.;
float claro(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
void main() {
  vec2 px = noPalco();
  float real = 1080. / uAlvo.x;
  vec4 w = texture(tecido, uvDoAlvo());
  // Em que vidro o pixel está, e a distância até a emenda mais próxima.
  float d1 = px.x - divisas.x, d2 = px.x - divisas.y;
  vec3 qual = d1 < 0. ? vec3(1., 0., 0.) : d2 < 0. ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
  vec3 partes = pFogo * qual.x + pBrasa * qual.y + pRepouso * qual.z;
  float emenda = min(abs(d1), abs(d2)), batida = dot(batidas, qual);

  // A foto não tem hora do dia: escura ou clara, o tom médio dela cai sempre no meio da escala.
  float beira = exp(-emenda / 16.), lado = abs(d1) < abs(d2) ? sign(d1) : sign(d2);
  vec2 p = vec2(px.x - 540. + dot(qual, vec3(0., -112., -190.)) + lado * beira * 34., px.y - (TOPO + BASE) * .5);
  vec2 uv = p / (1080. * (zoom + dot(qual, vec3(0., .07, .03)))) + vec2(.5, ${(FOTO.corte + (FOTO.base - FOTO.topo) / 2160).toFixed(4)});
  float medio = sqrt(claro(textureLod(foto, vec2(.5), 9.).rgb)), tom = sqrt(claro(texture(foto, uv).rgb));
  tom = tom / (tom + max(medio, .16));
  float d = .10 + 3.0 * tom * tom * (1. + batida * .35);

  // Embaixo da foto o vidro só tem luz: forte onde ela sai, pura no resto.
  float desce = px.y - BASE, x = (px.x - 540.) / 540.;
  float campo = 1.02 + .55 * exp(-max(desce, 0.) / 46.) + .12 * min(w.a, 2.4) - .05 * x * x + batida * .5;
  d = mix(d, campo, smoothstep(-real, real, desce));
  vec3 cor = revelar(luz(partes, d));
  // Os cantos do vidro pegam luz; a emenda entre dois é um fio claro com uma sombra fina do lado.
  cor *= 1. - .30 * exp(-emenda / 9.) * step(3., emenda);
  cor = mix(cor, cBranco, .85 * smoothstep(3.4 + real, 3.4 - real, emenda));
  cor += cBranco * .07 * smoothstep(120., 0., abs(px.x * .9 + px.y * .45 - reflexo)) * (1. - smoothstep(-40., 0., desce));

  // A mesa: branca, com a cor dos vidros vazando pela borda de cima.
  float sobe = TOPO - px.y;
  vec3 mesa = cBranco * (1. - .10 * smoothstep(100., 900., length((px - vec2(420., 300.)) * vec2(.7, 1.))));
  float s1 = smoothstep(-70., 70., d1), s2 = smoothstep(-70., 70., d2);
  vec3 vaza = mix(mix(corDaLuz(pFogo), corDaLuz(pBrasa), s1), corDaLuz(pRepouso), s2);
  mesa = mix(mesa, vaza, .5 * exp(-max(sobe, 0.) / 34.));
  cor = mix(cor, mesa, smoothstep(-real, real, sobe));
  saida = vec4(cor, 1.);
}`)

  const { repouso, fogo, brasa } = papeis(pessoa)
  let maior = Infinity, maiorEmPe = 92
  const rotulos = linguagens.map(({ nome, fatia }, i) => {
    const tinta = pessoa.lampadas[[fogo, brasa, repouso][i]].claridade > 0.66 ? pessoa.fundo : pessoa.branco
    const porcento = `${Math.max(1, Math.round(fatia * 100))}%`
    const x = i ? divisas[i] + 30 : AREA.esquerda, direita = i === n - 1 ? AREA.direita : divisas[i + 1] - 22
    const linhas = nome.split(' '), cabe = direita - x
    // Coluna estreita: nome e número em pé, numa linha só.
    const emPe = cabe < 165
    if (emPe) {
      const tamanho = maiorEmPe = Math.min(larguras[i] * 0.56, maiorEmPe, caber(`${nome} ${porcento}`, LINHA_DE_BASE - FOTO.base - 50, LARGA))
      const rotulo = letras.texto(`${nome} ${porcento}`, { ...LARGA, tamanho })
      return { tinta, emPe, nome: rotulo, numero: null, doNome: tamanho, doNumero: 0, linhas: 1, x: divisas[i] + larguras[i] / 2 + tamanho * 0.357 }
    }
    // Nome comprido em coluna apertada fica maior na letra condensada.
    const tamanhoEm = (letra: typeof LARGA | typeof ESTREITA) => Math.min(104, ...linhas.map((l) => caber(l, cabe, letra)))
    const letra = tamanhoEm(LARGA) < 60 ? ESTREITA : LARGA, doNome = tamanhoEm(letra)
    const alto = LINHA_DE_BASE - FOTO.base - 58 - doNome * (0.86 + (linhas.length - 1) * 0.94)
    // Uma fatia menor nunca tem o número maior que o da fatia ao lado.
    const doNumero = (maior = Math.min(maior * 0.94, caber(porcento, cabe, ESTREITA), alto / 0.715))
    return {
      tinta, emPe, doNome, doNumero, linhas: linhas.length, x,
      nome: letras.texto(linhas, { ...letra, tamanho: doNome, entrelinha: 0.94 }),
      numero: letras.texto(porcento, { ...ESTREITA, tamanho: doNumero }),
    }
  })
  const titulo = letras.texto(FAIXAS.genero, { ...LARGA, tamanho: caber(FAIXAS.genero, LARGURA_UTIL, LARGA) })

  return {
    desenhar(t) {
      // O primeiro vidro cobre a mesa toda; os outros entram pela direita e tomam a parte deles.
      const entra = [0, 1, 2].map((i) => (i === 0 ? 1 : mola(t - BATIDA * (i + 1) + 0.06, 9.5, 0.7)))
      // Parada em 1080 ela já apareceria, como um fio claro na borda.
      const b2 = n > 2 && entra[2] > 0 ? 1080 + (divisas[2] - 1080) * entra[2] : 2000
      const b1 = n > 1 && entra[1] > 0 ? 1080 + (divisas[1] + (n > 2 ? (1080 - divisas[2]) * (1 - entra[2]) : 0) - 1080) * entra[1] : 2000
      tecido.desenhar(t * 0.3 + 21, {
        curva: 0.36, escala: 0.62, maciez: 3.2, corpo: 0.2, esticar: [0.6, 1.4], girar: 0.3, deslocar: [1.3, 2.6],
      })
      const pulso = pancada(t % BATIDA, 7) * 0.12
      gpu.pintar(mesa, palco.quadro, {
        ...lampadas, foto, tecido: tecido.textura, divisas: [b1, b2],
        batidas: [0, 1, 2].map((i) => pancada(t - (i ? BATIDA * (i + 1) : 0), 5) * (i ? 0.9 : 0.4) + pancada(t - BATIDA * 4, 4) * 0.5 + pulso),
        zoom: 1.02 + 0.10 * (1 - saidaExpressa(trecho(t, 0, 1.4))) + t * 0.006,
        reflexo: -300 + 1900 * trecho(t, BATIDA * 4 - 0.1, BATIDA * 6),
      })
      palco.medirBrilho(1.1)

      const k = saidaExpressa(trecho(t, 0, 0.6))
      if (k > 0) {
        letras.pintar(titulo, palco.quadro, AREA.esquerda - 5, 354 + (1 - k) * 110, {
          cor: pessoa.fundo, corDoQuadradinho: pessoa.lampadas[brasa].cor, janela: [0, 0, 1080, FOTO.topo - 6],
        })
      }
      const divisa = [0, b1, b2, 1080]
      rotulos.forEach((r, i) => {
        const inicio = i ? BATIDA * (i + 1) + 0.03 : SEMICOLCHEIA
        const empurra = i ? divisa[i] - divisas[i] : 0
        // A letra sobe de dentro da própria linha, e a emenda do vidro ao lado passa por cima dela.
        const subir = (rotulo: Rotulo, y: number, tamanho: number, perna: number, atraso: number) => {
          const k = saidaExpressa(trecho(t, inicio + atraso, inicio + atraso + 0.65))
          if (k <= 0) return
          letras.pintar(rotulo, palco.quadro, r.x + empurra - (rotulo === r.nome ? tamanho * 0.03 : tamanho * 0.02), y + (1 - k) * tamanho, {
            cor: r.tinta, janela: [divisa[i], y - tamanho * (0.9 + (rotulo === r.nome ? (r.linhas - 1) * 0.94 : 0)), divisa[i + 1] ?? 1080, y + tamanho * perna],
          })
        }
        if (r.emPe) {
          const k = saidaExpressa(trecho(t, inicio, inicio + 0.65))
          if (k > 0) {
            letras.pintar(r.nome, palco.quadro, r.x + empurra, LINHA_DE_BASE + (1 - k) * r.nome.largura, {
              cor: r.tinta, girar: -Math.PI / 2, janela: [divisa[i], FOTO.base, 1080, LINHA_DE_BASE + 4],
            })
          }
          return
        }
        const primeiraLinha = LINHA_DE_BASE - (r.linhas - 1) * r.doNome * 0.94
        if (r.numero) subir(r.numero, primeiraLinha - r.doNome * 0.72 - 40, r.doNumero, 0.03, 0)
        subir(r.nome, primeiraLinha, r.doNome, 0.26 + (r.linhas - 1) * 0.94, SEMICOLCHEIA / 2)
      })
      palco.revelar(t, 0.12)
    },
  }
}

/** Reparte a largura da tela pelas fatias, sem deixar nenhuma coluna fina demais para o nome. */
function repartir(fatias: number[]): number[] {
  const soma = fatias.reduce((a, b) => a + b, 0)
  const cruas = fatias.map((f) => Math.max(MENOR_COLUNA, (1080 * f) / soma))
  const sobra = cruas.reduce((a, b) => a + b, 0) - 1080
  // Quem paga pela coluna alargada é a maior.
  return cruas.map((c, i) => (i === 0 ? c - sobra : c))
}
