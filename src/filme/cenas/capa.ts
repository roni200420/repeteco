import { nomeEmLinhas } from '@/dominio/nome'
import { ACRILICO, valoresDoBloco } from '../motor/acrilico'
import { distanciaEntre, estiloDoNome, type Rotulo } from '../motor/letras'
import { LAMPADAS } from '../motor/luz'
import { AREA, LARGURA_UTIL } from '../motor/palco'
import { BATIDA, degrau, misturar, pancada, saidaExpressa, saidaForte, trecho } from '../tempo'
import { desenharAssinatura } from './assinatura'
import type { CriarCena } from './cena'

/** A lâmpada acende. A foto ilumina a sala, e a luz se abre atrás dela como um tecido. */
export const capa: CriarCena = (palco) => {
  const { gpu, letras, pessoa, ano, fogo, lampadas, tecido } = palco
  const parede = gpu.programa('capa', `${LAMPADAS}${ACRILICO}
uniform sampler2D tecido;
uniform float aceso, clarao;
uniform vec2 centro;
out vec4 saida;
void main() {
  vec2 px = noPalco(), uv = uvDoAlvo();
  vec4 w = texture(tecido, uv);
  vec2 q = px - centro;
  float contorno = distanciaACaixa(q, vec2(blocoMetade * .94));
  // O bloco fica solto da parede: a sombra cai para baixo e para o lado.
  float d = w.a * (1. - .74 * caixaMacia(q - vec2(26., 64.), vec2(blocoMetade * .95), 92.));
  // Menos luz atrás do nome e do cabeçalho.
  float faixa = smoothstep(1040., 1330., px.y) * mix(1., .55, smoothstep(1660., 1800., px.y));
  d *= mix(1., .62, faixa);
  d = mix(d, .60 * (1. - exp(-d / .60)), faixa);
  vec2 e1 = (px - vec2(922., 290.)) / vec2(270., 150.), e2 = (px - vec2(235., 292.)) / vec2(330., 150.);
  d = mix(d, .30 * (1. - exp(-d / .30)), min(1., min(1., exp(-dot(e1, e1)) + exp(-dot(e2, e2))) * 1.1));
  w.rgb *= 1. - pBrasa * .35;
  vec4 A = luz(partesDe(w), d * aceso);
  A += luz(pFogo, exp(-max(contorno, 0.) / 70.) * .34 * aceso * smoothstep(-60., 160., q.x));
  vec3 c = revelar(A);

  vec4 s = vec4(0.);
  if (contorno < blocoMetade * .35) {
    vec3 alto = mix(corDaLuz(textureLod(tecido, vec2(.72, .86), 5.).rgb), cBranco, .5);
    for (int i = 0; i < 4; i++) {
      vec2 j = mat2(.89, .45, -.45, .89) * (vec2(i & 1, i >> 1) * .5 - .25);
      s += bloco(px + j, cSala * aceso, alto * aceso) * .25;
    }
  }
  saida = vec4(c * (1. - s.a) + s.rgb * (1. + clarao * .5), 1.);
}`)

  const linhas = nomeEmLinhas(ano.nome)
  const estilo = estiloDoNome(linhas, LARGURA_UTIL, 104, 218), { tamanho } = estilo
  const nome = linhas.map((l) => letras.texto(l, estilo))
  // As linhas ficam bem juntas, e só se afastam quando uma letra encostaria na de baixo.
  const entrelinha = tamanho * Math.max(0.9, ...linhas.slice(1).map((linha, i) => distanciaEntre(linhas[i], linha, estilo)))
  const assinatura = desenharAssinatura(letras)
  const rotuloDoAno = letras.texto(String(ano.ano), { familia: 'larga', tamanho: 50, espaco: -0.01 })

  const cair = (rotulo: Rotulo, y: number, t: number, inicio: number) => {
    const k = saidaExpressa(trecho(t, inicio, inicio + 0.75))
    if (k <= 0) return
    letras.pintar(rotulo, palco.quadro, AREA.esquerda - tamanho * 0.035, y + (1 - k) * tamanho * 1.05, {
      cor: pessoa.branco, corDoQuadradinho: fogo, janela: [0, 0, 1080, y + tamanho * 0.3],
      sombra: 0.5 * k, corDaSombra: pessoa.fundo, deslocarSombra: [0, 10],
    })
  }

  return {
    desenhar(t) {
      const ligou = t - BATIDA
      const aceso = ligou < 0
        ? 0.1 + 0.1 * degrau(0, BATIDA, t) + 0.16 * pancada(t, 9)
        : misturar(0.35, 1, saidaExpressa(trecho(ligou, 0, 0.7)))
      const abriu = saidaForte(trecho(t, BATIDA * 0.9, BATIDA * 5))
      tecido.desenhar(t * 0.16 + 6.1, {
        curva: misturar(0.08, 0.56, abriu) + Math.sin(t * 1.1) * 0.012, escala: 0.5, maciez: 1.5, corpo: 0.5,
        ganho: misturar(0.55, 1.02, abriu), esticar: [1.6, 0.5], girar: -0.62 + t * 0.012, deslocar: [0.15, 0.4],
      })
      const centro: [number, number] = [524, 800 - t * 3]
      gpu.pintar(parede, palco.quadro, {
        ...lampadas,
        ...valoresDoBloco(palco.foto, {
          x: centro[0], y: centro[1], metade: 388, lampada: misturar(0.05, 1, aceso),
          virar: misturar(-0.74, -0.43, saidaForte(trecho(t, BATIDA * 0.4, BATIDA * 5))) + t * 0.02,
          tombar: misturar(0.16, 0.09, abriu),
        }),
        tecido: tecido.textura, aceso, clarao: pancada(ligou, 5), centro,
      })

      palco.medirBrilho()

      const base = nome.length > 1 ? 1606 : 1560
      nome.forEach((rotulo, i) => {
        const daUltima = nome.length - 1 - i
        cair(rotulo, base - daUltima * entrelinha, t, BATIDA * (2 + i))
      })
      // A marca está acesa desde o primeiro quadro: é ele que vira a miniatura do vídeo.
      const como = { cor: pessoa.branco, corDoQuadradinho: fogo, sombra: 0.4, corDaSombra: pessoa.fundo }
      letras.pintar(assinatura, palco.quadro, AREA.esquerda, 308, como)
      letras.pintar(rotuloDoAno, palco.quadro, AREA.direita - rotuloDoAno.largura, 308, como)
      palco.revelar(t, 0.2)
    },
  }
}
