import { diaDaSemana, indiceDaData, mesDaData, porExtenso } from '@/dominio/calendario'
import type { Sequencia } from '@/dominio/tipos'
import type { Rgb } from '../motor/cor'
import type { Gpu } from '../motor/gpu'
import { LARGA, caber, type Rotulo } from '../motor/letras'
import { LAMPADAS, papeis } from '../motor/luz'
import { LARGURA_UTIL, type Palco } from '../motor/palco'
import { lerPartitura } from '../motor/partitura'
import { BATIDA, COMPASSO, SEMICOLCHEIA, degrau, limitar, misturar, mola, pancada, saidaExpressa, trecho } from '../tempo'
import type { CriarCena } from './cena'

/** O vão de uma folha vai de -1 a 1. A câmera começa e para a estas distâncias da primeira folha e da foto. */
const FOCO = 1100, COMECO = 3.1, PARADA = 3.84
/** Metade da foto, e quanto ela fica atrás da última folha. */
const FOTO = 0.84, FOLGA = 0.18
/** Quanto o corredor torce a cada unidade, em radianos. */
const TORCAO = 0.105
/** Em mais ou menos quanto de corredor a cor passa pelas três lâmpadas e volta. */
const VOLTA = 4.8
/** Alturas no palco: o centro da foto e as linhas de base. */
const CENTRO = 1034, NUMERO = 690, PALAVRA = 1478, PERIODO = 1580

/** O arpejo toca a cada batida e meia. A quinta nota é a chegada. */
const ENTRE_NOTAS = 1.5 * BATIDA, NOTAS = [0, 1, 2, 3].map((n) => n * ENTRE_NOTAS), CHEGADA = 4 * ENTRE_NOTAS
/** As palmas que chamam a próxima cena, uma por semicolcheia a partir da chegada. É o ROLO de musica/gravacao.ts. */
const PALMAS = [0.3, 0, 0.4, 0, 0.5, 0.45, 0.65, 0.8]

const ESTREITA = { familia: 'estreita', espaco: -0.012, tamanho: 610 } as const
const DATAS = { familia: 'texto', peso: 600 } as const

/**
 * Um corredor com uma folha para cada dia seguido. O vão de cada uma é um quadradinho de contribuição, e a luz mora na
 * beira do corte: dia cheio brilha mais e mais longe. As folhas acendem enquanto o número conta, a câmera corre atrás da
 * luz, e o corredor torce até a foto, que é o último quadradinho. Depois as palmas carregam a luz até a próxima cena.
 */
