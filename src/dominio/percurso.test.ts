import { describe, expect, it } from 'vitest'
import { semanasNoAno } from './calendario'
import { passoDaSemana, percursoDoAno } from './percurso'
import type { AnoDeCodigo } from './tipos'

/** A cena "ano" tem quatro compassos de dezesseis semicolcheias. */
const SEMICOLCHEIAS = 64

/** Um ano com contribuições só entre dois dias, contados de zero. */
const anoCom = (primeiro: number, total: number, ano = 2026) =>
  ({ ano, dias: Array.from({ length: total }, (_, i) => (i >= primeiro ? 3 : 0)) }) as AnoDeCodigo

describe('percurso do ano', () => {
  it('começa duas semanas antes da primeira contribuição', () => {
    // 20 de abril de 2026 é o dia 109 e cai na semana 16.
    expect(percursoDoAno(anoCom(109, 358))).toMatchObject({ inicio: 14, fim: 51 })
    expect(percursoDoAno(anoCom(0, 358)).inicio).toBe(0)
  })

  it('chega sempre em cima de uma batida e termina antes da cena acabar', () => {
    for (const ano of [2026, 2028]) {
      const tamanho = ano === 2028 ? 366 : 365
      for (let total = 1; total <= tamanho; total += 13) {
        for (let primeiro = 0; primeiro < total; primeiro += 17) {
          const percurso = percursoDoAno(anoCom(primeiro, total, ano))
          expect(percurso.partida % 4).toBe(0)
          expect(passoDaSemana(percurso, percurso.inicio)).toBeGreaterThanOrEqual(8)
          expect(passoDaSemana(percurso, percurso.fim)).toBeLessThan(SEMICOLCHEIAS)
        }
      }
    }
  })

  it('cabe no ano mais comprido, com 54 semanas', () => {
    // 1º de janeiro de 2028 cai num sábado, e o ano é bissexto.
    expect(semanasNoAno(2028)).toBe(54)
    const percurso = percursoDoAno(anoCom(0, 366, 2028))
    expect(passoDaSemana(percurso, percurso.fim)).toBe(61)
  })
})
