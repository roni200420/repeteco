/** Camada fina sobre o WebGL2: programas, texturas, alvos de desenho e o triângulo que cobre a tela. */

export interface Textura {
  readonly textura: WebGLTexture
  largura: number
  altura: number
}

/** Uma textura em que se pode desenhar. */
export interface Alvo extends Textura {
  ligar(): void
  /** Junta as amostras e refaz as versões reduzidas, quando existem. */
  resolver(): void
  apagar(): void
}

export interface TexturaEditavel extends Textura {
  /** Troca o conteúdo por outro desenho. */
  trocar(fonte: TexImageSource): void
  /** Troca o conteúdo por números, no mesmo tamanho. */
  enviar(dados: ArrayBufferView): void
  apagar(): void
}

export type Valor = number | boolean | ArrayLike<number> | Textura
export type Valores = Record<string, Valor>

export interface Programa {
  readonly nome: string
  readonly programa: WebGLProgram
  readonly partes: [WebGLShader, WebGLShader]
  uniformes: Map<string, { local: WebGLUniformLocation; tipo: number; tamanho: number }> | null
}

type Formato = 'rgba8' | 'srgb8' | 'rgba16f'

interface OpcoesDeTextura {
  formato?: Formato
  /** Versões reduzidas, para ler de longe sem serrilhar. */
  reducoes?: boolean
  suave?: boolean
  /** Multiplica a cor pela opacidade ao enviar. */
  premultiplicada?: boolean
}

const CABECALHO = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uAlvo;
`

/** Todo fragmento raciocina no palco de 1080 × 1920, com y para baixo, qualquer que seja a resolução real. */
const DO_FRAGMENTO = `
vec2 noPalco() { return vec2(gl_FragCoord.x, uAlvo.y - gl_FragCoord.y) * (1080. / uAlvo.x); }
vec2 uvDoAlvo() { return gl_FragCoord.xy / uAlvo; }
`

const TELA_CHEIA = `
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

export class Gpu {
  readonly gl: WebGL2RenderingContext
  readonly tela: HTMLCanvasElement
  #semVertices: WebGLVertexArrayObject
  #programas: Programa[] = []
  #paralelo: { COMPLETION_STATUS_KHR: number } | null
  #anisotropia: EXT_texture_filter_anisotropic | null
  #alvo: [number, number] = [1, 1]