export const repeat: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, resumo } = palco
  const sequencia = resumo.sequencia!, total = sequencia.dias
  const passo = 1.05 * (3 / total) ** 0.4
  const lugarDaFoto = (total - 1) * passo + FOLGA
  const quando = horaDeCadaDia(total)
  // A volta das cores tem sempre um múltiplo de quatro folhas. Assim cada lâmpada tem uma folha só dela, mesmo em três dias.
  const volta = 4 * passo * Math.max(1, Math.round(VOLTA / (4 * passo)))
  const viagem = criarViagem(lugarDaFoto, volta)
  const torcao = torcer(lugarDaFoto)
  const corredor = programaDoCorredor(gpu, total, passo)
  const papel = papeis(pessoa)

  const primeiro = indiceDaData(ano.ano, sequencia.inicio) + diaDaSemana(`${ano.ano}-01-01`)
  const niveis = lerPartitura(ano).niveis.slice(primeiro, primeiro + total).map((n) => n ** 0.6)
  // Linha 0: quanto de cada lâmpada a folha tem, e até onde a luz dela vai. Linha 1: o giro e o desvio da folha.
  const dados = new Float32Array(total * 2 * 4), doAr = new Float32Array(total * 4)
  const folhas = gpu.textura({ largura: total, altura: 2, dados }, { formato: 'rgba16f', suave: false })
  const ar = gpu.textura({ largura: total, altura: 1, dados: doAr }, { formato: 'rgba16f' })

  function acender(t: number, torce: number) {
    const lugar = viagem.lugar(t), atraso = viagem.atraso(t), veloz = viagem.velocidade(t), soma = [0, 0, 0]
    const perto = Math.max(1.2, -lugar), fim = lugarDaFoto - lugar
    // Na corrida o clarão de cada dia apaga mais depressa, senão trinta deles viram uma faixa chapada.
    const apaga = 7 + veloz * 1.1, cheia = 1 - 0.35 * limitar(veloz / 24)
    dados.fill(0)
    for (let k = 0, n = 0; k < total; k++, n += 4) {
      const daCamera = k * passo - lugar, daFoto = lugarDaFoto - k * passo, acesaHa = t - quando[k]
      // A carga das palmas sai da foto e chega às folhas da frente um instante depois.
      const passa = onda(t, daCamera, perto, fim) + resposta(t, daFoto), carga = carregar(t - daFoto * 0.045)
      // Metade da volta é fogo, metade é brasa, e entre as duas fica a lâmpada da sala.
      const cor = Math.cos((2 * Math.PI * (daFoto - FOLGA - atraso)) / volta) + 0.2
      const quanto = acesaHa < 0 ? 0 : degrau(0.05, 0.7, Math.abs(cor))
      // Entre uma cor e outra a luz baixa: sem esse escuro o corredor inteiro brilharia igual.
      const faixa = misturar(0.4, 1.2, Math.abs(quanto - 0.4) / 0.6)
      // Todo dia acende num clarão, menos o primeiro, que já abre a cena aceso.
      const clarao = k ? 1.4 * pancada(acesaHa, apaga) : 0
      const forca = acesaHa < 0
        ? 0.1 + 0.9 * passa
        : (0.5 + 0.75 * niveis[k]) * faixa * (cheia + clarao + 0.5 * passa + 0.9 * carga)
      dados[n + papel.repouso] = (1 - quanto) * forca
      dados[n + (cor > 0 ? papel.fogo : papel.brasa)] = quanto * forca
      dados[n + 3] = (0.45 + 0.85 * niveis[k]) * (1 + 0.9 * carga)
      const nevoa = daCamera > 0 ? 0.014 * passo * Math.exp(-daCamera * 0.1) : 0
      for (let i = 0; i < 3; i++) doAr[n + i] = soma[i] += dados[n + i] * nevoa
      // Ninguém pendura cinquenta folhas no prumo.
      const g = k * 3.883, giro = torce * daFoto + 0.01 * Math.sin(g * 5)
      dados.set([Math.cos(giro), Math.sin(giro), 0.014 * Math.cos(g), 0.014 * Math.sin(g * 3)], total * 4 + n)
    }
    folhas.enviar(dados)
    ar.enviar(doAr)
  }

  const escreverNumero = criarContador(palco, quando)
  const altura = caber('dias no repeat', LARGURA_UTIL, LARGA, 118)
  const palavra = letras.texto('dias no repeat', { ...LARGA, tamanho: altura })
  const datas = periodoPorExtenso(sequencia)
  const periodo = letras.texto(datas, { ...DATAS, tamanho: caber(datas, LARGURA_UTIL, DATAS, 56) })
  // Um dia só não é "dias": na sequência curta a palavra espera o segundo.
  const horaDaPalavra = Math.max(NOTAS[1], quando[1])

  // As letras também estão no escuro: têm um tom da lâmpada da sala, e só ficam brancas quando a contagem chega.
  const naSombra = pessoa.lampadas[papel.repouso].cor.map((c, i) => misturar(c, pessoa.branco[i], 0.4))
  const corDasLetras = (t: number) => {
    const claro = misturar(0.25 + 0.5 * degrau(0.4, 1.8, t), 1, saidaExpressa(trecho(t, CHEGADA - 0.03, CHEGADA + 0.2)))
    return naSombra.map((c, i) => misturar(c, pessoa.branco[i], claro)) as Rgb
  }
  /** Cada linha sobe de dentro dela mesma. */
  function subir(t: number, rotulo: Rotulo, y: number, alto: number, desde: number) {
    const k = saidaExpressa(trecho(t, desde, desde + 0.75))
    if (k <= 0) return
    letras.pintar(rotulo, palco.quadro, 540 - rotulo.largura / 2, y + (1 - k) * alto * 1.04, {
      cor: corDasLetras(t), corDoQuadradinho: palco.fogo, corDaSombra: pessoa.fundo, sombra: 1.1 * k,
      janela: [0, y - alto * 0.9, 1080, y + alto * 0.3],
    })
  }

  return {
    desenhar(t) {
      const lugar = viagem.lugar(t), fim = lugarDaFoto - lugar, velocidade = viagem.velocidade(t), carga = carregar(t)
      // Na chegada o corredor dá um tranco, como uma engrenagem, e depois vai se enroscando até a próxima cena.
      const torce = torcao * (1 + 0.25 * mola(t - CHEGADA, 15, 0.3) + 0.6 * trecho(t, CHEGADA, 2 * COMPASSO) ** 2.5)
      acender(t, torce)

      const falta = 1 - degrau(0, CHEGADA - 0.1, t)
      const x = -0.1 * falta + 0.012 * Math.sin(t * 1.7), y = 0.1 - 0.12 * falta + 0.01 * Math.sin(t * 1.3 + 1)
      const chegou = saidaExpressa(trecho(t, CHEGADA, CHEGADA + 0.3))
      gpu.pintar(corredor, palco.quadro, {
        ...palco.lampadas, folhas, ar, foto: palco.foto,
        olho: [x, y], primeira: -lugar, fim, torcao: torce, carga,
        // O ponto de fuga anda para a foto ficar parada na tela.
        fuga: [540 + (x * FOCO) / fim, CENTRO + (y * FOCO) / fim],
        // Menos borrão do que uma câmera faria: com o certo, os dias somem no meio da corrida.
        rastro: Math.max(1e-3, Math.min(velocidade / 140, 1.2 * passo)),
        borrado: Math.max(0, velocidade / 30 - 0.9 * passo) * 0.36,
        // O foco está perto enquanto conta, e pousa na foto junto com o número.
        nitido: misturar(6, fim, degrau(CHEGADA - 0.6, CHEGADA, t)),
        letreiro: degrau(horaDaPalavra - 0.1, horaDaPalavra + 0.6, t),
        naFoto: misturar(0.2 + 0.2 * degrau(2, CHEGADA, t), 1, chegou) + 0.35 * pancada(t - CHEGADA, 6),
      })
      palco.medirBrilho(0.7)

      escreverNumero(t, corDasLetras(t))
      subir(t, palavra, PALAVRA, altura, horaDaPalavra)
      subir(t, periodo, PERIODO, 62, NOTAS[3])
      palco.revelar(t, misturar(0.2, 0.42, carga))
    },
  }
}

