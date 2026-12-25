import { FalhaDoGitHub, type MotivoDaFalha } from '@/dominio/falha'
import { EDICAO } from '@/dominio/marca'
import { resumir } from '@/dominio/resumo'
import { SEGUNDOS_POR_COMPASSO } from '@/dominio/roteiro'
import type { AnoDeCodigo, CenaNoTempo, Resumo } from '@/dominio/tipos'
import { Filme } from '@/filme/Filme'
import { Tocador, type EstadoDoTocador } from '@/filme/Tocador'
import { calibrar, larguraInicial, menor } from '@/filme/calibrar'
import { coresDaPessoa, type Cores } from '@/filme/cores'
import { gravarImagem, type Formato } from '@/filme/imagem'
import { carregarFoto, fotoDeReserva, type Foto } from '@/filme/motor/foto'
import { carregarFontes } from '@/filme/motor/letras'
import { comporMusica } from '@/musica'
import type { AndamentoDoVideo } from '@/video/exportar'
import { ouCancelar } from '@/video/falha'
import { carregarAno } from './carregarAno'

export type MotivoDaSessao = MotivoDaFalha | 'semWebgl'

export interface EstadoDaSessao {
  etapa: 'carregando' | 'pronta' | 'falha'
  /** Quanto da abertura já passou, de 0 a 1. */
  fracao: number
  motivo: MotivoDaSessao | null
  ano: AnoDeCodigo | null
  resumo: Resumo | null
  cores: Cores | null
  cenas: CenaNoTempo[]
  tocador: EstadoDoTocador
  /** A tela do filme está emprestada para um vídeo ou uma imagem. */
  gravando: boolean
  /** O vídeo pronto. Ele sobrevive a um reinício da placa de vídeo e a uma ida à página inicial. */
  video: File | null
  /** A placa de vídeo reiniciou no meio de uma gravação. */
  cortada: boolean
}

const VAZIO: EstadoDaSessao = {
  etapa: 'carregando', fracao: 0, motivo: null, ano: null, resumo: null, cores: null, cenas: [],
  tocador: { tocando: false, comSom: true, cena: 0, terminou: false }, gravando: false, video: null, cortada: false,
}

/** A música atrasada entra com o filme andando. Ninguém espera por ela mais do que isto. */
const ESPERA_PELA_MUSICA = 6_000
/** Se a placa de vídeo cai mais vezes do que isto antes de o filme abrir, este aparelho não aguenta. */
const QUEDAS_ACEITAS = 2

/** Carrega o ano de uma pessoa, monta o filme e o toca. A página só mostra o estado daqui. */
export class Sessao {
  #estado = VAZIO
  #ouvintes = new Set<() => void>()
  #controle: AbortController | null = null
  #filme: Filme | null = null
  #tocador: Tocador | null = null
  #tela: HTMLCanvasElement | null = null
  #musica: Promise<AudioBuffer | null> | null = null
  /** O ano e a foto ficam guardados: quando o computador acorda, a placa de vídeo volta antes da rede. */
  #ano: AnoDeCodigo | null = null
  #foto: Foto | null = null
  #quedas = 0

  constructor(readonly login: string) {}

