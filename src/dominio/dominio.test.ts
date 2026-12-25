import { describe, expect, it } from 'vitest'
import { artistaDoAno } from './artista'
import { dataDoIndice, diaDaSemana, porExtenso, semanaDoIndice, semanasNoAno } from './calendario'
import { legendaDoPost } from './legenda'
import { ENDERECO } from './marca'
import { resumir } from './resumo'
import { SEGUNDOS_POR_COMPASSO, duracaoEmSegundos, instanteParado, montarRoteiro, totalDeCompassos } from './roteiro'
import { compararComSom, formatarFatia, formatarNumero, tempoDeSom } from './texto'
import type { AnoDeCodigo } from './tipos'

const DIAS_ATE_24_DEZ = 358

function ano(parcial: Partial<AnoDeCodigo> = {}): AnoDeCodigo {
  return {
    versao: 1,
    ano: 2026,
    login: 'capivara',
    nome: 'Capivara Dev',
    foto: 'https://avatars.githubusercontent.com/u/1',
    contaCriadaEm: '2019-03-02',
    ate: '2026-12-24',
    dias: Array(DIAS_ATE_24_DEZ).fill(0),
    privadas: 0,
    incluiPrivadas: false,
    linguagens: [{ nome: 'TypeScript', cor: '#3178c6', fatia: 1 }],
    publico: { commits: 0, prs: 0, revisoes: 0, issues: 0, repositorios: 0 },
    ...parcial,
  }
}

const comDias = (contagens: Record<number, number>, extra: Partial<AnoDeCodigo> = {}) => {
  const dias = Array<number>(DIAS_ATE_24_DEZ).fill(0)
  for (const [i, n] of Object.entries(contagens)) dias[Number(i)] = n
  return ano({ dias, ...extra })
}

describe('calendário', () => {
  it('converte índice em data e sabe o dia da semana', () => {
    expect(dataDoIndice(2026, 0)).toBe('2026-01-01')
    expect(dataDoIndice(2026, 303)).toBe('2026-10-31')
    expect(diaDaSemana('2026-10-31')).toBe(6)
    expect(diaDaSemana('2026-12-24')).toBe(4)
  })

  it('escreve a data como se fala', () => {
    expect(porExtenso('2026-01-01')).toBe('1º de janeiro')
    expect(porExtenso('2026-10-31')).toBe('31 de outubro')
  })

  it('agrupa em semanas que começam no domingo', () => {
    // 1º de janeiro de 2026 é quinta: a primeira semana tem só três dias.
    expect([0, 1, 2, 3, 9, 10].map((i) => semanaDoIndice(2026, i))).toEqual([0, 0, 0, 1, 1, 2])
    expect(semanasNoAno(2026)).toBe(53)
  })
})

