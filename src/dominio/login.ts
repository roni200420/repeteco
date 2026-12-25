/** Letras, números e hífen. O sublinhado aparece em contas gerenciadas por empresas. */
export const loginValido = (login: string) => /^[a-z\d](?:[a-z\d_-]{0,38})$/i.test(login)

/** Aceita o que as pessoas colam: "@maria", "github.com/maria", "https://github.com/maria?tab=repositories". */
export function lerLogin(texto: string): string {
  const semEndereco = texto.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
  return semEndereco.replace(/^@/, '').split(/[/?#]/)[0].trim().toLowerCase()
}
