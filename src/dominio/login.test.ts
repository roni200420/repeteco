import { expect, test } from 'vitest'
import { lerLogin, loginValido } from './login'

test('entende o usuário do jeito que a pessoa colar', () => {
  for (const texto of ['maria', ' @Maria ', 'github.com/maria', 'https://github.com/maria?tab=repositories', 'https://www.github.com/maria/']) {
    expect(lerLogin(texto)).toBe('maria')
  }
})

test('não adivinha um usuário a partir do nome da pessoa', () => {
  expect(loginValido(lerLogin('Maria Silva'))).toBe(false)
})

test('recusa o que o GitHub não aceitaria', () => {
  for (const login of ['', '-maria', 'maria silva', 'josé', 'a/b', '../x', 'favicon.ico', 'a'.repeat(40)]) expect(loginValido(login)).toBe(false)
  for (const login of ['a', 'maria', 'maria-silva', 'maria_empresa', '3maria']) expect(loginValido(login)).toBe(true)
})
