import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import type { MotivoDaFalha } from '@/dominio/falha'

const { buscar } = vi.hoisted(() => ({ buscar: vi.fn() }))
vi.mock('next/cache', () => ({ cacheLife() {}, cacheTag() {} }))
vi.mock('./app', () => ({ appConfigurado: () => null }))
vi.mock('@/github/publico', () => ({ buscarAnoPublico: buscar }))

/** A pausa depois de um limite vale para o servidor inteiro. Cada teste começa com outro servidor. */
let lerAno: typeof import('./ano').lerAno, falhar: (motivo: MotivoDaFalha) => void
beforeEach(async () => {
  vi.resetModules()
  vi.setSystemTime('2026-12-24T12:00:00Z')
  const { FalhaDoGitHub } = await import('@/dominio/falha')
  falhar = (motivo) => buscar.mockReset().mockRejectedValue(new FalhaDoGitHub(motivo))
  ;({ lerAno } = await import('./ano'))
})
afterEach(() => { vi.useRealTimers() })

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
