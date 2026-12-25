/** O maior login que o GitHub aceita. Palavra maior que isso não é nome de ninguém. */
const MAIOR_PALAVRA = 39
/** Nome maior que isso fica com o primeiro e o último. */
const MAIOR_NOME = 48

const EMOJI = /[\p{Extended_Pictographic}\p{RI}\p{Emoji_Modifier}\u{fe0e}\u{fe0f}\u{20e3}\u{e0020}-\u{e007f}]\u200d?/gu
/** Controles, marcas de direção e afins. Os dois que ficam ligam letras em persa e em hindi. */
const INVISIVEIS = /(?![\u200c\u200d])\p{C}/gu
const ENTRE_PARENTESES = /\([^()]*\)|\[[^[\]]*\]|（[^（）]*）|【[^【】]*】/gu
/** Daqui em diante costuma vir cargo, empresa ou frase. O hífen e a barra só separam com espaço em volta. */
const SEPARADORES = /[|•→]|\s[-–—/·@~:]+(?=\s)|\s@(?=\S)|\s\/\/+/u
const PONTAS = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}.]+$/gu

/** O perfil aceita qualquer coisa no lugar do nome. Na capa fica só o nome; sem nenhuma letra, o login. */
export function limparNome(nome: string | null, login: string): string {
  const texto = (nome ?? '').replace(EMOJI, ' ').normalize('NFKC').replace(INVISIVEIS, '')
  const semApelido = texto.replace(ENTRE_PARENTESES, ' ')
  const pedacos = (/[\p{L}\p{N}]/u.test(semApelido) ? semApelido : texto).split(SEPARADORES).map(arrumar)
  let limpo = pedacos.find((p) => /[\p{L}\p{N}]/u.test(p)) ?? ''
  // "Ana Souza, PhD" perde o título, mas "Souza, Ana" continua inteiro.
  const antesDaVirgula = arrumar(limpo.split(',')[0])
  if (antesDaVirgula.includes(' ')) limpo = antesDaVirgula
  if (limpo.length > MAIOR_NOME) limpo = primeiroEUltimo(limpo).join(' ')
  return limpo && limpo.split(' ').every((palavra) => palavra.length <= MAIOR_PALAVRA) ? limpo : login
}

const arrumar = (texto: string) => texto.replace(PONTAS, '').replace(/\s+/gu, ' ').trim()

const DEPOIS_DO_SOBRENOME = /^(jr\.?|j[uú]nior|neto|filho|sobrinho|segundo|terceiro|i{2,3}|iv)$/iu

/** "Júnior" e "Neto" não são sobrenome: levam o anterior junto. */
export function primeiroEUltimo(nome: string): string[] {
  const partes = nome.split(' ')
  if (partes.length === 1) return partes
  const leva = partes.length > 2 && DEPOIS_DO_SOBRENOME.test(partes[partes.length - 1]) ? 2 : 1
  return [partes[0], partes.slice(-leva).join(' ')]
}

/** Nome em até duas linhas, para a capa. Sobrenome comprido demais fica só com o último. */
export function nomeEmLinhas(nome: string): string[] {
  const [primeiro, ...resto] = nome.split(' ')
  if (resto.length === 0) return partirPalavra(nome)
  const sobrenome = resto.join(' ')
  return resto.length > 1 && sobrenome.length > 14 ? primeiroEUltimo(nome) : [primeiro, sobrenome]
}

/** Palavra comprida (quase sempre um login) quebra perto do meio, de preferência num hífen ou numa maiúscula. */
function partirPalavra(palavra: string): string[] {
  if (palavra.length <= 16) return [palavra]
  const meio = Math.round(palavra.length / 2)
  const distancia = (i: number) => Math.abs(i - meio)
  const corte = Array.from({ length: palavra.length - 1 }, (_, i) => i + 1)
    .filter((i) => /[-_.]./u.test(palavra.slice(i - 1, i + 1)) || /\p{Ll}\p{Lu}/u.test(palavra.slice(i - 1, i + 1)))
    .filter((i) => distancia(i) <= palavra.length / 4)
    .sort((a, b) => distancia(a) - distancia(b))[0] ?? meio
  return [palavra.slice(0, corte), palavra.slice(corte)]
}
