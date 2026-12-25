import { describe, expect, it } from 'vitest'
import { limparNome, nomeEmLinhas, primeiroEUltimo } from './nome'

const limpar = (nome: string | null) => limparNome(nome, 'capivara')

describe('nome do perfil', () => {
  it('deixa em paz quem só escreveu o nome', () => {
    for (const nome of ['Ronier Ferreira', 'João D’Ávila', 'Ana-Lu Souza', 'dan', 'Marcel·lí Ros', '山田 太郎', 'محمد العربي', 'Андрей Ситник', 'J. R. Tolkien', 'M.', 'AC/DC']) {
      expect(limpar(nome)).toBe(nome)
    }
  })

  it('tira emoji, bandeira e o que vem depois do nome', () => {
    expect(limpar('🚀 João D’Ávila | fullstack 🇧🇷')).toBe('João D’Ávila')
    expect(limpar('Bia 👩🏽‍💻✨')).toBe('Bia')
    expect(limpar('Rafael Souza - Dev Front-end')).toBe('Rafael Souza')
    expect(limpar('Rafael Souza @empresa')).toBe('Rafael Souza')
    expect(limpar('Rafael (Rafa) Souza')).toBe('Rafael Souza')
    expect(limpar('Ana Souza, PhD')).toBe('Ana Souza')
    expect(limpar('Souza, Ana')).toBe('Souza, Ana')
    expect(limpar('  Lia   Prado ')).toBe('Lia Prado')
  })

  it('aproveita o nome que veio enfeitado', () => {
    expect(limpar('<João/>')).toBe('João')
    expect(limpar('(Lia)')).toBe('Lia')
    expect(limpar('@lia')).toBe('lia')
    expect(limpar('𝓛𝓲𝓪')).toBe('Lia')
    expect(limpar('Lia\u202e\u200b')).toBe('Lia')
    expect(limpar('Joa\u0303o')).toBe('João')
  })

  it('usa o login quando não sobra nome', () => {
    for (const nome of [null, '', '   ', '🚀🚀', '| - |', '...', 'a'.repeat(40)]) expect(limpar(nome)).toBe('capivara')
  })

  it('encurta nome comprido sem perder o Júnior', () => {
    expect(primeiroEUltimo('José Carlos dos Santos Júnior')).toEqual(['José', 'Santos Júnior'])
    expect(limpar('Pedro de Alcântara João Carlos Leopoldo Salvador Bibiano')).toBe('Pedro Bibiano')
  })

  it('divide o nome em até duas linhas', () => {
    expect(nomeEmLinhas('Lia')).toEqual(['Lia'])
    expect(nomeEmLinhas('João da Silva Neto')).toEqual(['João', 'da Silva Neto'])
    expect(nomeEmLinhas('Maria Fernanda de Albuquerque Cavalcanti')).toEqual(['Maria', 'Cavalcanti'])
    expect(nomeEmLinhas('maria-fernanda-albuquerque-cavalcanti')).toEqual(['maria-fernanda-', 'albuquerque-cavalcanti'])
    expect(nomeEmLinhas('AkitaOnRailsBrasil')).toEqual(['AkitaOn', 'RailsBrasil'])
    expect(nomeEmLinhas('wolfeschlegelsteinhausen')).toEqual(['wolfeschlege', 'lsteinhausen'])
  })
})