describe('resumo', () => {
  it('soma total, dias ativos, meses e semana', () => {
    const r = resumir(comDias({ 0: 2, 31: 5, 32: 1 }))
    expect(r.total).toBe(8)
    expect(r.diasAtivos).toBe(3)
    expect(r.diasPossiveis).toBe(358)
    expect(r.meses.slice(0, 3)).toEqual([2, 6, 0])
    expect(r.maisTocados).toEqual([{ mes: 1, total: 6 }, { mes: 0, total: 2 }])
  })

  it('conta os dias possíveis a partir da criação da conta, ou do primeiro commit se ele for mais antigo', () => {
    const possiveis = (dia: number, contaCriadaEm: string) => resumir(comDias({ [dia]: 1 }, { contaCriadaEm })).diasPossiveis
    expect(possiveis(200, '2019-03-02')).toBe(358)
    expect(possiveis(200, '2026-04-20')).toBe(249)
    expect(possiveis(32, '2026-06-10')).toBe(326)
  })

  it('acha a maior sequência e, no empate, fica com a mais recente', () => {
    const r = resumir(comDias({ 10: 1, 11: 1, 12: 1, 100: 1, 101: 4, 102: 1, 200: 1 }))
    expect(r.sequencia).toEqual({ dias: 3, inicio: '2026-04-11', fim: '2026-04-13', emAndamento: false })
  })

  it('considera em andamento só a sequência que chegou ao último dia contado, com o ano ainda aberto', () => {
    expect(resumir(comDias({ 355: 1, 356: 1, 357: 1 })).sequencia?.emAndamento).toBe(true)
    expect(resumir(comDias({ 354: 1, 355: 1, 356: 1 })).sequencia?.emAndamento).toBe(false)
    const anoInteiro = ano({ ate: '2026-12-31', dias: Array(365).fill(1) })
    expect(resumir(anoInteiro).sequencia).toEqual({ dias: 365, inicio: '2026-01-01', fim: '2026-12-31', emAndamento: false })
  })

  it('escolhe o dia mais cheio', () => {
    expect(resumir(comDias({ 303: 80, 10: 79 })).melhorDia).toEqual({ data: '2026-10-31', total: 80, diaDaSemana: 6 })
  })

  it('mede a pausa entre dias ativos sem contar o começo e o fim do ano', () => {
    const r = resumir(comDias({ 50: 10, 150: 30 }))
    expect(r.maiorPausa).toEqual({ dias: 99, fatiaDepois: 0.75 })
    expect(resumir(comDias({ 50: 10 })).maiorPausa).toBeNull()
  })

  it('não divide por zero num ano sem contribuição', () => {
    const r = resumir(ano())
    expect(r).toMatchObject({ total: 0, constancia: 0, sequencia: null, melhorDia: null, diaFavorito: null, fatiaPrivada: 0 })
  })
})

describe('texto', () => {
  it('formata números e porcentagens sem arredondar para 0% ou 100%', () => {
    expect(formatarNumero(4112)).toBe('4.112')
    expect(formatarFatia(0.547)).toBe('55%')
    expect(formatarFatia(0.0049)).toBe('menos de 1%')
    expect(formatarFatia(4100 / 4112)).toBe('99,7%')
    expect(formatarFatia(1)).toBe('100%')
  })

  it('converte contribuições em tempo de música', () => {
    expect(tempoDeSom(1)).toBe('3 minutos')
    expect(tempoDeSom(21)).toBe('1 hora e 3 minutos')
    expect(tempoDeSom(40)).toBe('2 horas')
    expect(tempoDeSom(4112)).toBe('8 dias e 13 horas')
    expect(tempoDeSom(480)).toBe('1 dia')
  })

  it('concorda a comparação com o tempo', () => {
    expect(compararComSom(4112).join(' ')).toBe('Se cada uma fosse uma música de 3 minutos, seriam 8 dias e 13 horas de som.')
    expect(compararComSom(480).join(' ')).toBe('Se cada uma fosse uma música de 3 minutos, seria 1 dia de som.')
    expect(compararComSom(21).join(' ')).toBe('Se cada uma fosse uma música de 3 minutos, seriam 1 hora e 3 minutos de som.')
    expect(compararComSom(1).join(' ')).toBe('Toda discografia começa com um single.')
  })
})

