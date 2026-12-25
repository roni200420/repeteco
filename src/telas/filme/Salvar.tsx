'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { FAIXAS } from '@/dominio/faixas'
import { legendaDoPost } from '@/dominio/legenda'
import { ENDERECO } from '@/dominio/marca'
import type { Formato } from '@/filme/imagem'
import type { EstadoDaSessao, Sessao } from '@/navegador/Sessao'
import { baixar, compartilhar, linkParaForaDoApp, navegadorEmbutido, podeCompartilhar } from '@/navegador/arquivos'
import type { AndamentoDoVideo } from '@/video/exportar'
import { FalhaNoVideo } from '@/video/falha'
import { Icone } from '../Icones'
import { receberFoco } from './receberFoco'
import estilos from './sala.module.css'

const IMAGENS: { formato: Formato; nome: string; sobre: string }[] = [
  { formato: 'story', nome: 'Story', sobre: 'Imagem 9:16' },
  { formato: 'feed', nome: 'Feed', sobre: 'Imagem 4:5' },
]

const SEM_VIDEO = 'Este navegador não consegue gravar o vídeo. Abra esta página no Chrome, no Edge ou no Safari atualizado. As imagens funcionam aqui.'
const PAROU = 'A gravação parou no meio. Deixe esta tela aberta e tente de novo.'

/** No celular o arquivo vai para o menu de compartilhar. No computador, para a pasta de downloads. */
const noDedo = () => matchMedia('(pointer: coarse)').matches

interface Props {
  sessao: Sessao
  estado: EstadoDaSessao
  abrir: () => void
  fechar: () => void
}

export function Salvar({ sessao, estado: { ano, resumo, cenas, tocador, video, gravando, cortada }, abrir, fechar }: Props) {
  const [andamento, setAndamento] = useState<AndamentoDoVideo | null>(null)
  const [aviso, setAviso] = useState(cortada ? PAROU : ''), [copiado, setCopiado] = useState('')
  const controle = useRef<AbortController | null>(null), [tentou, setTentou] = useState(false)
  const [saindo, setSaindo] = useState<Formato | null>(null)
  const embutido = navegadorEmbutido() !== null, gravaVideo = typeof VideoEncoder !== 'undefined'

  // Sair da página no meio da gravação desiste dela.
  useEffect(() => () => controle.current?.abort(), [])

  async function gerarVideo() {
    const { signal } = (controle.current = new AbortController())
    setAviso('')
    setTentou(true)
    setAndamento({ etapa: 'preparando', fracao: 0, faltamMs: null })
    try {
      const arquivo = await sessao.gravarVideo(signal, setAndamento)
      if (!noDedo()) baixar(arquivo)
    } catch (erro) {
      if (signal.aborted) return
      console.error(erro)
      const semSuporte = erro instanceof FalhaNoVideo && erro.motivo === 'sem-suporte'
      setAviso(semSuporte ? SEM_VIDEO : PAROU)
    } finally {
      setAndamento(null)
      // No celular o painel pode ter sido fechado no meio. O vídeo pronto, ou o aviso de que ele não saiu, precisa aparecer.
      if (!signal.aborted) abrir()
    }
  }

  async function gerarImagem(formato: Formato) {
    setAviso('')
    setSaindo(formato)
    try {
      const baixou = await entregar(await sessao.gravarImagem(formato))
      // O menu de compartilhar só abre até cinco segundos depois do toque, e um celular lento passa disso.
      if (baixou && noDedo() && !embutido) setAviso('A imagem foi para a sua pasta de downloads.')
    } catch (erro) {
      console.error(erro)
      setAviso('A imagem não saiu. Recarregue a página e tente de novo.')
    } finally {
      setSaindo(null)
    }
  }

  function escolherCena(indice: number) {
    // O painel que se abriu sozinho no fim do filme fecharia quando o filme saísse do fim.
    abrir()
    sessao.pausar()
    sessao.irParaCena(indice)
  }

  async function copiar(texto: string) {
    setAviso('')
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(texto)
      setTimeout(() => setCopiado((atual) => (atual === texto ? '' : atual)), 2500)
    } catch {
      setAviso(`O navegador não deixou copiar. Selecione e copie daqui: ${texto}`)
    }
  }

  const link = `https://${ENDERECO}/${sessao.login}`, legenda = legendaDoPost(ano!, resumo!)

  return (
    <>
      <div className={estilos.titulo}>
        <h2>Salvar e compartilhar</h2>
        <button type="button" className={estilos.redondo} onClick={fechar} aria-label="Fechar"><Icone nome="fechar" /></button>
      </div>

      {embutido && (
        <p className={estilos.aviso}>
          O navegador deste aplicativo não salva arquivos.{' '}
          <a href={linkParaForaDoApp(location.href)}>Abra no navegador do celular</a> para baixar o vídeo.
        </p>
      )}

      {andamento
        ? <Gravacao andamento={andamento} cancelar={() => controle.current?.abort()} />
        : video
          ? <VideoPronto video={video} />
          : gravaVideo && (
            <button
              ref={tentou ? receberFoco : undefined} type="button" className={estilos.principal} onClick={gerarVideo} disabled={gravando}
            >
              Gerar vídeo
            </button>
          )}

      <label className={estilos.cena}>
        Imagem da cena
        {/* A cena escolhida é a que está na tela. O filme para antes de a lista abrir, senão ela mudaria debaixo do dedo. */}
        <select
          value={tocador.cena} disabled={gravando} onPointerDown={sessao.pausar}
          onChange={(evento) => escolherCena(Number(evento.target.value))}
        >
          {cenas.map(({ id }, i) => <option key={id} value={i}>{FAIXAS[id]}</option>)}
        </select>
      </label>
      <div className={estilos.imagens}>
        {IMAGENS.map(({ formato, nome, sobre }) => (
          <button
            key={formato} type="button" onClick={() => gravando || gerarImagem(formato)}
            // Com `disabled` o botão perderia o foco do teclado enquanto a imagem sai.
            aria-disabled={gravando} aria-label={`Imagem para ${nome}`}
          >
            <i data-formato={formato} />
            <span><strong>{nome}</strong>{saindo === formato ? 'Gerando' : sobre}</span>
          </button>
        ))}
      </div>

      <div className={estilos.copias}>
        <button type="button" className={estilos.secundario} onClick={() => copiar(link)}>{copiado === link ? 'Link copiado' : 'Copiar link'}</button>
        <button type="button" className={estilos.secundario} onClick={() => copiar(legenda)}>{copiado === legenda ? 'Legenda copiada' : 'Copiar legenda'}</button>
      </div>

      <p role="alert" className={estilos.aviso}>{aviso || (!gravaVideo && !embutido && SEM_VIDEO)}</p>
      {!ano!.incluiPrivadas && (
        <p>
          As contribuições privadas só entram se você marcar Private contributions no seu perfil do GitHub. Depois de marcar,
          espere uns 30 minutos e recarregue esta página.
        </p>
      )}
      <p>Este filme não é seu? <Link href="/">Faça o seu Repeteco</Link></p>
    </>
  )
}