  constructor(tela: HTMLCanvasElement) {
    const gl = tela.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
      // O gravador de vídeo e as imagens leem a tela depois do desenho.
      preserveDrawingBuffer: true,
    })
    if (!gl) throw new Error('Este navegador não tem WebGL2')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      throw new Error('Esta placa de vídeo não desenha em ponto flutuante')
    }
    this.gl = gl
    this.tela = tela
    this.#paralelo = gl.getExtension('KHR_parallel_shader_compile')
    this.#anisotropia = gl.getExtension('EXT_texture_filter_anisotropic')
    this.#semVertices = gl.createVertexArray()
  }

  /** Só dispara a compilação. O resultado é conferido no primeiro uso, ou em `compilar`. */
  programa(nome: string, fragmento: string, vertice = TELA_CHEIA): Programa {
    const { gl } = this
    const parte = (tipo: number, fonte: string) => {
      const shader = gl.createShader(tipo)!
      gl.shaderSource(shader, fonte)
      gl.compileShader(shader)
      return shader
    }
    const partes: Programa['partes'] = [
      parte(gl.VERTEX_SHADER, CABECALHO + vertice),
      parte(gl.FRAGMENT_SHADER, CABECALHO + DO_FRAGMENTO + fragmento),
    ]
    const programa = gl.createProgram()
    partes.forEach((p) => gl.attachShader(programa, p))
    gl.linkProgram(programa)
    const novo: Programa = { nome, programa, partes, uniformes: null }
    this.#programas.push(novo)
    return novo
  }

  /** Espera a placa terminar de compilar sem travar a página. */
  async compilar(aoAvancar?: (fracao: number) => void): Promise<void> {
    const { gl } = this
    const falta = () => this.#programas.filter((p) =>
      !p.uniformes && this.#paralelo && !gl.getProgramParameter(p.programa, this.#paralelo.COMPLETION_STATUS_KHR)).length
    for (let n = falta(); n > 0; n = falta()) {
      aoAvancar?.(1 - n / this.#programas.length)
      await new Promise((pronto) => setTimeout(pronto, 30))
    }
    this.#programas.forEach((p) => this.#conferir(p))
    aoAvancar?.(1)
  }

  #conferir(p: Programa) {
    if (p.uniformes) return p.uniformes
    const { gl } = this
    if (!gl.getProgramParameter(p.programa, gl.LINK_STATUS)) {
      const motivos = [...p.partes.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p.programa)]
      throw new Error(`Shader "${p.nome}": ${motivos.filter(Boolean).join('\n').slice(0, 800)}`)
    }
    p.uniformes = new Map()
    const total = gl.getProgramParameter(p.programa, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < total; i++) {
      const { name, type, size } = gl.getActiveUniform(p.programa, i)!
      const local = gl.getUniformLocation(p.programa, name)
      if (local) p.uniformes.set(name.replace(/\[0\]$/, ''), { local, tipo: type, tamanho: size })
    }
    return p.uniformes
  }

  usar(p: Programa, valores: Valores) {
    const { gl } = this
    const uniformes = this.#conferir(p)
    gl.useProgram(p.programa)
    let unidade = 0
    for (const [nome, { local, tipo, tamanho }] of uniformes) {
      const valor = nome === 'uAlvo' ? this.#alvo : valores[nome]
      if (valor === undefined) throw new Error(`Shader "${p.nome}": faltou o valor de ${nome}`)
      const lista = valor as Float32List
      switch (tipo) {
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0 + unidade)
          gl.bindTexture(gl.TEXTURE_2D, (valor as Textura).textura)
          gl.uniform1i(local, unidade++)
          break
        case gl.FLOAT:
          if (tamanho > 1) gl.uniform1fv(local, lista)
          else gl.uniform1f(local, Number(valor))
          break
        case gl.INT:
        case gl.BOOL:
          gl.uniform1i(local, Number(valor))
          break
        case gl.FLOAT_VEC2: gl.uniform2fv(local, lista); break
        case gl.FLOAT_VEC3: gl.uniform3fv(local, lista); break
        case gl.FLOAT_VEC4: gl.uniform4fv(local, lista); break
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(local, false, lista); break
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(local, false, lista); break
        default: throw new Error(`Shader "${p.nome}": tipo inesperado em ${nome}`)
      }
    }
  }

  textura(fonte: TexImageSource | { largura: number; altura: number; dados?: ArrayBufferView }, opcoes: OpcoesDeTextura = {}): TexturaEditavel {
    const { gl } = this
    const { formato = 'rgba8', reducoes = false, suave = true, premultiplicada = false } = opcoes
    const textura = gl.createTexture()
    const [interno, tipo] = this.#formato(formato, 'dados')
    const preparar = () => {
      gl.bindTexture(gl.TEXTURE_2D, textura)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplicada)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    }
    const concluir = () => {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      if (reducoes) gl.generateMipmap(gl.TEXTURE_2D)
    }

    preparar()
    let largura: number, altura: number
    if ('largura' in fonte) {
      ;({ largura, altura } = fonte)
      gl.texImage2D(gl.TEXTURE_2D, 0, interno, largura, altura, 0, gl.RGBA, tipo, fonte.dados ?? null)
    } else {
      ;[largura, altura] = tamanhoDe(fonte)
      gl.texImage2D(gl.TEXTURE_2D, 0, interno, gl.RGBA, tipo, fonte)
    }
    concluir()
    this.#filtrar(suave, reducoes)

    return {
      textura, largura, altura,
      trocar(nova) {
        preparar()
        const [l, a] = tamanhoDe(nova)
        if (l === this.largura && a === this.altura) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, tipo, nova)
        else gl.texImage2D(gl.TEXTURE_2D, 0, interno, gl.RGBA, tipo, nova)
        ;[this.largura, this.altura] = [l, a]
        concluir()
      },
      enviar(dados) {
        preparar()
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.largura, this.altura, gl.RGBA, tipo, dados)
        concluir()
      },
      apagar: () => gl.deleteTexture(textura),
    }
  }

  /** `amostras` suaviza as bordas de malhas; `profundidade` esconde o que está atrás. */
  alvo(largura: number, altura: number, opcoes: { formato?: Formato; reducoes?: boolean; amostras?: number; profundidade?: boolean } = {}): Alvo {
    const { gl } = this
    const { formato = 'rgba16f', reducoes = false, amostras = 0, profundidade = false } = opcoes
    const textura = gl.createTexture()
    const [interno, tipo] = this.#formato(formato, 'desenho')
    gl.bindTexture(gl.TEXTURE_2D, textura)
    gl.texImage2D(gl.TEXTURE_2D, 0, interno, largura, altura, 0, gl.RGBA, tipo, null)
    this.#filtrar(true, reducoes)

    const buffers: WebGLRenderbuffer[] = []
    const anexar = (ponto: number, formatoInterno: number, n: number) => {
      const buffer = gl.createRenderbuffer()
      buffers.push(buffer)
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, formatoInterno, largura, altura)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, ponto, gl.RENDERBUFFER, buffer)
    }

    const final = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, final)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textura, 0)
    let desenho = final
    if (amostras > 0) {
      const suportadas = gl.getInternalformatParameter(gl.RENDERBUFFER, interno, gl.SAMPLES) as Int32Array | null
      const n = Math.min(amostras, suportadas?.[0] ?? 0)
      desenho = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, desenho)
      anexar(gl.COLOR_ATTACHMENT0, interno, n)
      if (profundidade) anexar(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, n)
    } else if (profundidade) anexar(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Alvo de desenho recusado')

    return {
      textura, largura, altura,
      ligar: () => this.#ligar(desenho, largura, altura),
      resolver: () => {
        if (desenho !== final) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, desenho)
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, final)
          gl.blitFramebuffer(0, 0, largura, altura, 0, 0, largura, altura, gl.COLOR_BUFFER_BIT, gl.NEAREST)
        }
        if (reducoes) {
          gl.bindTexture(gl.TEXTURE_2D, textura)
          gl.generateMipmap(gl.TEXTURE_2D)
        }
      },
      apagar: () => {
        gl.deleteTexture(textura)
        gl.deleteFramebuffer(final)
        if (desenho !== final) gl.deleteFramebuffer(desenho)
        buffers.forEach((b) => gl.deleteRenderbuffer(b))
      },
    }
  }

  ligarTela() {
    this.#ligar(null, this.tela.width, this.tela.height)
  }

  #ligar(destino: WebGLFramebuffer | null, largura: number, altura: number) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, destino)
    this.gl.viewport(0, 0, largura, altura)
    this.#alvo = [largura, altura]
  }

  /** Roda um fragmento em cada pixel do alvo. Sem alvo, desenha na tela. */
  pintar(p: Programa, destino: Alvo | null, valores: Valores, { resolver = true } = {}) {
    const { gl } = this
    if (destino) destino.ligar()
    else this.ligarTela()
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    this.usar(p, valores)
    gl.bindVertexArray(this.#semVertices)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(null)
    if (resolver) destino?.resolver()
  }

  /** Quatro cantos por instância, sem buffer: o vértice calcula tudo a partir de gl_VertexID. */
  cartoes(quantos: number) {
    this.gl.bindVertexArray(this.#semVertices)
    this.gl.drawArraysInstanced(this.gl.TRIANGLE_STRIP, 0, 4, quantos)
    this.gl.bindVertexArray(null)
  }

  malha(atributos: { dados: Float32Array; tamanhos: number[] }, indices: Uint16Array | Uint32Array) {
    const { gl } = this
    const vertices = gl.createVertexArray()
    gl.bindVertexArray(vertices)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, atributos.dados, gl.STATIC_DRAW)
    const passo = atributos.tamanhos.reduce((a, b) => a + b, 0) * 4
    let inicio = 0
    atributos.tamanhos.forEach((n, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, passo, inicio)
      inicio += n * 4
    })
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    const tipo = indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
    return {
      desenhar(instancias = 1) {
        gl.bindVertexArray(vertices)
        gl.drawElementsInstanced(gl.TRIANGLES, indices.length, tipo, 0, instancias)
        gl.bindVertexArray(null)
      },
    }
  }

  encerrar() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  #formato(formato: Formato, para: 'dados' | 'desenho'): [interno: number, tipo: number] {
    const { gl } = this
    if (formato === 'rgba16f') return [gl.RGBA16F, para === 'dados' ? gl.FLOAT : gl.HALF_FLOAT]
    return [formato === 'srgb8' ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.UNSIGNED_BYTE]
  }

  #filtrar(suave: boolean, reducoes: boolean) {
    const { gl } = this
    const perto = suave ? gl.LINEAR : gl.NEAREST
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, perto)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, reducoes ? gl.LINEAR_MIPMAP_LINEAR : perto)
    if (reducoes && this.#anisotropia) gl.texParameterf(gl.TEXTURE_2D, this.#anisotropia.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  }
}

function tamanhoDe(fonte: TexImageSource): [number, number] {
  const { width, height } = fonte as { width: number; height: number }
  return [width, height]
}