/** "De 10 de outubro a 4 de dezembro", "De 22 a 30 de julho", "Desde 2 de outubro, e contando". */
function periodoPorExtenso({ inicio, fim, emAndamento }: Sequencia): string {
  if (emAndamento) return `Desde ${porExtenso(inicio)}, e contando`
  const comeco = mesDaData(inicio) === mesDaData(fim) ? porExtenso(inicio).split(' ')[0] : porExtenso(inicio)
  return `De ${comeco} a ${porExtenso(fim)}`
}

/** Cada nota manda uma onda de luz da folha mais perto até a foto, onde ela chega na nota seguinte. Na tela, encolhe por igual. */
function onda(t: number, daCamera: number, perto: number, fim: number): number {
  if (daCamera <= 0) return 0
  let soma = 0
  for (const nota of NOTAS) {
    const u = (t - nota) / ENTRE_NOTAS
    if (u < 0 || u > 1.6) continue
    const frente = perto * (fim / perto) ** u, longe = Math.log(daCamera / frente) / 0.13
    soma += Math.exp(-longe * longe) * Math.min(1, 1.6 - u)
  }
  return soma
}

/** Na chegada é a foto que responde: uma onda sai dela para a câmera, e outra uma batida depois. */
function resposta(t: number, daFoto: number): number {
  let soma = 0
  for (const hora of [CHEGADA, CHEGADA + BATIDA]) {
    const longe = (daFoto - 20 * (t - hora)) / 0.9
    if (t >= hora) soma += Math.exp(-longe * longe)
  }
  return soma
}

