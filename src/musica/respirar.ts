/** Milissegundos de trabalho seguido antes de devolver a vez à página. */
const FOLEGO = 10

let canal: MessageChannel | undefined
let ultima = 0

/**
 * Deixa a página desenhar e responder se a música já trabalhou demais sem parar. Se não, segue na hora.
 * Uma mensagem, ao contrário de setTimeout, não fica lenta em aba escondida.
 */
export async function respirar() {
  if (performance.now() - ultima < FOLEGO) return
  const { port1, port2 } = (canal ??= new MessageChannel())
  await new Promise((pronto) => {
    // Duas músicas podem esperar ao mesmo tempo, por isso cada espera tem o próprio ouvinte.
    port1.addEventListener('message', pronto, { once: true })
    port1.start()
    port2.postMessage(null)
  })
  ultima = performance.now()
}
