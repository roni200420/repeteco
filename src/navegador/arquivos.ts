/** Guardar e compartilhar um arquivo já pronto, seja vídeo ou imagem. */

/** Acima disto o Chromium recusa com NotAllowedError, embora canShare() tenha dito que podia. */
const LIMITE_DO_CHROMIUM = 50 * 1024 * 1024

const MARCAS = {
  instagram: /Instagram/i,
  facebook: /FBAN|FBAV|FB_IAB/i,
  linkedin: /LinkedInApp/i,
  tiktok: /musical_ly|BytedanceWebview|TikTok/i,
  x: /Twitter/i,
  line: /\bLine\//i,
  /** Qualquer outro app do Android. */
  webview: /; wv\)/,
}
export type NavegadorEmbutido = keyof typeof MARCAS

/**
 * O navegador que abre dentro de outro app quase nunca salva ou compartilha arquivos.
 * Mande a pessoa para o navegador de verdade ANTES de gravar, e não depois de meio minuto de espera.
 */
export function navegadorEmbutido(agente = navigator.userAgent): NavegadorEmbutido | null {
  const nomes = Object.keys(MARCAS) as NavegadorEmbutido[]
  return nomes.find((nome) => MARCAS[nome].test(agente)) ?? null
}

/** Um link que sai do app. Só funciona em um <a href> de verdade, tocado pela pessoa. */
export function linkParaForaDoApp(endereco: string, agente = navigator.userAgent): string {
  const { host, pathname, search, protocol } = new URL(endereco)
  const caminho = `${host}${pathname}${search}`
  if (/Android/i.test(agente)) {
    return `intent://${caminho}#Intent;scheme=${protocol.slice(0, -1)};action=android.intent.action.VIEW;` +
      `category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(endereco)};end`
  }
  return /iPhone|iPad|iPod/i.test(agente) ? `x-safari-${protocol}//${caminho}` : endereco
}

export function podeCompartilhar(arquivo: File): boolean {
  if (/Chrom(?:e|ium)\/\d/.test(navigator.userAgent) && arquivo.size > LIMITE_DO_CHROMIUM) return false
  try {
    return navigator.canShare?.({ files: [arquivo] }) ?? false
  } catch {
    return false
  }
}

/**
 * Chame direto do clique, com o arquivo pronto e sem nenhum await antes: o navegador esquece um toque em cinco segundos,
 * então o toque que começou a gravação já não vale. Só o arquivo vai: com texto junto, alguns apps do iPhone ficam
 * com o texto e jogam o arquivo fora.
 */
export async function compartilhar(arquivo: File): Promise<'compartilhado' | 'desistiu' | 'falhou'> {
  try {
    await navigator.share({ files: [arquivo] })
    return 'compartilhado'
  } catch (erro) {
    return erro instanceof DOMException && erro.name === 'AbortError' ? 'desistiu' : 'falhou'
  }
}

export function baixar(arquivo: File) {
  const endereco = URL.createObjectURL(arquivo)
  const link = document.createElement('a')
  link.href = endereco
  link.download = arquivo.name
  document.body.append(link)
  link.click()
  link.remove()
  // O Safari só lê o arquivo depois que o clique termina.
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000)
}
