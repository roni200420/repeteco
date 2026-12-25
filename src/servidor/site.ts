/** Endereço público. Na Vercel é o domínio de produção do projeto; no computador, o servidor de desenvolvimento. */
export const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'http://127.0.0.1:3000'

/** Para onde o GitHub devolve quem entrou. Precisa estar cadastrado no GitHub App, letra por letra. */
export const VOLTA_DA_ENTRADA = `${SITE}/api/entrar/volta`
