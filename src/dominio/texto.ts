const numero = new Intl.NumberFormat('pt-BR')

export function formatarNumero(n: number): string {
  return numero.format(n)
}

export function formatarFatia(fatia: number): string {
  const porCento = fatia * 100
  if (porCento > 0 && porCento < 1) return 'menos de 1%'
  // 99,7% não pode virar 100%: ainda existe algo do outro lado.
  if (porCento > 99 && porCento < 100) return `${numero.format(Math.floor(porCento * 10) / 10)}%`
  return `${Math.round(porCento)}%`
}

export function contar(n: number, um: string, varios: string): string {
  return `${formatarNumero(n)} ${n === 1 ? um : varios}`
}

/** Quanto tempo de som daria se cada contribuição fosse uma música de três minutos. */
export function tempoDeSom(contribuicoes: number): string {
  const minutos = contribuicoes * 3
  if (minutos < 60) return contar(minutos, 'minuto', 'minutos')
  const horas = Math.floor(minutos / 60)
  if (horas < 24) {
    const resto = minutos % 60
    const h = contar(horas, 'hora', 'horas')
    return resto === 0 ? h : `${h} e ${contar(resto, 'minuto', 'minutos')}`
  }
  const dias = Math.floor(horas / 24)
  const resto = horas % 24
  const d = contar(dias, 'dia', 'dias')
  return resto === 0 ? d : `${d} e ${contar(resto, 'hora', 'horas')}`
}

/** A conta e o resultado, separados: no filme a conta aparece antes, com os números ainda subindo. */
export function compararComSom(contribuicoes: number): [conta: string, resultado: string] {
  if (contribuicoes === 1) return ['Toda discografia', 'começa com um single.']
  const tempo = tempoDeSom(contribuicoes)
  return [`Se cada uma fosse uma música de 3 minutos, ${/^1 \S+$/.test(tempo) ? 'seria' : 'seriam'}`, `${tempo} de som.`]
}
