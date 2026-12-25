import type { IdDeArtista } from '@/dominio/tipos'

type Pincel = CanvasRenderingContext2D
const poligono = (ctx: Pincel, pontos: number[][]) => {
  ctx.beginPath()
  pontos.forEach(([x, y]) => ctx.lineTo(x, y))
  ctx.closePath()
}
const apagando = (ctx: Pincel, desenhar: () => void) => {
  ctx.globalCompositeOperation = 'destination-out'
  desenhar()
  ctx.globalCompositeOperation = 'source-over'
}
const estrela = (ctx: Pincel, cx: number, cy: number, pontas: number, fora: number, dentro: number, giro = -Math.PI / 2) => {
  ctx.beginPath()
  for (let i = 0; i < pontas * 2; i++) {
    const a = giro + (i * Math.PI) / pontas, r = i % 2 ? dentro : fora
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  ctx.closePath()
}
const traco = (ctx: Pincel, largura: number) => {
  ctx.lineWidth = largura
  ctx.lineCap = ctx.lineJoin = 'round'
}

/** Contornos de 100 × 100, um por tipo de artista. Cada um vira um bloco de vidro, e por isso tem corpo e vãos largos. */
export const EMBLEMAS: Record<IdDeArtista, (ctx: Pincel) => void> = {
  revelacao: (ctx) => {
    estrela(ctx, 50, 53, 5, 44, 21)
    ctx.fill()
    traco(ctx, 7)
    ctx.stroke()
  },
  // Colcheia de haste grossa e bandeira cheia, sem pontas finas.
  acustico: (ctx) => {
    ctx.beginPath()
    ctx.ellipse(33, 78, 20, 15, -0.35, 0, 7)
    ctx.fill()
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.lineWidth = 11
    ctx.beginPath()
    ctx.moveTo(47, 10)
    ctx.lineTo(47, 76)
    ctx.stroke()
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(47, 10)
    ctx.bezierCurveTo(50, 27, 80, 31, 80, 52)
    ctx.quadraticCurveTo(80, 61, 74, 68)
    ctx.bezierCurveTo(74, 54, 64, 45, 47, 41)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  },
  // Seta que dá a volta e aponta para onde saiu.
  volta: (ctx) => {
    ctx.lineWidth = 16
    ctx.beginPath()
    ctx.arc(52, 52, 32, Math.PI * 0.74, Math.PI * -0.9, true)
    ctx.stroke()
    poligono(ctx, [[1, 40], [41, 46], [14, 70]])
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.fill()
    ctx.stroke()
  },
  // Estouro de fogos.
  finale: (ctx) => {
    traco(ctx, 8)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      ctx.beginPath()
      ctx.moveTo(50 + Math.cos(a) * 15, 50 + Math.sin(a) * 15)
      ctx.lineTo(50 + Math.cos(a) * (i % 2 ? 30 : 43), 50 + Math.sin(a) * (i % 2 ? 30 : 43))
      ctx.stroke()
    }
  },
  // Alfinete de mapa.
  turne: (ctx) => {
    ctx.beginPath()
    ctx.arc(50, 38, 32, Math.PI * 0.85, Math.PI * 0.15)
    ctx.quadraticCurveTo(70, 72, 50, 96)
    ctx.quadraticCurveTo(30, 72, 50 - 32 * Math.cos(Math.PI * 0.15), 38 + 32 * Math.sin(Math.PI * 0.15))
    ctx.closePath()
    ctx.fill()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(50, 38, 13, 0, 7)
    ctx.fill()
  },
  // Dois anéis que se cruzam: três janelas e nenhuma ponta solta.
  parceria: (ctx) => {
    ctx.lineWidth = 14
    for (const lado of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(50 + lado * 14.5, 50, 25, 0, 7)
      ctx.stroke()
    }
  },
  // A caixa é uma moldura de pé pesado, e o pêndulo sai por um corte no lado dela, com o peso para fora.
  metronomo: (ctx) => {
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.lineWidth = 12
    poligono(ctx, [[35, 12], [57, 12], [77, 90], [15, 90]])
    ctx.stroke()
    poligono(ctx, [[21, 68], [71, 68], [77, 90], [15, 90]])
    ctx.fill()
    const haste = (folga: number) => {
      ctx.save()
      ctx.translate(46, 68)
      ctx.rotate(0.84)
      ctx.lineWidth = 8.5 + folga * 2
      ctx.beginPath()
      ctx.moveTo(0, folga ? -20 : 0)
      ctx.lineTo(0, -70)
      ctx.stroke()
      ctx.beginPath()
      ctx.roundRect(-13 - folga, -63 - folga, 26 + folga * 2, 17 + folga * 2, 8)
      ctx.fill()
      ctx.restore()
    }
    apagando(ctx, () => haste(4))
    haste(0)
  },
  // Raio com cintura larga.
  bateria: (ctx) => {
    ctx.lineJoin = 'round'
    ctx.lineWidth = 9
    poligono(ctx, [[62, 4], [18, 57], [45, 57], [35, 96], [84, 40], [56, 40]])
    ctx.fill()
    ctx.stroke()
  },
  // Fones de ouvido.
  estudio: (ctx) => {
    traco(ctx, 11)
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.arc(50, 52, 37, Math.PI, 0)
    ctx.lineTo(87, 62)
    ctx.moveTo(13, 52)
    ctx.lineTo(13, 62)
    ctx.stroke()
    for (const x of [6, 72]) {
      ctx.beginPath()
      ctx.roundRect(x, 54, 22, 40, 9)
      ctx.fill()
    }
  },
  // Sol de brinquedo: miolo grande e raios gordos.
  fimdesemana: (ctx) => {
    ctx.beginPath()
    ctx.arc(50, 50, 25, 0, 7)
    ctx.fill()
    ctx.lineCap = 'round'
    ctx.lineWidth = 11.5
    for (let i = 0; i < 8; i++) {
      const x = Math.cos((i * Math.PI) / 4), y = Math.sin((i * Math.PI) / 4)
      ctx.beginPath()
      ctx.moveTo(50 + x * 36.5, 50 + y * 36.5)
      ctx.lineTo(50 + x * 44, 50 + y * 44)
      ctx.stroke()
    }
  },
  // Microfone de mesa com pé grosso.
  principal: (ctx) => {
    ctx.beginPath()
    ctx.roundRect(32, 2, 36, 58, 18)
    ctx.fill()
    ctx.lineCap = 'round'
    ctx.lineWidth = 11
    ctx.beginPath()
    ctx.arc(50, 41, 33, 0.05, Math.PI - 0.05)
    ctx.stroke()
    ctx.fillRect(44, 72, 12, 20)
    ctx.beginPath()
    ctx.roundRect(27, 86, 46, 13, 6)
    ctx.fill()
  },
}
