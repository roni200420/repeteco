import { describe, expect, it } from 'vitest'
import { semanaDoIndice } from '@/dominio/calendario'
import { passoDaSemana, percursoDoAno } from '@/dominio/percurso'
import { resumir } from '@/dominio/resumo'
import { montarRoteiro, totalDeCompassos } from '@/dominio/roteiro'
import type { AnoDeCodigo } from '@/dominio/tipos'
import { escreverPartitura } from './partitura'

const DIAS_ATE_24_DEZ = 358
const CINCO_NOTAS = [0, 2, 4, 7, 9]

function ano(parcial: Partial<AnoDeCodigo> = {}): AnoDeCodigo {
  return {
    versao: 1,
    ano: 2026,
    login: 'capivara',
    nome: 'Capivara Dev',
    foto: '',
    contaCriadaEm: '2019-03-02',
    ate: '2026-12-24',
    dias: Array.from({ length: DIAS_ATE_24_DEZ }, (_, i) => (i * 7) % 5),
    privadas: 0,
    incluiPrivadas: false,
    linguagens: [{ nome: 'TypeScript', cor: '#3178c6', fatia: 1 }],
    publico: { commits: 0, prs: 0, revisoes: 0, issues: 0, repositorios: 0 },
    ...parcial,
  }
}

const roteiroDe = (pessoa: AnoDeCodigo) => montarRoteiro(pessoa, resumir(pessoa))
const partituraDe = (pessoa: AnoDeCodigo) => escreverPartitura(pessoa, roteiroDe(pessoa))

describe('partitura', () => {
  it('é sempre a mesma para a mesma pessoa e tem outro estilo para outra', () => {
    expect(partituraDe(ano())).toEqual(partituraDe(ano()))
    expect(partituraDe(ano({ login: 'outra-pessoa' })).estilo).not.toEqual(partituraDe(ano()).estilo)
  })

  it('não muda com a caixa do login', () => {
    expect(partituraDe(ano({ login: 'CapiVara' }))).toEqual(partituraDe(ano()))
  })

  it('toca cada semana no passo em que o filme a mostra, e a batida espera a primeira', () => {
    // Quem começou em 20 de abril não atravessa dezesseis semanas vazias.
    // Para quem começou em 10 de outubro, a batida só entra no segundo compasso.
    for (const [primeiroDia, compasso] of [[109, 0], [282, 1]]) {
      const pessoa = ano({ dias: ano().dias.map((n, i) => (i < primeiroDia ? 0 : n)) })
      const { melodia, bumbos } = partituraDe(pessoa), percurso = percursoDoAno(pessoa)
      const cena = roteiroDe(pessoa).find(({ id }) => id === 'ano')!, inicio = cena.inicio * 16
      const noAno = ({ passo }: { passo: number }) => passo >= inicio && passo < inicio + cena.compassos * 16

      const semanas = pessoa.dias.flatMap((n, i) => (n > 0 ? semanaDoIndice(2026, i) : []))
      const esperados = new Set(semanas.map((s) => inicio + passoDaSemana(percurso, s)))
      expect(new Set(melodia.filter(noAno).map((n) => n.passo))).toEqual(esperados)
      expect(bumbos.find(noAno)?.passo).toBe(inicio + percurso.partida)
      expect(Math.floor(percurso.partida / 16)).toBe(compasso)
    }
  })

  it('usa só as cinco notas da escala e guarda a sétima para o acorde final', () => {
    // Um ano que cresce o tempo todo faz os meses passarem da nota mais grave à mais aguda.
    const dias = ano().dias.map((n, i) => n * Math.floor((i / 30) ** 3))
    for (let i = 0; i < 40; i++) {
      const { estilo, melodia, final } = partituraDe(ano({ login: `pessoa-${i}`, dias }))
      for (const { passo, midi } of melodia) {
        expect(passo < final ? CINCO_NOTAS : [...CINCO_NOTAS, 11]).toContain((midi - estilo.tonica) % 12)
      }
    }
  })

  it('fica completa sem a cena dos gêneros e até sem nenhuma contribuição', () => {
    for (const pessoa of [ano({ linguagens: [] }), ano({ linguagens: [], dias: Array(DIAS_ATE_24_DEZ).fill(0) })]) {
      const cenas = roteiroDe(pessoa)
      const { compassos, acordes, impactos, melodia, final, passos } = escreverPartitura(pessoa, cenas)
      expect(cenas.map((c) => c.id)).not.toContain('genero')
      expect(compassos).toHaveLength(totalDeCompassos(cenas) - 2)
      expect(impactos.map((i) => i.passo)).toEqual([...cenas.slice(1).map((c) => c.inicio * 16), final])
      expect(melodia.at(-1)!.passo).toBeGreaterThan(final)
      // Cada acorde começa onde o anterior termina, do começo do filme até o fim.
      expect([...acordes.map((a) => a.passo), passos]).toEqual([0, ...acordes.map((a) => a.passo + a.duracao)])
    }
  })
})
