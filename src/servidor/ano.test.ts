import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MotivoDaFalha } from '@/dominio/falha'

const { buscar, buscarNaApi, buscarCalendario, app } = vi.hoisted(() => ({
  buscar: vi.fn(), buscarNaApi: vi.fn(), buscarCalendario: vi.fn(), app: { ligado: false },
}))
vi.mock('next/cache', () => ({ cacheLife() {}, cacheTag() {} }))
vi.mock('./app', () => ({ appConfigurado: () => (app.ligado ? {} : null), credencialDoApp: async () => 'x' }))
vi.mock('./github', () => ({ buscarAno: buscarNaApi }))
vi.mock('@/github/publico', () => ({ buscarAnoPublico: buscar, buscarCalendario }))

/** A pausa depois de um limite vale para o servidor inteiro. Cada teste começa com outro servidor. */
let lerAno: typeof import('./ano').lerAno, falhar: (motivo: MotivoDaFalha) => void
beforeEach(async () => {
  vi.resetModules()
  vi.setSystemTime('2026-12-24T12:00:00Z')
  const { FalhaDoGitHub } = await import('@/dominio/falha')
  falhar = (motivo) => buscar.mockReset().mockRejectedValue(new FalhaDoGitHub(motivo))
  ;({ lerAno } = await import('./ano'))
})
afterEach(() => {
  app.ligado = false
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it.each(['inexistente', 'organizacao', 'vazio'] as const)('conta %s: diz o motivo, que não vai mudar em um minuto', async (motivo) => {
  falhar(motivo)
  expect(await lerAno('maria')).toEqual({ motivo })
})

it.each(['limite', 'credencial', 'indisponivel'] as const)('%s: o visitante só sabe que não deu', async (motivo) => {
  falhar(motivo)
  expect(await lerAno('maria')).toEqual({ motivo: 'indisponivel' })
})

it('depois de um limite, passa um minuto sem perguntar nada ao GitHub', async () => {
  falhar('limite')
  await lerAno('maria')
  vi.setSystemTime('2026-12-24T12:00:59Z')
  expect(await lerAno('joao')).toEqual({ motivo: 'indisponivel' })
  expect(buscar).toHaveBeenCalledTimes(1)
  vi.setSystemTime('2026-12-24T12:01:00Z')
  await lerAno('joao')
  expect(buscar).toHaveBeenCalledTimes(2)
})

describe('com o GitHub App', () => {
  const daApi = { ano: 2026, ate: '2026-01-02', dias: [1, 1], privadas: 2, incluiPrivadas: false }
  const comPerfil = { ...daApi, dias: [2, 1], privadas: 3, incluiPrivadas: true }
  const perfil = {
    generated_at: '2026-12-24T12:00:00Z', private_contributions_included: true,
    weeks: [{ first_day: '2025-12-28', contribution_days: [{ weekday: 4, count: 2 }, { weekday: 5, count: 1 }] }],
  }
  beforeEach(() => {
    app.ligado = true
    buscarNaApi.mockReset().mockResolvedValue(daApi)
    buscarCalendario.mockReset().mockResolvedValue(perfil)
  })

  it('conta o que o perfil mostra', async () => {
    expect(await lerAno('maria')).toEqual({ ano: comPerfil })
  })

  it('pede o calendário de novo se ele falhar uma vez', async () => {
    buscarCalendario.mockRejectedValueOnce(new Error('caiu'))
    expect(await lerAno('maria')).toEqual({ ano: comPerfil })
    expect(buscarCalendario).toHaveBeenCalledTimes(2)
  })

  it('abre o filme mesmo sem o calendário do perfil, e avisa no registro', async () => {
    const avisar = vi.spyOn(console, 'warn').mockImplementation(() => {})
    buscarCalendario.mockRejectedValue(new Error('caiu'))
    expect(await lerAno('maria')).toEqual({ ano: daApi })
    expect(avisar).toHaveBeenCalledOnce()
  })

  it('quem não existe para a API não existe, mesmo com o perfil no ar', async () => {
    const { FalhaDoGitHub } = await import('@/dominio/falha')
    buscarNaApi.mockRejectedValue(new FalhaDoGitHub('inexistente'))
    expect(await lerAno('maria')).toEqual({ motivo: 'inexistente' })
  })
})
