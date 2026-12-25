import { describe, expect, it } from 'vitest'
import { calendarioValido, converterPublico, type CalendarioPublico, type DadosPublicos } from './publico'

/** 53 semanas a partir de 28/12/2025, com a mesma contagem em todos os dias até 24/12/2026. */
function calendario(count = 1): CalendarioPublico {
  const inicio = Date.UTC(2025, 11, 28), fim = Date.UTC(2026, 11, 24)
  return {
    schema: 'v2',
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
