import { afterEach, describe, expect, it, vi } from 'vitest'
import { compartilhar, linkParaForaDoApp, navegadorEmbutido, podeCompartilhar } from './arquivos'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.0.0 Mobile Safari/537.36'
const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36'
const SAFARI = `${IPHONE} Version/27.0 Mobile/15E148 Safari/604.1`
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:155.0) Gecko/20100101 Firefox/155.0'

afterEach(() => vi.unstubAllGlobals())

describe('navegadorEmbutido', () => {
  it.each([
    ['instagram', `${IPHONE} Mobile/22A3354 Instagram 410.0.0.29.70 (iPhone17,1; iOS 27_0; pt_BR)`],
    ['instagram', `${ANDROID} Instagram 410.0.0.29.70 Android (36/16; 420dpi; Google; Pixel 9)`],
    ['facebook', `${IPHONE} Mobile/22A3354 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBDV/iPhone17,1]`],
    ['facebook', `${ANDROID} [FB_IAB/FB4A;FBAV/520.0.0.38.101;]`],
    ['linkedin', `${IPHONE} Mobile/22A3354 [LinkedInApp]/9.31.5678`],
    ['tiktok', `${ANDROID} musical_ly_2024 BytedanceWebview/d8a21c6`],
    ['x', `${IPHONE} Mobile/22A3354 Twitter for iPhone/10.80`],
    ['line', `${IPHONE} Mobile/22A3354 Safari Line/15.1.0`],
    ['webview', ANDROID],
  ])('reconhece %s', (nome, agente) => {
    expect(navegadorEmbutido(agente)).toBe(nome)
  })

  it.each([CHROME, SAFARI, FIREFOX])('deixa passar o navegador de verdade', (agente) => {
    expect(navegadorEmbutido(agente)).toBeNull()
  })
})

describe('linkParaForaDoApp', () => {
  const endereco = 'https://repeteco.example/maria?de=story'

  it('abre no navegador padrão do Android, no Safari do iPhone, e não mexe no resto', () => {
    expect(linkParaForaDoApp(endereco, ANDROID)).toBe(
      'intent://repeteco.example/maria?de=story#Intent;scheme=https;action=android.intent.action.VIEW;' +
      'category=android.intent.category.BROWSABLE;S.browser_fallback_url=https%3A%2F%2Frepeteco.example%2Fmaria%3Fde%3Dstory;end')
    expect(linkParaForaDoApp(endereco, SAFARI)).toBe('x-safari-https://repeteco.example/maria?de=story')
    expect(linkParaForaDoApp(endereco, FIREFOX)).toBe(endereco)
  })
})

describe('podeCompartilhar', () => {
  const MIB = 1024 * 1024
  const com = (size: number) => ({ size }) as File
  const usar = (userAgent: string, canShare?: () => boolean) => vi.stubGlobal('navigator', { userAgent, canShare })

  it('respeita os 50 MiB do Chromium, que diz que pode e depois recusa', () => {
    usar(CHROME, () => true)
    expect(podeCompartilhar(com(50 * MIB))).toBe(true)
    expect(podeCompartilhar(com(50 * MIB + 1))).toBe(false)
  })

  it('não inventa limite para os outros', () => {
    usar(SAFARI, () => true)
    expect(podeCompartilhar(com(90 * MIB))).toBe(true)
  })

  it('diz não quando o navegador não compartilha arquivos', () => {
    usar(FIREFOX)
    expect(podeCompartilhar(com(MIB))).toBe(false)
    usar(CHROME, () => false)
    expect(podeCompartilhar(com(MIB))).toBe(false)
    usar(CHROME, () => { throw new TypeError('files') })
    expect(podeCompartilhar(com(MIB))).toBe(false)
  })
})

describe('compartilhar', () => {
  const arquivo = new File(['x'], 'repeteco.mp4', { type: 'video/mp4' })
  const responder = (share: () => Promise<void>) => vi.stubGlobal('navigator', { share: vi.fn(share) })

  it('manda só o arquivo e separa quem desistiu de quem teve problema', async () => {
    responder(async () => {})
    expect(await compartilhar(arquivo)).toBe('compartilhado')
    expect(navigator.share).toHaveBeenCalledWith({ files: [arquivo] })
    responder(async () => { throw new DOMException('Share canceled', 'AbortError') })
    expect(await compartilhar(arquivo)).toBe('desistiu')
    responder(async () => { throw new DOMException('Permission denied', 'NotAllowedError') })
    expect(await compartilhar(arquivo)).toBe('falhou')
  })
})