  assinar = (ouvinte: () => void) => {
    this.#ouvintes.add(ouvinte)
    return () => { this.#ouvintes.delete(ouvinte) }
  }

  ler = () => this.#estado

  get tela() {
    return this.#tela
  }

  /** O filme é desenhado em uma tela nova, dentro da moldura. O progresso é o da cena em cartaz, de 0 a 1, a cada quadro. */
  async abrir(moldura: HTMLElement, aoAvancar: (progresso: number) => void) {
    this.fechar()
    const controle = (this.#controle = new AbortController())
    const vale = <T>(valor: T): T => {
      controle.signal.throwIfAborted()
      return valor
    }
    const { video, gravando, tocador: { comSom } } = this.#estado
    // Quem tirou o som continua sem ele quando o filme reabre.
    this.#mudar({ ...VAZIO, tocador: { ...VAZIO.tocador, comSom }, video, cortada: gravando })
    try {
      const ano = (this.#ano ??= vale(await carregarAno(this.login, EDICAO, controle.signal)))
      this.#mudar({ fracao: 0.4 })
      const [foto] = vale(await Promise.all([
        this.#foto ?? carregarFoto(ano.foto).then((foto) => (this.#foto = foto), () => fotoDeReserva(ano.login)),
        carregarFontes(),
      ]))
      this.#mudar({ fracao: 0.5, ano, resumo: resumir(ano), cores: coresDaPessoa(foto.pixels, ano.linguagens) })

      const tela = (this.#tela = document.createElement('canvas'))
      // A placa de vídeo reinicia quando o computador dorme ou o celular fica sem memória. O filme volta do começo.
      tela.addEventListener('webglcontextlost', () => {
        if (this.#tela !== tela) return
        if (++this.#quedas > QUEDAS_ACEITAS) this.#falhar('semWebgl')
        else void this.abrir(moldura, aoAvancar)
      })
      const filme = (this.#filme = new Filme(tela, ano, foto, larguraInicial(moldura.clientWidth)))
      this.#mudar({ cenas: filme.cenas })
      const musica = (this.#musica = comporMusica(ano, filme.cenas).catch((erro) => {
        console.warn('O filme vai tocar sem música', erro)
        return null
      }))

      await filme.preparar((fracao) => {
        if (!controle.signal.aborted) this.#mudar({ fracao: 0.5 + fracao * 0.35 })
      })
      vale(null)
      calibrar(filme, tela)
      this.#mudar({ fracao: 0.9 })
      vale(await Promise.race([musica, new Promise((pronto) => setTimeout(pronto, ESPERA_PELA_MUSICA))]))

      const tocador = new Tocador({
        cenas: filme.cenas,
        desenhar: (segundos) => filme.desenhar(segundos),
        aoMudar: (estado) => this.#mudar({ tocador: estado }),
        aoAvancar: (_, progresso) => aoAvancar(progresso),
        aoEngasgar: () => filme.redimensionar(menor(filme.largura)),
      })
      tocador.usarSom(comSom)
      this.#tocador = tocador
      // Com a aba escondida ou o celular bloqueado o filme para. Senão a música seguiria sozinha.
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.pausar() }, { signal: controle.signal })
      void musica.then((pronta) => { if (pronta && this.#tocador === tocador) tocador.receberMusica(pronta) })
      tocador.mostrar()
      // Só agora: antes da capa, a tela guarda a última cena que a calibragem desenhou.
      moldura.prepend(tela)
      this.#quedas = 0
      this.#mudar({ etapa: 'pronta', fracao: 1 })
    } catch (erro) {
      // Se a placa caiu no meio da montagem, o erro chega antes do aviso dela, e é o aviso que reabre o filme.
      if (this.#tela) await new Promise((pronto) => setTimeout(pronto, 1000))
      if (!controle.signal.aborted) this.#falhar(motivoDe(erro))
    }
  }

  #falhar(motivo: MotivoDaSessao) {
    this.fechar()
    this.#mudar({ etapa: 'falha', motivo, gravando: false })
  }

  fechar() {
    this.#controle?.abort()
    this.#tocador?.encerrar()
    this.#filme?.encerrar()
    this.#tela?.remove()
    this.#controle = this.#tocador = this.#filme = this.#tela = this.#musica = null
  }

  tocar = () => this.#livre?.tocar()
  pausar = () => this.#livre?.pausar()
  proxima = () => this.#livre?.proxima()
  anterior = () => this.#livre?.anterior()
  irParaCena = (indice: number) => this.#livre?.irParaCena(indice)
  alternarSom = () => this.#livre?.usarSom(!this.#estado.tocador.comSom)
  alternar = () => {
    const { tocando, terminou } = this.#estado.tocador
    if (tocando) this.pausar()
    if (!tocando || terminou) this.tocar()
  }

  /** O filme inteiro em MP4, com a música. Enquanto isso a tela mostra os quadros que estão sendo gravados. */
  async gravarVideo(sinal: AbortSignal, aoAvancar: (andamento: AndamentoDoVideo) => void): Promise<File> {
    const video = await this.#gravar(async (filme, { login, nome, ano }) => {
      const [{ exportarVideo }, audio] = await ouCancelar(Promise.all([import('@/video/exportar'), this.#musica]), sinal)
      const cortes = filme.cenas.map(({ inicio }) => inicio * SEGUNDOS_POR_COMPASSO)
      return filme.gravar((tela, desenhar) => exportarVideo({
        tela, desenhar, duracao: filme.duracao, audio, cortes, sinal, aoAvancar,
        nome: `repeteco-${ano}-${login}.mp4`, titulo: `O ${ano} de ${nome} no GitHub`,
      }))
    })
    this.#mudar({ video })
    return video
  }

  /** A cena em cartaz, do jeito que ela aparece com o filme parado. */
  gravarImagem(formato: Formato): Promise<File> {
    const { cena } = this.#estado.tocador
    return this.#gravar((filme, { login, ano }) =>
      gravarImagem(filme, cena, formato, `repeteco-${ano}-${login}-${filme.cenas[cena].id}-${formato}.jpg`))
  }

  /** Durante uma gravação ninguém mexe no filme. */
  get #livre() {
    return this.#estado.gravando ? null : this.#tocador
  }

  async #gravar<T>(gravacao: (filme: Filme, ano: AnoDeCodigo) => Promise<T>): Promise<T> {
    this.pausar()
    this.#mudar({ gravando: true })
    try {
      return await gravacao(this.#filme!, this.#estado.ano!)
    } finally {
      // Se a placa de vídeo caiu, quem encerra a gravação é o reinício do filme, que conta o que houve.
      if (!this.#tela?.getContext('webgl2')?.isContextLost()) this.#mudar({ gravando: false })
    }
  }

  #mudar(mudanca: Partial<EstadoDaSessao>) {
    this.#estado = { ...this.#estado, ...mudanca }
    this.#ouvintes.forEach((avisar) => avisar())
  }
}

function motivoDe(erro: unknown): MotivoDaSessao {
  if (erro instanceof FalhaDoGitHub) return erro.motivo
  console.error(erro)
  return 'semWebgl'
}
