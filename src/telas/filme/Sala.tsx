'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { EDICAO } from '@/dominio/marca'
import type { Cores } from '@/filme/cores'
import { Sessao } from '@/navegador/Sessao'
import { Icone } from '../Icones'
import { Marca } from '../Marca'
import { Parede } from '../Parede'
import { Espera } from './Espera'
import { Falha } from './Falha'
import { ListaDeFaixas, Trechos } from './Faixas'
import { ResumoFalado } from './ResumoFalado'
import { Salvar } from './Salvar'
import { receberFoco, receberTab } from './receberFoco'
import { useTeclado } from './useTeclado'
import { useTelaAcesa } from './useTelaAcesa'
import { useToque } from './useToque'
import estilos from './sala.module.css'

/** Onde o filme de uma pessoa toca. */
export function Sala({ login }: { login: string }) {
  const [sessao] = useState(() => new Sessao(login))
  const estado = useSyncExternalStore(sessao.assinar, sessao.ler, sessao.ler)
  const { etapa, fracao, motivo, ano, resumo, cores, cenas, gravando, tocador } = estado
  const raiz = useRef<HTMLDivElement>(null), moldura = useRef<HTMLDivElement>(null), abridor = useRef<HTMLButtonElement>(null)
  const [painel, setPainel] = useState<'aberto' | 'fechado' | null>(null)
  const pronta = etapa === 'pronta'
  // Quem já abriu as opções de salvar e escolheu a capa não volta para a estreia: ela esconde o botão que as abre.
  const estreia = pronta && !gravando && !tocador.tocando && tocador.cena === 0 && painel === null
  // No celular as opções de salvar aparecem sozinhas no fim do filme, e também quando uma gravação foi cortada.
  const aberto = painel ? painel === 'aberto' : tocador.terminou || estado.cortada

  useEffect(() => {
    // Quem volta para uma página que tinha falhado não encontra a moldura, só o aviso.
    if (!moldura.current) return location.reload()
    // O progresso vai direto para o CSS: ele muda a cada quadro e o React não precisa saber.
    void sessao.abrir(moldura.current, (progresso) => raiz.current?.style.setProperty('--progresso', progresso.toFixed(4)))
    return () => sessao.fechar()
  }, [sessao])

  // A parede só acende com o filme pronto, e descansa durante a gravação: a placa de vídeo fica toda para o vídeo.
  const fonte = useCallback(() => (sessao.ler().etapa === 'pronta' && !sessao.ler().gravando ? sessao.tela : null), [sessao])
  const fecharPainel = useCallback(() => {
    setPainel('fechado')
    // Quem estava no painel pelo teclado volta para o botão que o abriu, e não para o começo da página.
    if (document.activeElement?.closest('aside')) abridor.current?.focus()
  }, [])
  useTeclado(sessao, pronta, fecharPainel)
  useTelaAcesa(gravando || tocador.tocando)
  const toque = useToque(sessao, pronta && !gravando, aberto ? fecharPainel : null)

  if (motivo) return <Falha login={login} motivo={motivo} tentarDeNovo={() => location.reload()} />

  const acao = tocador.terminou ? 'Tocar de novo' : tocador.tocando ? 'Pausar' : 'Tocar'
  const botaoDeSom = (
    <button
      type="button" className={estilos.redondo} onClick={sessao.alternarSom} disabled={gravando}
      aria-label={tocador.comSom ? 'Tirar o som' : 'Ligar o som'}
    >
      <Icone nome={tocador.comSom ? 'som' : 'mudo'} />
    </button>
  )

  return (
    <div ref={raiz} className={estilos.sala} style={cores ? variaveis(cores) : undefined} data-pronta={pronta || undefined} data-gravando={gravando || undefined}>
      <h1 className="so-leitor">O {EDICAO} de {ano?.nome ?? `@${login}`} no GitHub</h1>
      <p role="status" className="so-leitor">{pronta && <span ref={receberTab} tabIndex={-1}>O filme está pronto.</span>}</p>
      <header className={estilos.topo}>
        <Link href="/" aria-label="Repeteco, página inicial"><Marca /></Link>
      </header>

      {ano && (
        <section className={estilos.disco} aria-label="Faixas do filme">
          <p className={estilos.nome}><bdi>{ano.nome}</bdi></p>
          <p>{EDICAO} no GitHub</p>
          <ListaDeFaixas cenas={cenas} atual={tocador.cena} escolher={sessao.irParaCena} />
          <div className={estilos.transporte} data-escondido={!pronta || estreia || undefined}>
            <button ref={estreia ? undefined : receberFoco} type="button" className={estilos.tocar} onClick={sessao.alternar} disabled={gravando}>
              <Icone nome={acao === 'Pausar' ? 'pausar' : 'tocar'} />
              {acao}
            </button>
            {botaoDeSom}
          </div>
        </section>
      )}

      <main className={estilos.palco}>
        <Parede fonte={fonte} />
        <div ref={moldura} className={estilos.moldura} {...toque}>
          {!pronta && <Espera login={login} fracao={fracao} />}
          {pronta && <Trechos cenas={cenas} atual={tocador.cena} />}
          {estreia && (
            <button type="button" className={estilos.estreia} onClick={sessao.tocar}>
              <Icone nome="tocar" />
              Tocar
            </button>
          )}
        </div>
        {ano && resumo && <ResumoFalado ano={ano} resumo={resumo} />}
        {pronta && !estreia && (
          <div className={estilos.barra}>
            <button ref={receberFoco} type="button" className={estilos.redondo} onClick={sessao.alternar} disabled={gravando} aria-label={acao}>
              <Icone nome={acao === 'Pausar' ? 'pausar' : 'tocar'} />
            </button>
            {botaoDeSom}
            <button ref={abridor} type="button" className={estilos.salvar} onClick={() => setPainel('aberto')} aria-expanded={aberto}>
              {gravando ? 'Ver a gravação' : 'Salvar e compartilhar'}
            </button>
          </div>
        )}
      </main>

      {pronta && (
        <aside className={estilos.painel} data-aberto={aberto || undefined} aria-label="Salvar e compartilhar">
          <Salvar sessao={sessao} estado={estado} abrir={() => setPainel('aberto')} fechar={fecharPainel} />
        </aside>
      )}
    </div>
  )
}

const variaveis = (cores: Cores) =>
  Object.fromEntries(Object.entries(cores).map(([nome, cor]) => [`--${nome}`, cor])) as CSSProperties
