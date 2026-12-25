import { porExtenso } from '@/dominio/calendario'
import { ENDERECO } from '@/dominio/marca'
import { primeiroEUltimo } from '@/dominio/nome'
import { formatarNumero } from '@/dominio/texto'
import { ACRILICO, valoresDoBloco } from '../motor/acrilico'
import { lerPartitura } from '../motor/partitura'
import { LARGA, caber, escrever, estiloDoNome, larguraDe, type Estilo, type Rotulo } from '../motor/letras'
import { LAMPADAS } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { BATIDA, degrau, misturar, pancada, saida, saidaExpressa, saidaForte, trecho } from '../tempo'
import { desenharAssinatura } from './assinatura'
import type { CriarCena } from './cena'

const FOTO = { x: 540, y: 684, metade: 254 }
/** Linhas de base. O conjunto inteiro cabe também no recorte 4:5 do feed, com margem em cima e embaixo. */
const LINHAS = { cabecalho: 368, nome: 1124, login: 1192, numero: 1490, palavra: 1566 }
const ESTREITA = { familia: 'estreita', espaco: -0.012, quadradinhos: true } as const
/** O último acorde da música, no começo do último compasso. */
const ACORDE_FINAL = BATIDA * 8
/** Coluna dos créditos, à direita do número. */
const CREDITOS = { x: 600, largura: 416 }

/**
 * A foto devolve o ano inteiro. Cada dia é um raio em volta dela, em sentido horário a partir de janeiro no topo, e o
 * comprimento é o quanto aquele dia foi tocado. No acorde final o ano toca de novo, numa volta só, e tudo para: o último
 * quadro é a imagem para postar.
 */