describe('artista do ano', () => {
  const artista = (a: AnoDeCodigo) => artistaDoAno(a, resumir(a))
  const todoDia = (n: number) => Object.fromEntries(Array.from({ length: DIAS_ATE_24_DEZ }, (_, i) => [i, n]))

  it('conta criada no ano vira revelação', () => {
    const a = artista(comDias({ 200: 60 }, { contaCriadaEm: '2026-04-20' }))
    expect(a.id).toBe('revelacao')
    expect(a.frase).toBe('Sua conta nasceu em 20 de abril e já gravou um disco inteiro.')
  })

  it('quem contribui quase todo dia é metrônomo', () => {
    expect(artista(comDias(todoDia(3))).id).toBe('metronomo')
  })

  it('pouco volume é acústico, com o singular certo', () => {
    expect(artista(comDias({ 40: 3 })).frase).toBe('1 dia de código no ano. Poucas notas, todas no lugar.')
  })

  it('não fala em dez dias para quem teve menos do que isso', () => {
    expect(artista(comDias({ 40: 30, 41: 40, 42: 65 })).frase).toBe('Seu ano inteiro coube em 3 dias. Pouco palco, muito som.')
    const onze = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i * 30, 20]))
    expect(artista(comDias(onze)).frase).toBe('Só 10 dias fizeram 91% do seu ano. O resto segurou a base.')
  })

  it('reconhece volta, final forte, turnê e parceria', () => {
    expect(artista(comDias({ 10: 100, 150: 200 })).id).toBe('volta')
    expect(artista(comDias({ 100: 20, 150: 20, 200: 20, 250: 20, 290: 100, 320: 100 })).id).toBe('finale')
    const espalhado = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i * 5, 5]))
    expect(artista(comDias(espalhado, { publico: { commits: 200, prs: 0, revisoes: 0, issues: 0, repositorios: 80 } })).id).toBe('turne')
    expect(artista(comDias(espalhado, { publico: { commits: 200, prs: 60, revisoes: 40, issues: 0, repositorios: 9 } })).id).toBe('parceria')
  })

  it('sempre devolve alguém, com texto sem buraco', () => {
    const a = artista(comDias(Object.fromEntries(Array.from({ length: 100 }, (_, i) => [i * 3 + 1, 4]))))
    expect(a.nome).toBeTruthy()
    expect(a.frase).not.toMatch(/undefined|NaN|null/)
  })
})

describe('legenda do post', () => {
  const legenda = (contagens: Record<number, number>) => {
    const a = comDias(contagens)
    return legendaDoPost(a, resumir(a)).split('\n')
  }

  it('conta o ano na voz de quem publica e termina no endereço', () => {
    const [numeros, , convite] = legenda({ 10: 900, 11: 80, 12: 20, 60: 234 })
    expect(numeros).toBe('Minha retrospectiva de 2026 no GitHub virou filme: 1.234 contribuições em 4 dias, 3 deles seguidos. Estilo do ano: Solo de bateria.')
    expect(convite).toBe(`A música saiu dos meus dias de código. Faça o seu: https://${ENDERECO}`)
  })

  it('só fala de dias seguidos quando eles existem', () => {
    expect(legenda({ 40: 1 })[0]).toContain('1 contribuição em 1 dia. ')
    expect(legenda({ 40: 1, 90: 1 })[0]).toContain('2 contribuições em 2 dias. ')
    expect(legenda({ 40: 1, 41: 1, 42: 1 })[0]).toContain('3 contribuições em 3 dias seguidos. ')
  })
})

describe('roteiro', () => {
  it('para cada cena montada, dentro do tempo dela', () => {
    const a = comDias({ 40: 1, 90: 1 }), cenas = montarRoteiro(a, resumir(a)), fim = duracaoEmSegundos(cenas)
    expect(instanteParado(cenas, 0)).toBe(0)
    cenas.slice(1).forEach(({ inicio }, i) => {
      const t = instanteParado(cenas, i + 1), proxima = (cenas[i + 2]?.inicio ?? Infinity) * SEGUNDOS_POR_COMPASSO
      expect(t).toBeGreaterThan(inicio * SEGUNDOS_POR_COMPASSO + 3)
      expect(t).toBeLessThan(Math.min(proxima, fim) - 0.5)
    })
  })

  it('monta o ano completo em 21 compassos', () => {
    const a = comDias(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [i, 3])))
    const cenas = montarRoteiro(a, resumir(a))
    expect(cenas.map((c) => c.id)).toEqual(['capa', 'total', 'ano', 'meses', 'hit', 'repeat', 'genero', 'artista', 'contracapa'])
    expect(totalDeCompassos(cenas)).toBe(21)
    expect(duracaoEmSegundos(cenas)).toBeCloseTo(44.8)
  })

  it('deixa de fora o que não tem número para mostrar', () => {
    const a = comDias({ 40: 1, 90: 1 }, { linguagens: [] })
    const cenas = montarRoteiro(a, resumir(a))
    expect(cenas.map((c) => c.id)).toEqual(['capa', 'total', 'ano', 'artista', 'contracapa'])
    expect(cenas.map((c) => c.inicio)).toEqual([0, 2, 4, 8, 10])
  })
})