function Gravacao({ andamento: { etapa, fracao, faltamMs }, cancelar }: { andamento: AndamentoDoVideo; cancelar: () => void }) {
  const cem = Math.round(fracao * 100)
  return (
    <div ref={receberFoco} tabIndex={-1} className={estilos.gravacao}>
      <p role="status">{etapa === 'finalizando' ? 'Finalizando o vídeo' : etapa === 'gravando' ? 'Gravando o vídeo' : 'Preparando a gravação'}</p>
      <span className={estilos.medidor} role="progressbar" aria-label="Gravação do vídeo" aria-valuenow={cem}>
        <i style={{ scale: `${fracao} 1` }} />
      </span>
      <p>{faltamMs ? `${faltamMs > 1000 ? 'Faltam' : 'Falta'} ${Math.ceil(faltamMs / 1000)} s. ` : ''}Não saia desta tela.</p>
      <button type="button" onClick={cancelar}>Cancelar</button>
    </div>
  )
}

function VideoPronto({ video }: { video: File }) {
  const compartilha = noDedo() && podeCompartilhar(video)
  return (
    <>
      <p ref={receberFoco} tabIndex={-1} role="status">{noDedo() ? 'Seu vídeo está pronto.' : 'O vídeo foi para a sua pasta de downloads.'}</p>
      {compartilha && (
        <button type="button" className={estilos.principal} onClick={() => entregar(video)}>
          <Icone nome="compartilhar" />
          Compartilhar vídeo
        </button>
      )}
      <button type="button" className={compartilha ? estilos.secundario : estilos.principal} onClick={() => baixar(video)}>
        <Icone nome="baixar" />
        {noDedo() ? 'Baixar vídeo' : 'Baixar de novo'}
      </button>
    </>
  )
}

/** Devolve se o arquivo foi para os downloads. */
async function entregar(arquivo: File): Promise<boolean> {
  if (noDedo() && podeCompartilhar(arquivo) && await compartilhar(arquivo) !== 'falhou') return false
  baixar(arquivo)
  return true
}
