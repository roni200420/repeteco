import type { Textura, Valores } from './gpu'
import { giro } from './camera'

/**
 * A capa como objeto: um bloco grosso de acrílico com a foto colada atrás e uma lâmpada dentro.
 * Cada pixel segue a luz de verdade: entra pelo chanfro, quica nas paredes internas e cai na foto.
 * As bordas acendem com pedaços esticados da imagem, como num porta-retrato de acrílico.
 * Uma unidade do mundo é um pixel do palco em z = 0. Precisa de LAMPADAS antes.
 * A distância, a normal e a interseção da caixa são adaptadas de Inigo Quilez (MIT, ver public/licencas).
 */
export const ACRILICO = `
uniform sampler2D foto;
uniform vec3 blocoPosicao;
uniform mat3 blocoGiro;
uniform float blocoMetade, blocoGrossura, blocoLampada, blocoBorda, fotoReducao, focoDoBloco;
const float CANTO = .035, CHANFRO = .014;

// Contraste só no brilho, para a pele manter a cor dela.
vec3 contraste(vec3 c) {
  float y = dot(c, vec3(.2126, .7152, .0722));
  return max(c, 0.) * (1. + .62 * (y - .2) * (1. - min(y, 1.)));
}
float distanciaAoBloco(vec3 p) {
  vec2 q = abs(p.xy) - vec2(1. - CANTO);
  float a = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - CANTO;
  vec2 w = vec2(a, abs(p.z) - blocoGrossura) + CHANFRO;
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - CHANFRO;
}
vec3 normalDoBloco(vec3 p) {
  vec2 e = vec2(.0012, -.0012);
  return normalize(e.xyy * distanciaAoBloco(p + e.xyy) + e.yyx * distanciaAoBloco(p + e.yyx)
    + e.yxy * distanciaAoBloco(p + e.yxy) + e.xxx * distanciaAoBloco(p + e.xxx));
}
vec3 fotoEm(vec2 p, float reducao) { return textureLod(foto, vec2(p.x * .5 + .5, .5 - p.y * .5), reducao).rgb; }

// Devolve cor e cobertura. O ambiente é o que o vidro reflete, embaixo e em cima.
vec4 bloco(vec2 px, vec3 ambienteBaixo, vec3 ambienteAlto) {
  vec3 ro = (vec3(0., 0., focoDoBloco) - blocoPosicao) * blocoGiro / blocoMetade;
  vec3 rd = normalize(vec3(px.x - 540., 960. - px.y, -focoDoBloco)) * blocoGiro;
  vec3 m = 1. / rd, n = m * ro, k = abs(m) * (vec3(1., 1., blocoGrossura) + .002), t1 = -n - k, t2 = -n + k;
  float entra = max(max(t1.x, t1.y), t1.z), sai = min(min(t2.x, t2.y), t2.z);
  if (entra > sai || sai < 0.) return vec4(0.);
  float t = entra, h = 1.;
  for (int i = 0; i < 36; i++) {
    h = distanciaAoBloco(ro + rd * t);
    if (h < .0004 || t > sai) break;
    t += h;
  }
  if (h > .004) return vec4(0.);

  vec3 p = ro + rd * t, N = normalDoBloco(p);
  float espelho = .04 + .96 * pow(1. - clamp(-dot(rd, N), 0., 1.), 5.);
  vec3 d = refract(rd, N, 1. / 1.49), cor = vec3(0.);
  p -= N * .002;
  float resta = 1.;
  for (int i = 0; i < 7; i++) {
    vec3 parede = vec3(sign(d.x), sign(d.y), sign(d.z) > 0. ? blocoGrossura : -blocoGrossura);
    vec3 tt = mix((parede - p) / d, vec3(1e3), lessThan(abs(d), vec3(1e-5)));
    float s = min(tt.x, min(tt.y, tt.z));
    p += d * s;
    if (s == tt.z) {
      if (d.z < 0.) {
        // O que chega pela parede interna é só cor: nítido, o reflexo criaria um segundo olho na beirada.
        cor = fotoEm(clamp(p.xy, -.995, .995), fotoReducao + float(i > 0) * 4.6);
        break;
      }
      d.z = -d.z;
      resta *= .93;
    } else {
      if (s == tt.x) d.x = -d.x;
      else d.y = -d.y;
      resta *= 1.12;
    }
  }
  vec3 c = contraste(cor) * min(resta, 1.15) * blocoLampada;
  // A luz que não saiu pela frente escapa pelas bordas.
  float lado = smoothstep(.96, .30, abs(N.z));
  float ao_longo = .5 + .5 * dot(normalize(ro.xy + rd.xy * t + 1e-4), vec2(.45, .89));
  vec3 borda = mix(corDaLuz(pBrasa), corDaLuz(pFogo), smoothstep(.05, .75, ao_longo));
  borda = mix(borda, cBranco, .30 * smoothstep(.5, .1, abs(N.z)));
  c = mix(c, borda * blocoLampada * blocoBorda, lado * .92);

  vec3 reflexo = blocoGiro * reflect(rd, N);
  float inclinado = reflexo.x * .75 + reflexo.y * .62;
  float janela = smoothstep(.02, .34, inclinado) * smoothstep(.95, .3, inclinado);
  vec3 ambiente = mix(ambienteBaixo, ambienteAlto, smoothstep(-.5, .9, reflexo.y)) + ambienteAlto * janela * .9;
  return vec4(c * (1. - espelho) + ambiente * espelho, 1.);
}
// Retângulo macio, para sombras.
float caixaMacia(vec2 p, vec2 h, float s) {
  vec2 e = .5 * (tanh((p + h) / s * 1.2) - tanh((p - h) / s * 1.2));
  return e.x * e.y;
}
float distanciaACaixa(vec2 p, vec2 h) {
  vec2 q = abs(p) - h;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}`

export interface Bloco {
  /** Centro, em pixels do palco. */
  x: number
  y: number
  z?: number
  metade: number
  /** Giro em torno do eixo vertical, em radianos. */
  virar?: number
  tombar?: number
  rolar?: number
  lampada?: number
  borda?: number
  grossura?: number
}

export function valoresDoBloco(foto: Textura, b: Bloco): Valores {
  return {
    foto,
    blocoPosicao: [b.x - 540, 960 - b.y, b.z ?? 0],
    blocoGiro: giro(b.virar ?? 0, b.tombar ?? 0, b.rolar ?? 0),
    blocoMetade: b.metade,
    blocoGrossura: b.grossura ?? 0.12,
    blocoLampada: b.lampada ?? 1,
    blocoBorda: b.borda ?? 1,
    fotoReducao: Math.max(0, Math.log2(foto.largura / (b.metade * 2))),
    focoDoBloco: 2600,
  }
}
