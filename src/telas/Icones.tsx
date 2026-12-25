const DESENHOS = {
  tocar: 'M7 4.2v15.6c0 .9 1 1.4 1.7.9l11.4-7.8c.6-.4.6-1.4 0-1.8L8.7 3.3C8 2.8 7 3.3 7 4.2z',
  pausar: 'M6 3.5h4.2v17H6zM13.8 3.5H18v17h-4.2z',
  som: 'M11.5 4 6.6 8H3v8h3.6l4.9 4zM14.6 8.2l1.2-1.6a6.8 6.8 0 0 1 0 10.8l-1.2-1.6a4.8 4.8 0 0 0 0-7.6zM17.2 4.8l1.2-1.6a11 11 0 0 1 0 17.6l-1.2-1.6a9 9 0 0 0 0-14.4z',
  mudo: 'M11.5 4 6.6 8H3v8h3.6l4.9 4zM15.4 8.2 18 10.8l2.6-2.6 1.4 1.4-2.6 2.6 2.6 2.6-1.4 1.4-2.6-2.6-2.6 2.6-1.4-1.4 2.6-2.6L14 9.6z',
  fechar: 'm5.4 4 6.6 6.6L18.6 4 20 5.4 13.4 12l6.6 6.6-1.4 1.4-6.6-6.6L5.4 20 4 18.6l6.6-6.6L4 5.4z',
  baixar: 'M11 3h2v10.2l3.8-3.8 1.4 1.4-6.2 6.2-6.2-6.2 1.4-1.4 3.8 3.8zM4 19h16v2H4z',
  compartilhar: 'm12 2.6 5.2 5.2-1.4 1.4L13 6.4V16h-2V6.4L8.2 9.2 6.8 7.8zM5 11h3v2H7v7h10v-7h-1v-2h3v11H5z',
} as const

export function Icone({ nome }: { nome: keyof typeof DESENHOS }) {
  return (
    <svg viewBox="0 0 24 24" width="1.4em" height="1.4em" fill="currentColor" aria-hidden="true">
      <path d={DESENHOS[nome]} />
    </svg>
  )
}