export const contracapa: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, resumo, fogo, lampadas, tecido } = palco
  const { niveis, semanas } = lerPartitura(ano)
  const estado = new Float32Array(niveis.length * 4)
  const raios = gpu.textura({ largura: 7, altura: semanas, dados: estado }, { formato: 'rgba16f', suave: false })

  const fundo = gpu.programa('contracapa', `${LAMPADAS}${ACRILICO}
uniform sampler2D tecido, raios;
uniform vec2 centro;
uniform float aceso, clarao;
out vec4 saida;
const float VOLTA = 6.2831853, SEMANAS = ${semanas}.;
vec4 raiosDoAno(vec2 p) {
  float r = length(p);
  vec2 d = p / max(r, 1.);
  float semana = fract(atan(d.x, -d.y) / VOLTA) * SEMANAS;
  float s = max(r - blocoMetade / max(max(abs(d.x), abs(d.y)), .71), 0.);
  int aqui = int(floor(semana)) * 7 + int(clamp(floor((fract(semana) - .06) / .88 * 7.), 0., 6.));
  vec4 soma = vec4(0.);
  for (int j = -6; j <= 6; j++) {
    int k = aqui + j;
    if (k < 0 || k >= ${semanas * 7}) continue;
    vec4 dia = texelFetch(raios, ivec2(k % 7, k / 7), 0);
    if (dia.b <= 0.) continue;
    float eixo = float(k / 7) + .06 + .88 * (float(k % 7) + .5) / 7.;
    float longe = (semana - eixo) * VOLTA / SEMANAS * r;
    float grossura = (.30 + s * .0011) * VOLTA / SEMANAS * .88 / 7. * r + .35;
    float u = s / (640. * dia.g);
    float forca = exp(-longe * longe / (2. * grossura * grossura)) * pow(max(1. - u, 0.), 1.35) * (1. + 1.6 * exp(-s / 46.)) * dia.b;
    // Dia parado é um raio curto e apagado, na cor de repouso: a roda do ano sempre se fecha.
    soma += luz(dia.r > 0. ? mix(pFogo, pBrasa, smoothstep(.86, 1.1, dia.r) * .75 * smoothstep(.15, .7, u)) : pRepouso, forca);
  }
  return soma;
}
void main() {
  vec2 px = noPalco(), q = px - centro;
  vec4 w = texture(tecido, uvDoAlvo());
  vec3 partes = partesDe(w);
  float longe = distanciaACaixa(q, vec2(blocoMetade));
  // A luz respeita as letras: menos dela atrás do texto e do cabeçalho.
  float embaixo = smoothstep(940., 1110., px.y), cabecalho = 1. - .9 * exp(-pow(abs(px.y - ${LINHAS.cabecalho - 18}.) / 62., 4.));
  vec4 A = luz(pRepouso, .10 + .10 * exp(-max(longe, 0.) / 420.) * aceso) + luz(mix(partes, pRepouso, .5), .05 * w.a * aceso);
  // A luz chega ao chão.
  vec3 chao = partesDe(textureLod(tecido, vec2(uvDoAlvo().x, .5), 6.));
  A += luz(mix(pFogo, chao, .18), pow(smoothstep(1580., 2060., px.y), 1.5) * (.95 + .25 * sin(uvDoAlvo().x * 3.1 + .6)) * aceso);
  A += raiosDoAno(q) * mix(1., .20, embaixo) * cabecalho * aceso;
  A += luz(pFogo, (.34 * exp(-max(longe, 0.) / 12.) + .20 * exp(-max(longe, 0.) / 130.)) * aceso * mix(1., .4, embaixo));
  vec4 s = vec4(0.);
  if (longe < blocoMetade * .3) {
    for (int i = 0; i < 4; i++) {
      vec2 j = mat2(.89, .45, -.45, .89) * (vec2(i & 1, i >> 1) * .5 - .25);
      s += bloco(px + j, cSala * aceso, mix(cLuz0, cBranco, .5) * aceso * .6) * .25;
    }
  }
  saida = vec4(revelar(A) * (1. - s.a) + s.rgb * (1. + clarao * .35), 1.);
}`)

  const nome = caber(ano.nome, LARGURA_UTIL, LARGA) < 76 ? primeiroEUltimo(ano.nome).join(' ') : ano.nome
  const estiloDoTitulo = estiloDoNome([nome], LARGURA_UTIL, 64, 118), doNome = estiloDoTitulo.tamanho
  const rotuloDoNome = letras.texto(nome, estiloDoTitulo)
  const doLogin = { familia: 'texto', peso: 600 } as const
  // Com o ano ainda aberto, a imagem diz até que dia vale o total.
  const rotuloDoAno = ano.ate.endsWith('-12-31')
    ? letras.texto(String(ano.ano), { familia: 'larga', tamanho: 46, espaco: -0.01 })
    : letras.texto(`até ${ano.ate.split('-').reverse().join('/')}`, { ...doLogin, tamanho: 46 })
  // Um usuário muito comprido fica sem o "no GitHub", que o deixaria miúdo.
  const espacoDoLogin = LARGURA_UTIL - rotuloDoAno.largura - 40, comSite = `@${ano.login} no GitHub`
  const linhaDoLogin = caber(comSite, espacoDoLogin, doLogin, 46) < 34 ? `@${ano.login}` : comSite
  const login = letras.texto(linhaDoLogin, { ...doLogin, tamanho: caber(linhaDoLogin, espacoDoLogin, doLogin, 46) })

  const total = formatarNumero(resumo.total)
  const doNumero = Math.min(344, caber(total, 494, ESTREITA))
  const numero = letras.texto(total, { ...ESTREITA, tamanho: doNumero })
  const palavra = letras.texto(resumo.total === 1 ? 'contribuição' : 'contribuições', { ...LARGA, tamanho: caber('contribuições', 494, LARGA, 62) })
  const creditos = letrasDosCreditos(palco)
  // O que o desenho em volta da foto quer dizer.
  const legenda = letras.texto('Cada raio é um dia.', {
    familia: 'texto', tamanho: Math.min(44, creditos.tamanho), peso: 700, quadradinhos: true,
  })
  const assinatura = desenharAssinatura(letras)
  const endereco = letras.texto(ENDERECO, { familia: 'texto', tamanho: 40, peso: 600 })

  return {
    desenhar(t) {
      const varredura = misturar(-2, semanas + 3, trecho(t, BATIDA * 0.5, BATIDA * 4))
      const repeteco = misturar(-3, semanas + 24, trecho(t, ACORDE_FINAL, ACORDE_FINAL + 1.5))
      const aceso = saidaExpressa(trecho(t, 0, 0.5)), calma = 1 - degrau(BATIDA * 4, BATIDA * 5, t)
      niveis.forEach((nivel, i) => {
        const passou = varredura - i / 7
        const k = passou <= 0 ? 0 : saida(Math.min(1, passou / 5))
        const ponta = passou > 0 ? Math.exp(-passou * 0.35) * calma : 0
        const respira = 1 + 0.06 * Math.sin(t * 2.1 + i * 0.9)
        const deNovo = repeteco > i / 7 ? Math.exp((i / 7 - repeteco) * 0.2) : 0
        estado[i * 4] = nivel
        estado[i * 4 + 1] = nivel > 0 ? Math.max(0.02, k * (0.1 + 0.9 * nivel ** 1.15) * respira * (1 + ponta * 0.35 + deNovo * 0.55)) : 0.085 + deNovo * 0.12
        estado[i * 4 + 2] = k * (nivel > 0 ? 0.62 + 0.55 * nivel : 0.18) * (1 + ponta * 1.6 + deNovo * 2.6)
      })
      raios.enviar(estado)
      tecido.desenhar(t * 0.2 + 33, {
        curva: 0.4, escala: 0.5, maciez: 3, corpo: 0.4, esticar: [1.4, 0.6], girar: -0.4, deslocar: [0.4, 1.7],
      })
      gpu.pintar(fundo, palco.quadro, {
        ...lampadas,
        ...valoresDoBloco(palco.foto, {
          x: FOTO.x, y: FOTO.y, metade: FOTO.metade * misturar(1.22, 1, saidaForte(trecho(t, -0.1, BATIDA * 1.5))),
          virar: Math.sin(t * 0.7 + 0.4) * 0.1, tombar: Math.cos(t * 0.6) * 0.05,
          lampada: misturar(0.5, 1, aceso), grossura: 0.07, borda: 1.15,
        }),
        tecido: tecido.textura, raios, centro: [FOTO.x, FOTO.y], aceso,
        clarao: pancada(t, 5) + 0.5 * pancada(t - BATIDA * 4) + 0.8 * pancada(t - ACORDE_FINAL, 4),
      })
      palco.medirBrilho(0.7)

      const como = { cor: pessoa.branco, corDoQuadradinho: fogo, corDaSombra: pessoa.fundo }
      // Cada linha sobe de dentro dela mesma.
      const subir = (rotulo: Rotulo, x: number, y: number, batida: number, altura: number, cor = pessoa.branco) => {
        const k = saidaExpressa(trecho(t, BATIDA * batida, BATIDA * batida + 0.75))
        if (k <= 0) return
        letras.pintar(rotulo, palco.quadro, x, y + (1 - k) * altura * 1.04, {
          ...como, cor, sombra: 0.6 * k, janela: [0, 0, 1080, y + altura * 0.3],
        })
      }
      subir(rotuloDoNome, AREA.esquerda - doNome * 0.035, LINHAS.nome, 2, doNome)
      subir(login, AREA.esquerda, LINHAS.login, 2.5, 50)
      subir(rotuloDoAno, AREA.direita - rotuloDoAno.largura, LINHAS.login, 2.5, 50)
      const base = LINHAS.numero
      subir(numero, AREA.esquerda - doNumero * 0.02, base, 3, doNumero)
      subir(palavra, AREA.esquerda, LINHAS.palavra, 3.25, 62)
      // Os créditos ocupam a mesma altura do número, sem apertar as linhas quando ele é baixo.
      const vaos = creditos.linhas.length - 1
      const topo = base - Math.max(doNumero * 0.715, creditos.tamanho * (0.715 + 1.18 * vaos)) + creditos.tamanho * 0.715
      const passo = (base - topo) / Math.max(1, vaos)
      creditos.linhas.forEach((linha, i) => subir(linha, CREDITOS.x, topo + i * passo, 3.5 + i * 0.25, 54))
      subir(legenda, CREDITOS.x, LINHAS.palavra, 4.5, 54, fogo)
      const k = saidaExpressa(trecho(t, BATIDA * 4.5, BATIDA * 4.5 + 0.6))
      if (k > 0) {
        letras.pintar(assinatura, palco.quadro, AREA.esquerda, LINHAS.cabecalho, { ...como, sombra: 0.6, opacidade: k })
        letras.pintar(endereco, palco.quadro, AREA.direita - endereco.largura, LINHAS.cabecalho - 3, { ...como, sombra: 0.6, opacidade: k })
      }
      palco.revelar(t, 0.26)
    },
  }
}

