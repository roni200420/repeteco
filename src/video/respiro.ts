/**
 * Devolve a vez para a página entre um quadro e outro. O navegador atrasa setTimeout e requestAnimationFrame
 * em aba escondida; mensagens, não.
 */
export function criarRespiro() {
  const canal = new MessageChannel()
  const esperando: (() => void)[] = []
  canal.port1.onmessage = () => esperando.shift()?.()
  return {
    respirar: () => new Promise<void>((pronto) => {
      esperando.push(pronto)
      canal.port2.postMessage(0)
    }),
    encerrar() {
      canal.port1.close()
      esperando.splice(0).forEach((pronto) => pronto())
    },
  }
}
