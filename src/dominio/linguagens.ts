import type { Linguagem } from './tipos'

export const COR_PADRAO = '#8b949e'
const LINGUAGENS_NO_MAXIMO = 5

/**
 * Cores oficiais das linguagens mais usadas, da lista do github-linguist (licença MIT).
 * A API REST informa só o nome da linguagem; a GraphQL já traz a cor.
 */
export const CORES: Readonly<Record<string, string>> = {
  ABAP: '#e8274b', Apex: '#1797c0', Assembly: '#6e4c13', Astro: '#ff5a03', Batchfile: '#c1f12e', Bicep: '#519aba',
  Blade: '#f7523f', C: '#555555', 'C#': '#7355dd', 'C++': '#f34b7d', CMake: '#da3434', CSS: '#663399',
  Clojure: '#db5855', 'Common Lisp': '#3fb68b', Crystal: '#000100', D: '#ba595e', Dart: '#00b4ab', Dockerfile: '#384d54',
  EJS: '#a91e50', Elixir: '#8847b9', Elm: '#60b5cc', 'Emacs Lisp': '#c065db', Erlang: '#b83998', 'F#': '#b845fc',
  Fortran: '#4d41b1', GDScript: '#355570', GLSL: '#5686a5', Gleam: '#ffaff3', Go: '#00add8', Groovy: '#4298b8',
  HCL: '#844fba', HTML: '#e34c26', Handlebars: '#f7931e', Haskell: '#5e5086', Haxe: '#df7900', Java: '#b07219',
  JavaScript: '#f1e05a', Julia: '#a270ba', 'Jupyter Notebook': '#da5b0b', Kotlin: '#a97bff', Less: '#1d365d', Liquid: '#67b8de',
  Lua: '#000080', MATLAB: '#e16737', MDX: '#fcb32c', Makefile: '#427819', Mojo: '#ff4c1f', Nim: '#ffc200',
  Nix: '#7e7eff', OCaml: '#ef7a08', 'Objective-C': '#438eff', PHP: '#4f5d95', PLSQL: '#dad8d8', PLpgSQL: '#336790',
  Pascal: '#e3f171', Perl: '#0298c3', PowerShell: '#012456', Processing: '#0096d8', Prolog: '#74283c', Python: '#3572a5',
  R: '#198ce7', Racket: '#3c5caa', Ruby: '#701516', Rust: '#dea584', SCSS: '#c6538c', Scala: '#c22d40',
  ShaderLab: '#222c37', Shell: '#89e051', Solidity: '#aa6746', Starlark: '#76d275', Svelte: '#ff3e00', Swift: '#f05138',
  SystemVerilog: '#dae1c2', TSQL: '#e38c00', TeX: '#3d6117', Twig: '#c1d026', TypeScript: '#3178c6', Typst: '#239dad',
  VHDL: '#adb2cb', Verilog: '#b2b7f8', 'Visual Basic .NET': '#945db7', Vue: '#41b883', WebAssembly: '#04133b', Zig: '#ec915c',
}

/** Transforma pesos em fatias que somam 1, da maior para a menor. */
export function emFatias(peso: Map<string, { cor: string; valor: number }>): Linguagem[] {
  const total = [...peso.values()].reduce((n, l) => n + l.valor, 0)
  if (total === 0) return []
  return [...peso]
    .map(([nome, { cor, valor }]) => ({ nome, cor, fatia: valor / total }))
    .sort((a, b) => b.fatia - a.fatia || a.nome.localeCompare(b.nome))
    .slice(0, LINGUAGENS_NO_MAXIMO)
}