/** Quanto as palmas já carregaram a luz, de 0 a 1. Cada uma sobe um degrau e nenhuma desce: aqui nada pisca. */
function carregar(t: number): number {
  let soma = 0, tudo = 0
  PALMAS.forEach((forca, i) => {
    const hora = CHEGADA + i * SEMICOLCHEIA
    soma += forca * saidaExpressa(trecho(t, hora, hora + 0.35))
    tudo += forca
  })
  return soma / tudo
}

/** Ajusta a torção para a primeira folha abrir a cena inclinada, seja qual for o comprimento do corredor. */
function torcer(comprimento: number): number {
  const QUARTO = Math.PI / 2, giro = TORCAO * comprimento, voltas = Math.floor(giro / QUARTO) * QUARTO
  return (voltas + limitar(giro - voltas, 0.3, 0.55)) / comprimento
}

const ACELERA = 2.5, FREIA = 0.2, SUBIDA = ACELERA / 2.5
/** Quanto do caminho já ficou para trás, de 0 a 1: cada vez mais rápido, e um freio curto na chegada. */
function andar(t: number): number {
  const feito = t < ACELERA ? SUBIDA * (Math.max(0, t) / ACELERA) ** 2.5 : SUBIDA + FREIA * (1 - Math.exp((ACELERA - t) / FREIA))
  return feito / (SUBIDA + FREIA)
}
/** A derivada de `andar`. */
const ritmo = (t: number) => (t < ACELERA ? (Math.max(0, t) / ACELERA) ** 1.5 : Math.exp((ACELERA - t) / FREIA)) / (SUBIDA + FREIA)
/** O contrário de `andar`, com o caminho inteiro feito na chegada. */
function horaDe(parte: number): number {
  const feito = parte * andar(CHEGADA) * (SUBIDA + FREIA)
  return feito <= SUBIDA ? ACELERA * (feito / SUBIDA) ** 0.4 : ACELERA - FREIA * Math.log(1 - (feito - SUBIDA) / FREIA)
}

/**
 * Quando cada dia acende. Sequência curta divide o tempo por igual e cai nas notas do arpejo. Sequência longa acelera, e
 * os últimos dias voltam a chegar um a um. Onde há espaço, o dia espera a semicolcheia mais próxima.
 */
function horaDeCadaDia(total: number): number[] {
  const longa = degrau(Math.log(5), Math.log(40), Math.log(total))
  const cru = Array.from({ length: total }, (_, i) => misturar((CHEGADA * i) / (total - 1), horaDe(i / (total - 1)), longa))
  return cru.map((t, i) => {
    if (i === total - 1) return CHEGADA
    const vao = Math.min(i > 0 ? t - cru[i - 1] : Infinity, cru[i + 1] - t)
    const grade = Math.round(t / SEMICOLCHEIA) * SEMICOLCHEIA
    return misturar(t, grade, limitar((vao / SEMICOLCHEIA - 1) / 0.3))
  })
}

/** Onde a câmera está, a que velocidade, e quanto a cor fica para trás dela. */
function criarViagem(lugarDaFoto: number, volta: number) {
  const caminho = lugarDaFoto - PARADA + COMECO
  // Um passo atrás da luz, e nunca parada de todo.
  const ATRAS = 0.12, DERIVA = 0.05
  const lugar = (t: number) => -COMECO + caminho * andar(t - ATRAS) + DERIVA * t
  const velocidade = (t: number) => caminho * ritmo(t - ATRAS) + DERIVA

  // Em 358 dias a câmera passa por sete voltas de cor num segundo, e vermelho piscando nesse ritmo faz mal a quem tem
  // epilepsia. Acima de uma volta por nota, as cores acompanham a câmera em vez de ficar presas às folhas.
  const QUADRO = 1 / 60, tabela = new Float32Array(Math.ceil(CHEGADA / QUADRO) + 2)
  for (let i = tabela.length - 2; i >= 0; i--) {
    tabela[i] = tabela[i + 1] + Math.max(0, velocidade(i * QUADRO) - volta / ENTRE_NOTAS) * QUADRO
  }
  // A cena abre só com a lâmpada da sala, que é onde a volta está a 0,27 ou 0,73. As outras cores entram com a contagem.
  const fase = ((lugarDaFoto - FOLGA - tabela[0]) / volta) % 1, desvio = (fase - (fase < 0.5 ? 0.27 : 0.73)) * volta
  const atraso = (t: number) => {
    const x = limitar(t / QUADRO, 0, tabela.length - 1.001), i = Math.floor(x)
    return misturar(tabela[i], tabela[i + 1], x - i) + desvio * (1 - degrau(0, 2.2, t))
  }
  return { lugar, velocidade, atraso }
}

