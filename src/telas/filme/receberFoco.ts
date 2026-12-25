/**
 * Para usar em `ref`. Quando um botão some da tela ao ser acionado, o foco cai no começo da página. Este elemento, que
 * entrou no lugar dele, pega o foco de volta.
 */
export function receberFoco(elemento: HTMLElement | null) {
  if (elemento && document.activeElement === document.body) elemento.focus({ preventScroll: true })
}

/**
 * Quem vem da página inicial pelo teclado chega com o Tab parado no fim da página. O foco passa por este elemento e sai:
 * o próximo Tab continua daqui, e o botão de tocar ainda pode receber o foco.
 */
export function receberTab(elemento: HTMLElement | null) {
  if (!elemento || document.activeElement !== document.body) return
  elemento.focus({ preventScroll: true })
  elemento.blur()
}
