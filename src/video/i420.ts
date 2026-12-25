import { Gpu } from '@/filme/motor/gpu'
import { criarRespiro } from './respiro'

/**
 * Passa a tela para I420, em BT.709 de faixa limitada, na placa de vídeo. Deixar a conta para o navegador erra a cor:
 * Chrome e Edge no Windows gravam faixa cheia, e celulares e redes sociais esperam a limitada; o Firefox usa os pesos do
 * BT.601 e escreve BT.709 na etiqueta. NV12 daria no mesmo, mas o Firefox não aceita.
 */
export interface LeitorI420 {
  ler(instanteUs: number, duracaoUs: number): Promise<VideoFrame>
  encerrar(): void
}

// Cada pixel do alvo leva quatro bytes: primeiro o plano Y inteiro, depois o Cb e por fim o Cr.
const CONVERTER = `
uniform sampler2D fonte;
out vec4 saida;
const vec3 PESOS = vec3(.2126, .7152, .0722);
vec3 cor(int x, int y) { return texelFetch(fonte, ivec2(x, textureSize(fonte, 0).y - 1 - y), 0).rgb; }
float claridade(int x, int y) { return (16. + 219. * dot(cor(x, y), PESOS)) / 255.; }
vec2 croma(int x, int y) {
  vec3 c = (cor(x, y) + cor(x + 1, y) + cor(x, y + 1) + cor(x + 1, y + 1)) * .25;
  float l = dot(c, PESOS);
  return (128. + 224. * vec2((c.b - l) / 1.8556, (c.r - l) / 1.5748)) / 255.;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), tamanho = textureSize(fonte, 0);
  int x = p.x * 4, y = p.y;
  if (y < tamanho.y) {
    saida = vec4(claridade(x, y), claridade(x + 1, y), claridade(x + 2, y), claridade(x + 3, y));
    return;
  }
  // Uma linha de Cb ou de Cr tem metade da largura, então cabem duas em cada linha do alvo.
  int meia = tamanho.x / 8, linha = (y - tamanho.y) * 2 + p.x / meia, plano = linha / (tamanho.y / 2);
  x = p.x % meia * 8;
  y = linha % (tamanho.y / 2) * 2;
  saida = vec4(croma(x, y)[plano], croma(x + 2, y)[plano], croma(x + 4, y)[plano], croma(x + 6, y)[plano]);
}`

/** Trabalha no contexto da própria tela, que precisa ser WebGL2: levar a imagem a outro contexto dobra o tempo no Firefox. */
export function criarLeitorI420(tela: HTMLCanvasElement): LeitorI420 {
  const { width: largura, height: altura } = tela
  if (largura % 8 || altura % 2) throw new Error('I420 pede largura múltipla de 8 e altura par')
  const gpu = new Gpu(tela), { gl } = gpu
  const converter = gpu.programa('i420', CONVERTER)
  const copia = gpu.alvo(largura, altura, { formato: 'rgba8' })
  const planos = gpu.alvo(largura / 4, altura * 1.5, { formato: 'rgba8' })
  const memoria = gl.createBuffer(), bytes = largura * altura * 1.5
  const respiro = criarRespiro()
  let encerrado = false

  // Quem desenha usa o mesmo contexto. Esta memória ligada atrapalharia as leituras dele.
  const naMemoria = (usar: () => void) => {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, memoria)
    usar()
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  }

  async function esperarPlaca() {
    const cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    for (;;) {
      if (!cerca || encerrado || gl.isContextLost()) throw new Error('A placa de vídeo reiniciou')
      const estado = gl.clientWaitSync(cerca, gl.SYNC_FLUSH_COMMANDS_BIT, 0)
      if (estado === gl.ALREADY_SIGNALED || estado === gl.CONDITION_SATISFIED) break
      if (estado === gl.WAIT_FAILED) throw new Error('A placa de vídeo não respondeu')
      await respiro.respirar()
    }
    gl.deleteSync(cerca)
  }

  return {
    async ler(instanteUs, duracaoUs) {
      // Um recorte que alguém tenha deixado ligado cortaria também esta conta, e o vídeo sairia verde.
      gl.disable(gl.SCISSOR_TEST)
      copia.ligar()
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.blitFramebuffer(0, 0, largura, altura, 0, 0, largura, altura, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gpu.pintar(converter, planos, { fonte: copia })
      naMemoria(() => {
        // Um espaço novo a cada quadro: a placa não para a fila para esperar a leitura do anterior.
        gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ)
        gl.readPixels(0, 0, planos.largura, planos.altura, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      })
      await esperarPlaca()
      const dados = new Uint8Array(bytes)
      naMemoria(() => gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, dados))
      const opcoes: VideoFrameBufferInit & { transfer: ArrayBuffer[] } = {
        format: 'I420', codedWidth: largura, codedHeight: altura, timestamp: instanteUs, duration: duracaoUs,
        colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
        // Entrega a memória em vez de copiar. Os tipos do navegador ainda não conhecem esta opção.
        transfer: [dados.buffer],
      }
      return new VideoFrame(dados, opcoes)
    },
    encerrar() {
      encerrado = true
      respiro.encerrar()
      copia.apagar()
      planos.apagar()
      gl.deleteBuffer(memoria)
      converter.partes.forEach((parte) => gl.deleteShader(parte))
      gl.deleteProgram(converter.programa)
    },
  }
}
