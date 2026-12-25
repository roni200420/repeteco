import { useEffect } from 'react'

/**
 * Sem um toque, o celular apaga a tela em uns 30 segundos, e o filme tem até 45. O sistema solta a trava sempre que a página
 * some, e ela é pedida de novo na volta.
 */
export function useTelaAcesa(ligada: boolean) {
  useEffect(() => {
    if (!ligada || !('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | null = null, acabou = false
    const pedir = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const nova = await navigator.wakeLock.request('screen')
        if (acabou) await nova.release()
        else trava = nova
      } catch {
        // Bateria fraca ou sem permissão: segue do mesmo jeito.
      }
    }
    document.addEventListener('visibilitychange', pedir)
    void pedir()
    return () => {
      acabou = true
      document.removeEventListener('visibilitychange', pedir)
      trava?.release().catch(() => {})
    }
  }, [ligada])
}
