import { describe, expect, it } from 'vitest'
import { calendarioValido, comOPerfil, converterPublico, type CalendarioPublico, type DadosPublicos } from './publico'
import type { AnoDeCodigo } from './tipos'

/** 53 semanas a partir de 28/12/2025, com a mesma contagem em todos os dias até 24/12/2026. */
function calendario(count = 1): CalendarioPublico {
  const inicio = Date.UTC(2025, 11, 28), fim = Date.UTC(2026, 11, 24)
  return {
    schema: 'v2',
    generated_at: '2026-12-24T12:00:00Z',
    private_contributions_included: true,
    weeks: Array.from({ length: 53 }, (_, s) => ({
      first_day: new Date(inicio + s * 7 * 86_400_000).toISOString().slice(0, 10),
      contribution_days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, count }))
        .filter(({ weekday }) => inicio + (s * 7 + weekday) * 86_400_000 <= fim),
    })),
  }
}

const dados = (extra: Partial<DadosPublicos> = {}): DadosPublicos => ({
  usuario: { login: 'Capivara', name: null, avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4', created_at: '2020-05-06T12:00:00Z' },
  repositorios: [],
  calendario: calendario(),
  ...extra,
})
const repo = (language: string | null, extra: Partial<DadosPublicos['repositorios'][number]> = {}) =>
  ({ language, pushed_at: '2026-03-01T00:00:00Z', fork: false, size: 100, ...extra })

describe('o ano da API com as contas do perfil', () => {
  /** Até 24/12, com uma contribuição por dia. */
  const daApi = (extra: Partial<AnoDeCodigo> = {}): AnoDeCodigo =>
    ({ ...converterPublico(dados(), 2026), incluiPrivadas: false, privadas: 7, ...extra })
  const VESPERA = 356, HOJE = 357

  it('usa o número do perfil, que é onde a pessoa confere', () => {
    const { dias, privadas } = comOPerfil(daApi(), calendario(3))
    expect(dias[0]).toBe(3)
    expect(dias[VESPERA - 1]).toBe(3)
    // Os dias triplicaram, e a parte privada continua do mesmo tamanho.
    expect(privadas).toBe(21)
  })

  it('na última semana antes de o perfil ser contado, vale o maior', () => {
    const fim = (naApi: number, generated_at: string) => {
      const dias = daApi().dias.with(VESPERA, naApi).with(HOJE, naApi)
      return comOPerfil(daApi({ dias }), { ...calendario(3), generated_at }).dias.slice(VESPERA)
    }
    // O dia 23 acaba na Califórnia às 8h UTC do dia 24. Uma semana depois, só o perfil conta.
    expect(fim(5, '2026-12-31T07:59:00Z')).toEqual([5, 5])
    expect(fim(5, '2026-12-31T08:00:00Z')).toEqual([3, 5])
    expect(fim(5, '2027-01-01T08:00:00Z')).toEqual([3, 3])
    expect(fim(1, '2026-12-24T07:59:00Z')).toEqual([3, 3])
  })

  it('os commits de ontem, enviados depois da contagem, não abrem um buraco na sequência', () => {
    const perfil = calendario(3)
    perfil.weeks.find(({ first_day }) => first_day === '2026-12-20')!.contribution_days[3].count = 0
    expect(comOPerfil(daApi(), perfil).dias.slice(VESPERA)).toEqual([1, 3])
  })

  it('traz o dia de hoje quando só o perfil o conta', () => {
    const semHoje = daApi({ dias: daApi().dias.slice(0, HOJE), ate: '2026-12-23' })
    expect(comOPerfil(semHoje, calendario(3))).toMatchObject({ ate: '2026-12-24', dias: { length: HOJE + 1 } })
  })

  it('em janeiro, completa com a API o começo do ano que o perfil já não mostra', () => {
    const janeiro = calendario(3)
    janeiro.weeks[0].first_day = '2025-12-21'
    expect(comOPerfil(daApi(), janeiro).dias.slice(0, 4)).toEqual([1, 1, 1, 3])
  })

  it('quando o perfil soma menos, foi contado antes, e vale o maior de cada dia', () => {
    // A API já tem o ramo antigo que entrou agora, no dia 10, e nunca conta as revisões do dia 20.
    const { dias } = comOPerfil(daApi({ dias: daApi().dias.with(10, 90).with(20, 0) }), calendario(1))
    expect(dias).toEqual(daApi().dias.with(10, 90))
  })

  it('com a mesma soma, os dias são os do perfil', () => {
    const { dias } = comOPerfil(daApi({ dias: daApi().dias.with(10, 2).with(11, 0) }), calendario(1))
    expect(dias).toEqual(daApi().dias)
  })

  it('só pede para ligar as privadas se nenhum dos dois as mostrar', () => {
    const semPrivadas = { ...calendario(), private_contributions_included: false }
    expect(comOPerfil(daApi(), calendario()).incluiPrivadas).toBe(true)
    expect(comOPerfil(daApi({ incluiPrivadas: true }), semPrivadas).incluiPrivadas).toBe(true)
    expect(comOPerfil(daApi(), semPrivadas).incluiPrivadas).toBe(false)
  })
})

describe('dados públicos, sem credencial', () => {
  it('fica só com os dias do ano', () => {
    const ano = converterPublico(dados(), 2026)
    expect(ano.dias).toHaveLength(358)
    expect(ano.ate).toBe('2026-12-24')
    expect(ano).toMatchObject({ login: 'Capivara', nome: 'Capivara', incluiPrivadas: true, privadas: 0 })
  })

  it('conta só os repositórios mexidos no ano', () => {
    const { linguagens } = converterPublico(dados({
      repositorios: [
        repo('TypeScript'), repo('TypeScript'), repo('Python'), repo('Inventada'), repo(null), repo('PHP', { pushed_at: null }),
        repo('Java', { pushed_at: '2025-12-31T23:59:59Z' }), repo('Go', { fork: true }),
      ],
    }), 2026)
    expect(linguagens).toEqual([
      { nome: 'TypeScript', cor: '#3178c6', fatia: 0.5 },
      { nome: 'Inventada', cor: '#8b949e', fatia: 0.25 },
      { nome: 'Python', cor: '#3572a5', fatia: 0.25 },
    ])
  })

  it('dá mais peso ao repositório maior, sem deixar que ele apague os outros', () => {
    const { linguagens } = converterPublico(dados({
      repositorios: [repo('Python', { size: 100 }), repo('TypeScript', { size: 900 }), repo('CSS', { size: 0 })],
    }), 2026)
    expect(linguagens.map(({ nome }) => nome)).toEqual(['TypeScript', 'Python', 'CSS'])
    expect(linguagens[0].fatia).toBeCloseTo(30 / 41)
    expect(linguagens[2].fatia).toBeCloseTo(1 / 41)
  })

  it('recusa o calendário se o formato mudar', () => {
    expect(calendarioValido(calendario())).toBe(true)
    const estragar = (mudar: (c: Record<string, unknown> & CalendarioPublico) => void) => {
      const c = structuredClone(calendario()) as Record<string, unknown> & CalendarioPublico
      mudar(c)
      return calendarioValido(c)
    }
    expect(calendarioValido(null)).toBe(false)
    expect(calendarioValido({ error: 'Not Found' })).toBe(false)
    expect(estragar((c) => { c.schema = 'v3' })).toBe(false)
    expect(estragar((c) => { c.weeks.length = 10 })).toBe(false)
    expect(estragar((c) => { c.weeks[4].first_day = '4/1/2026' })).toBe(false)
    expect(estragar((c) => { c.weeks[4].contribution_days[0].count = -1 })).toBe(false)
    expect(estragar((c) => { c.weeks[4].contribution_days[0].weekday = 9 })).toBe(false)
  })
})