/** O número como um contador mecânico: o algarismo novo termina de subir na hora em que o dia acende. */
function criarContador(palco: Palco, quando: number[]) {
  const { letras, pessoa } = palco, { tamanho, espaco } = ESTREITA
  const algarismos = Array.from({ length: 10 }, (_, d) => letras.texto(String(d), ESTREITA))
  const vao = espaco * tamanho, coluna = algarismos[0].largura + vao, base = NUMERO + tamanho * 0.02

  /** O centro de cada algarismo: em colunas iguais enquanto conta, e juntos como a fonte manda depois da chegada. */
  const lugares = (texto: string, juntos: number) => {
    const larguras = Array.from(texto, (d) => algarismos[Number(d)].largura)
    let x = 540 - (larguras.reduce((a, b) => a + b, 0) + vao * (texto.length - 1)) / 2
    return larguras.map((largura, i) => {
      const certo = x + largura / 2
      x += largura + vao
      return misturar(540 + (i - (texto.length - 1) / 2) * coluna, certo, juntos)
    })
  }
  return (t: number, cor: Rgb) => {
    let conta = 1
    while (conta < quando.length && quando[conta] <= t) conta++
    const hora = quando[conta] ?? Infinity, dura = Math.min(0.24, (hora - quando[conta - 1]) * 0.8)
    // Em menos de um quadro e meio ninguém vê o giro: o algarismo troca seco.
    const giro = hora < Infinity && dura > 0.045 ? trecho(t, hora - dura, hora) ** 2.4 : 0
    const surge = saidaExpressa(trecho(t, 0, 0.5)), juntos = saidaExpressa(trecho(t, CHEGADA, CHEGADA + 0.5))
    const agora = String(conta), depois = giro > 0 ? String(conta + 1) : agora
    const de = lugares(agora, juntos), para = lugares(depois, juntos)

    const pecas: { rotulo: Rotulo; x: number; y: number; sombra: number }[] = []
    // `falta` é a distância até o lugar, em alturas de número. Só faz sombra quem está parado.
    const por = (algarismo: string, x: number, falta: number, sombra: number) => {
      const rotulo = algarismos[Number(algarismo)]
      pecas.push({ rotulo, x: x - rotulo.largura / 2, y: NUMERO + falta * tamanho * 0.8, sombra })
    }
    for (let i = 0; i < depois.length; i++) {
      const j = i - (depois.length - agora.length), x = misturar(de[j] ?? para[i], para[i], giro)
      if (agora[j] === depois[i]) por(depois[i], x, 1 - surge, surge)
      else {
        if (j >= 0) por(agora[j], x, 1 - surge - giro, limitar(1 - 5 * giro) * surge)
        por(depois[i], x, 1 - giro, limitar(5 * giro - 4))
      }
    }
    // Primeiro todas as sombras, numa janela sem largura: a de um algarismo não pode cair no vizinho.
    for (const { rotulo, x, y, sombra } of pecas) {
      if (sombra <= 0) continue
      letras.pintar(rotulo, palco.quadro, x, y, {
        cor, corDaSombra: pessoa.fundo, sombra: 0.9 * sombra, deslocarSombra: [0, 0], janela: [1, 0, 0, base],
      })
    }
    for (const { rotulo, x, y } of pecas) {
      letras.pintar(rotulo, palco.quadro, x, y, { cor, janela: [0, NUMERO - tamanho * 0.735, 1080, base] })
    }
  }
}