/** Quatro linhas com o número em negrito. Nenhuma mostra zero. */
function letrasDosCreditos({ letras, ano, resumo }: Parameters<CriarCena>[0]) {
  const { diasAtivos, diasPossiveis, sequencia, melhorDia } = resumo
  const fatos: [string, string][] = [[formatarNumero(diasAtivos), ` ${diasAtivos === 1 ? 'dia ativo' : 'dias ativos'} em ${formatarNumero(diasPossiveis)}`]]
  if (sequencia && sequencia.dias > 1) fatos.push([formatarNumero(sequencia.dias), ' dias no repeat'])
  // Um recorde de 1 ou 2 não é recorde de nada.
  if (melhorDia && melhorDia.total > 2) fatos.push([formatarNumero(melhorDia.total), ` só em ${porExtenso(melhorDia.data)}`])
  if (ano.linguagens.length > 0) fatos.push([ano.linguagens[0].nome, ' no topo'])

  const forte = (tamanho: number): Estilo => ({ familia: 'texto', tamanho, peso: 700 })
  const leve = (tamanho: number): Estilo => ({ familia: 'texto', tamanho, peso: 500 })
  const largura = ([a, b]: [string, string], tamanho: number) => larguraDe(a, forte(tamanho)) + larguraDe(b, leve(tamanho))
  const tamanho = Math.min(48, (CREDITOS.largura / Math.max(...fatos.map((f) => largura(f, 100)))) * 100)
  const base = tamanho * 0.9
  return {
    tamanho,
    linhas: fatos.map((fato) => letras.desenho(`credito ${fato.join('')}`, largura(fato, tamanho) + 8, tamanho * 1.2, (ctx) => {
      const x = escrever(ctx, fato[0], 0, base, forte(tamanho))
      escrever(ctx, fato[1], x, base, leve(tamanho))
    }, base)),
  }
}
