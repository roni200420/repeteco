import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Sessao } from './Sessao'

/** Uma tela de mentira que perde a placa de vídeo como a de verdade: o aviso só chega depois do erro. */
class Tela extends EventTarget {
  #caiu = false
  getContext = () => ({ isContextLost: () => this.#caiu })
  cair() {
    this.#caiu = true
    setTimeout(() => this.dispatchEvent(new Event('webglcontextlost')))
  }
  remove() {}
}

const { quedas } = vi.hoisted(() => ({ quedas: { restam: 0 } }))
vi.mock('@/filme/Filme', () => ({
  Filme: class {
    cenas = [{ id: 'capa', inicio: 0, compassos: 2 }]
    duracao = 6
    largura = 540
    constructor(readonly tela: Tela) {}
    async preparar() {
      if (quedas.restam-- <= 0) return
      this.tela.cair()
      throw new Error('Alvo de desenho recusado')
    }
    desenhar() {}
    redimensionar() {}
    encerrar() {}
  },
}))
vi.mock('@/filme/calibrar', () => ({ calibrar() {}, larguraInicial: () => 540, menor: (l: number) => l }))
vi.mock('@/filme/cores', () => ({ coresDaPessoa: () => ({}) }))
vi.mock('@/filme/imagem', () => ({
  async gravarImagem({ tela }: { tela: Tela }) {
    if (quedas.restam-- <= 0) return
    tela.cair()
    throw new Error('A placa de vídeo reiniciou')
  },
}))
vi.mock('@/filme/motor/foto', () => ({ carregarFoto: async () => ({}), fotoDeReserva: () => ({}) }))
vi.mock('@/filme/motor/letras', () => ({ carregarFontes: async () => {} }))
vi.mock('@/musica', () => ({ comporMusica: async () => null }))
vi.mock('./carregarAno', () => ({
  carregarAno: async () => ({ ano: 2026, contaCriadaEm: '2020-01-01', ate: '2026-12-24', dias: [1], privadas: 0, linguagens: [] }),
}))

let telas: Tela[]
beforeEach(() => {
  telas = []
  quedas.restam = 0
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => {
      telas.push(new Tela())
      return telas.at(-1)
    },
  }))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const moldura = { clientWidth: 400, prepend() {} } as unknown as HTMLElement
const parar = (sessao: Sessao) => vi.waitFor(() => expect(sessao.ler().etapa).not.toBe('carregando'))
/** Deixa passar os avisos da placa que ainda estiverem na fila. */
const assentar = async (sessao: Sessao) => {
  await new Promise((pronto) => setTimeout(pronto, 20))
  await parar(sessao)
}

it('recomeça sozinha quando a placa de vídeo cai enquanto o filme é montado', async () => {
  quedas.restam = 2
  const sessao = new Sessao('maria')
  await sessao.abrir(moldura, () => {})
  await assentar(sessao)
  expect(sessao.ler()).toMatchObject({ etapa: 'pronta', motivo: null })
  expect(telas).toHaveLength(3)
})

it('desiste na terceira queda antes de abrir', async () => {
  quedas.restam = 9
  const sessao = new Sessao('maria')
  await sessao.abrir(moldura, () => {})
  await assentar(sessao)
  expect(sessao.ler()).toMatchObject({ etapa: 'falha', motivo: 'semWebgl' })
  expect(telas).toHaveLength(3)
})

it('conta que a gravação foi cortada quando a placa de vídeo cai no meio dela', async () => {
  const sessao = new Sessao('maria')
  await sessao.abrir(moldura, () => {})
  quedas.restam = 1
  await expect(sessao.gravarImagem('story')).rejects.toThrow()
  await assentar(sessao)
  expect(sessao.ler()).toMatchObject({ etapa: 'pronta', cortada: true, gravando: false })

  await sessao.gravarImagem('story')
  expect(sessao.ler().gravando).toBe(false)
})

it('reabre sem som para quem tirou o som', async () => {
  const sessao = new Sessao('maria')
  await sessao.abrir(moldura, () => {})
  sessao.alternarSom()
  expect(sessao.ler().tocador.comSom).toBe(false)
  telas[0].cair()
  await assentar(sessao)
  expect(telas).toHaveLength(2)
  expect(sessao.ler()).toMatchObject({ etapa: 'pronta', tocador: { comSom: false } })
})