function programaDoCorredor(gpu: Gpu, total: number, passo: number) {
  return gpu.programa('repeat', `${LAMPADAS}
uniform sampler2D folhas, ar, foto;
uniform vec2 fuga, olho;
uniform float torcao, primeira, fim, rastro, borrado, nitido, naFoto, carga, letreiro;
out vec4 saida;
const int DIAS = ${total};
const float FOCO = ${FOCO}., PASSO = ${passo.toFixed(5)}, FOTO = ${FOTO}, CANTO = .42;

float caixa(vec2 p, float metade, float raio) {
  vec2 q = abs(p) - (metade - raio);
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - raio;
}
// Até onde o raio vai pelo corredor torcido. O primeiro palpite é o maior círculo que cabe no vão, e cada passo é
// curto o bastante para nunca atravessar a parede.
float alcance(vec2 raio) {
  float a = dot(raio, raio) + 1e-9, b = dot(olho, raio);
  float z = (sqrt(max(b * b - a * (dot(olho, olho) - 1.), 0.)) - b) / a, freio = sqrt(a) + abs(torcao) * 1.24;
  for (int i = 0; i < 7; i++) {
    float g = torcao * (fim - z), c = cos(g), s = sin(g);
    vec2 p = olho + raio * z;
    z -= caixa(vec2(c * p.x - s * p.y, s * p.x + c * p.y), 1., CANTO) / freio;
  }
  return z;
}
// A luz é mais forte dos dois lados da foto, como as barras do sinal de repetição, e se acalma atrás das letras.
float sossego(vec2 px) {
  vec2 d = abs(px - vec2(540., ${CENTRO}.));
  float centro = 1. - smoothstep(.05, .95, d.x / (length(d) + 60.));
  float longe = smoothstep(200., 460., d.y) * (1. - .55 * smoothstep(700., 960., d.y));
  float linhas = smoothstep(1300., 1450., px.y) * (1. - .6 * smoothstep(1590., 1800., px.y));
  float tem = px.y < ${CENTRO}. ? 1. : letreiro;
  return (1. - .74 * centro * longe * tem) * (1. - .42 * linhas * tem);
}
vec4 inteira(vec3 partes) { return vec4(partes, partes.r + partes.g + partes.b); }

void main() {
  vec2 px = noPalco(), raio = (px - fuga) / FOCO;
  float z = min(alcance(raio), fim), ponto = 1080. / uAlvo.x, porPixel = z * z / FOCO;
  // Pixel, foco e movimento borram a mesma coisa: um pedaço do corredor em volta de z, somado de forma exata.
  float meio = .5 * length(vec3(1.1 * ponto * porPixel, 30. * (1. / z - 1. / nitido) * porPixel, borrado));
  meio = min(meio, 5. * PASSO);

  vec4 fio = vec4(0.), cor = vec4(0.);
  float calma = sossego(px), labio = -1e3;
  // Com os limites de meio e de rastro, dezesseis folhas cobrem o pedaço inteiro. O lábio é até onde elas já o esconderam.
  int k0 = max(int(floor((z - primeira - meio - 3. * rastro) / PASSO)) - 1, 0);
  for (int j = 0; j < 16; j++) {
    int k = k0 + j;
    if (k >= DIAS || labio > meio) break;
    float zk = primeira + float(k) * PASSO;
    if (zk < .05) continue;
    vec4 dia = texelFetch(folhas, ivec2(k, 0), 0), jeito = texelFetch(folhas, ivec2(k, 1), 0);
    vec2 p = olho + raio * zk - jeito.zw;
    p = vec2(jeito.x * p.x - jeito.y * p.y, jeito.y * p.x + jeito.x * p.y);
    // Distância até a beira, medida ao longo do corredor: daqui até ali se vê esta folha, se nenhuma antes a escondeu.
    float beira = caixa(p, 1., CANTO) * z;
    if (beira <= labio) continue;

    // Três luzes caem da beira para fora: o fio aceso, a cor em volta dele e o resto, já na cor da sala.
    // A primeira folha não tem outra na frente: a luz dela se abre pela parede inteira.
    float aberto = PASSO * min(.3 * z, 1.1) * dia.a;
    vec3 queda = k == 0 ? vec3(.014 * z, .34, 1.5) : vec3(min(PASSO * .04, .014) * z, .75 * aberto, 2.4 * aberto);
    float de = clamp(labio, -meio, meio), ate = clamp(beira, -meio, meio), limite = min(labio, meio);
    vec3 acesas = queda * (exp(-max(beira - ate, 0.) / queda) - exp(-max(beira - de, 0.) / queda));
    acesas *= 1. - .8 * exp(-max((de + ate) * .5 - labio, 0.) / (.22 * PASSO * min(z, 3.)));
    // O rastro: a beira que passou por aqui continua acesa um pouco, menos onde a folha da frente cobre.
    float passou = exp(-(ate - min(beira, meio)) / rastro) - exp(-(meio - min(beira, meio)) / rastro);
    vec3 coberto = exp(-(beira - max(labio, -9.)) / queda) * (exp(-(de - limite) / rastro) - exp(-(meio - limite) / rastro));
    vec3 divide = queda / (queda + rastro);
    divide.x = mix(divide.x, 1., .1);
    vec3 luzes = divide * (acesas + rastro * max(passou - coberto, 0.)) / (2. * meio);

    vec4 L = inteira(dia.rgb), sala = vec4(pRepouso * L.a, L.a);
    fio += L * luzes.x;
    // As palmas enchem a parede inteira com a cor da própria folha.
    cor += L * luzes.y * 1.05 + mix(L, sala, .6 - .45 * carga) * luzes.z * (.32 + .85 * carga);
    labio = beira;
  }
  // Área grande estourada vira giz. Só o fio passa do ponto em que a lâmpada tem a cor dela.
  float teto = .95 + .3 * carga;
  vec4 A = fio * 2.2 * mix(.25, 1., smoothstep(.3, .9, calma)) + cor * teto * (1. - exp(-cor.a / teto)) / max(cor.a, 1e-4);
  A *= calma;

  // O que sobra passa por todos os vãos e chega à foto, com a luz do último dia atrás dela.
  float resta = clamp((meio - max(labio, -meio)) / (2. * meio), 0., 1.);
  vec4 f = vec4(0.);
  if (resta > .002) {
    vec2 p = olho + raio * fim;
    float fora = caixa(p, FOTO, CANTO * FOTO * .8), longe = max(fora, 0.), suave = fim / FOCO * ponto * .6;
    vec4 ultima = inteira(texelFetch(folhas, ivec2(DIAS - 1, 0), 0).rgb);
    A += resta * ultima * (.1 + 2.4 * exp(-longe / .022) + exp(-longe / (.06 + .08 * carga)))
      * (1. - .7 * exp(-max(-caixa(p, 1., CANTO), 0.) / .05));
    // Um aro escuro separa a foto da luz: há foto branca na frente de luz branca.
    A *= 1. - .92 * resta * smoothstep(.03 + suave, .03 - suave, fora);
    float dentro = smoothstep(suave, -suave, fora) * resta;
    if (dentro > 0.) {
      float reducao = log2(float(textureSize(foto, 0).x) * fim / FOCO * ponto / FOTO * .5);
      vec3 c = textureLod(foto, clamp(p / FOTO * .5 + .5, 0., 1.), max(reducao, 0.)).rgb;
      float y = dot(c, vec3(.2126, .7152, .0722));
      f = vec4(c * (1. + .62 * (y - .2) * (1. - y)) * naFoto, 1.) * dentro;
    }
  }
  A += luz(pRepouso, .05) + inteira(texture(ar, vec2(((z - primeira) / PASSO + .5) / float(DIAS), .5)).rgb);
  saida = vec4(revelar(A) * (1. - f.a) + f.rgb, 1.);
}`)
}
