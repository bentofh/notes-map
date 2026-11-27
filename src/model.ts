// Modelo puro do mapa da matéria. Sem Obsidian: o host entrega textos e guarda o "visto".
// Amarelo #f1c40f (novo) e ciano #1abc9c (visto).

import type { MNode } from "./cards";

export const COR_NOVO = "#f1c40f";
export const COR_VISTO = "#1abc9c";

export type EstadoWiki = "novo" | "visto";

export interface NotaWiki {
  nome: string;
  caminho: string;
  texto: string;
}

export type Vistos = Readonly<Record<string, readonly string[]>>;

export interface NoWiki {
  id: string;
  titulo: string;
  tipo: "raiz" | "intermediario" | "folha";
  estado: EstadoWiki;
  erros: number;
  filhos: NoWiki[];
  linhas: string[];
  resumo: string;
  caminho?: string;
}

export interface ArvoreWiki {
  materia: string;
  raiz: NoWiki;
}

export interface GrafoWiki {
  raiz: string; // id do nó da matéria
  nodes: Record<string, MNode>;
}

export interface OpcoesVisiveis {
  recolhidos: readonly string[];
  soNovos: boolean;
}

export interface OpcoesExportacao {
  soNovos: boolean;
  conteudo: boolean;
}

interface Analise {
  corpo: string;
  erros: number;
  resumo: string;
  linhas: string[];
  marcar: number[];
}

interface ItemLido {
  folha: boolean;
  nome: string;
  titulo: string;
}

function quebrar(texto: string): string[] {
  return texto.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
}

function separar(texto: string): { fm: string; corpo: string } {
  const linhas = quebrar(texto);
  if (linhas[0] !== "---") return { fm: "", corpo: linhas.join("\n") };
  let fim = -1;
  for (let i = 1; i < linhas.length; i++) {
    if (linhas[i].trim() === "---") {
      fim = i;
      break;
    }
  }
  if (fim < 0) return { fm: "", corpo: linhas.join("\n") };
  return {
    fm: linhas.slice(1, fim).join("\n"),
    corpo: linhas.slice(fim + 1).join("\n"),
  };
}

function lerErros(fm: string): number {
  const m = /^erros:[ \t]*([0-9]+)/m.exec(fm);
  return m ? Number(m[1]) : 0;
}

function tituloH2(linha: string): string | null {
  const m = /^##\s+(.+?)\s*#*\s*$/.exec(linha.trim());
  return m ? m[1].trim() : null;
}

function tipoSecao(titulo: string): "banca" | "pegadinhas" | null {
  if (titulo === "O que a banca cobra") return "banca";
  if (titulo.startsWith("Pegadinhas")) return "pegadinhas";
  return null;
}

function tipoCallout(linha: string): string | null {
  const m = /^\s*>\s*\[!([A-Za-z0-9_-]+)\]/.exec(linha);
  return m ? m[1].toLowerCase() : null;
}

function normalizarLinha(linha: string): string {
  let s = linha.trim();
  while (s.startsWith("> ") || s === ">") {
    s = s === ">" ? "" : s.slice(2).trimStart();
  }
  return s.replace(/🆕[ \t]?/g, "").trim();
}

function semMarkdown(s: string): string {
  return s
    .replace(/🆕[ \t]?/g, "")
    .replace(/!\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g, "$1")
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_~`]+|==/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function linhaPlana(norm: string): string {
  const semLista = norm.replace(/^(?:\d+\.[ \t]+|[-*+][ \t]+)/, "");
  return semMarkdown(semLista);
}

function eCerca(linha: string): boolean {
  return /^\s*(?:>\s*){0,3}(`{3,}|~{3,})/.test(linha);
}

function eSeparadorTabela(norm: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(norm);
}

function analisar(texto: string): Analise {
  const sep = separar(texto);
  const linhas = sep.corpo.split("\n");
  const normais: string[] = [];
  const marcar: number[] = [];
  const resumoPartes: string[] = [];
  let secao: "banca" | "pegadinhas" | null = null;
  let callout = false;

  const empurrar = (i: number, bruta: string, doResumo: boolean) => {
    const norm = normalizarLinha(bruta);
    if (!norm) return;
    normais.push(norm);
    if (doResumo) resumoPartes.push(norm);
    if (!eSeparadorTabela(norm) && !eCerca(bruta)) marcar.push(i);
  };

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const call = tipoCallout(linha);
    if (call === "summary") {
      callout = true;
      continue;
    }
    if (callout) {
      if (/^\s*>/.test(linha) && call === null) {
        empurrar(i, linha, true);
        continue;
      }
      callout = false;
    }
    const h2 = tituloH2(linha);
    if (h2 !== null) {
      secao = tipoSecao(h2);
      continue;
    }
    if (secao === null) continue;
    if (linha.trim() === "") continue;
    empurrar(i, linha, false);
  }

  return {
    corpo: sep.corpo,
    erros: lerErros(sep.fm),
    resumo: resumoPartes.map(linhaPlana).join(" ").replace(/\s+/g, " ").trim(),
    linhas: normais,
    marcar,
  };
}

export function linhasConteudo(texto: string): string[] {
  return analisar(texto).linhas;
}

export function estadoFolha(
  texto: string,
  seen?: readonly string[]
): EstadoWiki {
  if (seen === undefined) return "novo";
  const linhas = linhasConteudo(texto);
  if (linhas.length !== seen.length) return "novo";
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i] !== seen[i]) return "novo";
  }
  return "visto";
}

function inserirNovo(linha: string): string {
  let i = 0;
  while (linha[i] === " " || linha[i] === "\t") i += 1;
  while (linha.startsWith("> ", i)) i += 2;
  const lista = /^(?:\d+\.[ \t]+|[-*+][ \t]+)/.exec(linha.slice(i));
  if (lista) i += lista[0].length;
  const resto = linha.slice(i);
  if (resto.startsWith("🆕")) return linha;
  return `${linha.slice(0, i)}🆕 ${resto}`;
}

export function marcarConteudo(
  texto: string,
  seen?: readonly string[]
): string {
  const a = analisar(texto);
  if (seen === undefined) return a.corpo;
  const conhecidas = new Set(seen);
  const alvos = new Set(a.marcar);
  return a.corpo
    .split("\n")
    .map((linha, i) => {
      if (!alvos.has(i)) return linha;
      if (conhecidas.has(normalizarLinha(linha))) return linha;
      return inserirNovo(linha);
    })
    .join("\n");
}

function nomeDaNota(alvo: string): string {
  const partes = alvo.trim().split("/");
  return partes[partes.length - 1].replace(/\.md$/i, "");
}

function lerItem(texto: string): ItemLido {
  const t = texto.trim();
  const comAlias = /^\[\[([^\]|#]+?)(?:#[^\]|]*)?\|([^\]]*)\]\]$/.exec(t);
  if (comAlias) {
    return {
      folha: true,
      nome: nomeDaNota(comAlias[1]),
      titulo: comAlias[2].trim(),
    };
  }
  const simples = /^\[\[([^\]|#]+?)(?:#[^\]|]*)?\]\]$/.exec(t);
  if (simples) {
    const nome = nomeDaNota(simples[1]);
    return { folha: true, nome, titulo: nome };
  }
  return { folha: false, nome: "", titulo: t };
}

function temChave(obj: object, chave: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, chave);
}

function buscarSeen(
  nota: NotaWiki,
  vistos: Vistos | undefined
): readonly string[] | undefined {
  if (vistos === undefined) return undefined;
  if (temChave(vistos, nota.caminho)) return vistos[nota.caminho];
  if (temChave(vistos, nota.nome)) return vistos[nota.nome];
  return undefined;
}

function indexar(notas: readonly NotaWiki[]): Map<string, NotaWiki> {
  const mapa = new Map<string, NotaWiki>();
  for (const nota of notas) {
    if (nota.nome.startsWith("_")) continue;
    mapa.set(nota.nome, nota);
  }
  return mapa;
}

function secaoMapa(hub: string): string {
  const linhas = separar(hub).corpo.split("\n");
  let ini = -1;
  for (let i = 0; i < linhas.length; i++) {
    if (tituloH2(linhas[i]) === "Mapa") {
      ini = i + 1;
      break;
    }
  }
  if (ini < 0) throw new Error('O hub não tem a seção "## Mapa".');
  let fim = linhas.length;
  for (let i = ini; i < linhas.length; i++) {
    if (tituloH2(linhas[i]) !== null) {
      fim = i;
      break;
    }
  }
  return linhas.slice(ini, fim).join("\n");
}

function listarFolhas(no: NoWiki): NoWiki[] {
  if (no.tipo === "folha") return [no];
  const folhas: NoWiki[] = [];
  for (const filho of no.filhos) folhas.push(...listarFolhas(filho));
  return folhas;
}

function propagar(no: NoWiki): void {
  if (no.tipo === "folha") return;
  for (const filho of no.filhos) propagar(filho);
  let erros = 0;
  let todosVistos = true;
  for (const folha of listarFolhas(no)) {
    erros += folha.erros;
    if (folha.estado !== "visto") todosVistos = false;
  }
  no.erros = erros;
  no.estado = todosVistos ? "visto" : "novo";
}

function criarIntermediario(titulo: string, pai: NoWiki): NoWiki {
  const prefixo = pai.id === "raiz" ? "" : pai.id.slice("nó:".length);
  const caminho = prefixo ? `${prefixo}/${titulo}` : titulo;
  const id = `nó:${caminho}`;
  if (pai.filhos.some((filho) => filho.id === id)) {
    throw new Error(`Nó intermediário repetido: "${caminho}".`);
  }
  return {
    id,
    titulo,
    tipo: "intermediario",
    estado: "novo",
    erros: 0,
    filhos: [],
    linhas: [],
    resumo: "",
  };
}

function criarFolha(
  lido: ItemLido,
  indice: Map<string, NotaWiki>,
  citadas: Set<string>,
  vistos: Vistos | undefined
): NoWiki {
  const nota = indice.get(lido.nome);
  if (!nota) throw new Error(`Nota citada não existe: "${lido.nome}".`);
  if (citadas.has(lido.nome)) {
    throw new Error(`Nota citada duas vezes: "${lido.nome}".`);
  }
  citadas.add(lido.nome);
  const analise = analisar(nota.texto);
  return {
    id: nota.nome,
    titulo: lido.titulo,
    tipo: "folha",
    estado: estadoFolha(nota.texto, buscarSeen(nota, vistos)),
    erros: analise.erros,
    filhos: [],
    linhas: analise.linhas,
    resumo: analise.resumo,
    caminho: nota.caminho,
  };
}

function montarLista(
  mapa: string,
  indice: Map<string, NotaWiki>,
  citadas: Set<string>,
  vistos: Vistos | undefined,
  raiz: NoWiki
): void {
  const pilha: { indent: number; no: NoWiki }[] = [{ indent: -1, no: raiz }];
  for (const linha of mapa.split("\n")) {
    const item = /^([ \t]*)- (.*)$/.exec(linha);
    if (!item) continue;
    const indent = item[1].length;
    while (pilha.length > 1 && pilha[pilha.length - 1].indent >= indent) {
      pilha.pop();
    }
    const pai = pilha[pilha.length - 1].no;
    if (pai.tipo === "folha") {
      throw new Error(`Nota citada não pode ter filhos: "${pai.titulo}".`);
    }
    const lido = lerItem(item[2]);
    const no = lido.folha
      ? criarFolha(lido, indice, citadas, vistos)
      : criarIntermediario(lido.titulo, pai);
    pai.filhos.push(no);
    pilha.push({ indent, no });
  }
}

function semClassificacao(
  raiz: NoWiki,
  notas: readonly NotaWiki[],
  indice: Map<string, NotaWiki>,
  citadas: Set<string>,
  vistos: Vistos | undefined
): void {
  const soltas: NoWiki[] = [];
  for (const nota of notas) {
    if (nota.nome.startsWith("_")) continue;
    if (citadas.has(nota.nome)) continue;
    soltas.push(
      criarFolha(
        { folha: true, nome: nota.nome, titulo: nota.nome },
        indice,
        citadas,
        vistos
      )
    );
  }
  if (soltas.length === 0) return;
  const pasta = criarIntermediario("Sem classificação", raiz);
  pasta.filhos = soltas;
  raiz.filhos.push(pasta);
}

export function montarArvore(
  materia: string,
  hub: string,
  notas: readonly NotaWiki[],
  vistos?: Vistos
): ArvoreWiki {
  const indice = indexar(notas);
  const citadas = new Set<string>();
  const raiz: NoWiki = {
    id: "raiz",
    titulo: materia,
    tipo: "raiz",
    estado: "novo",
    erros: 0,
    filhos: [],
    linhas: [],
    resumo: "",
  };
  montarLista(secaoMapa(hub), indice, citadas, vistos, raiz);
  semClassificacao(raiz, notas, indice, citadas, vistos);
  propagar(raiz);
  return { materia, raiz };
}

function corDe(estado: EstadoWiki): string {
  return estado === "novo" ? COR_NOVO : COR_VISTO;
}

function paraMNode(no: NoWiki, nivel: number): MNode {
  return {
    id: no.id,
    levelIdx: nivel,
    path: no.caminho ? no.caminho : no.id,
    title: no.titulo,
    sub: no.tipo === "folha" ? no.resumo : "",
    meta: `erros: ${no.erros}`,
    color: corDe(no.estado),
    children: new Set<string>(),
  };
}

export function grafoMapa(arvore: ArvoreWiki): GrafoWiki {
  const nodes: Record<string, MNode> = {};
  const visitar = (no: NoWiki, nivel: number, pai: MNode | null) => {
    const node = paraMNode(no, nivel);
    if (pai) pai.children.add(node.id);
    nodes[node.id] = node;
    for (const filho of no.filhos) visitar(filho, nivel + 1, node);
  };
  visitar(arvore.raiz, 0, null);
  return { raiz: arvore.raiz.id, nodes };
}

export function visibleIds(
  arvore: ArvoreWiki,
  opcoes: OpcoesVisiveis
): Set<string> {
  const recolhidos = new Set(opcoes.recolhidos);
  const vis = new Set<string>();
  const visitar = (no: NoWiki, oculto: boolean) => {
    if (oculto) return;
    if (opcoes.soNovos && no.estado !== "novo") return;
    vis.add(no.id);
    const corta = recolhidos.has(no.id);
    for (const filho of no.filhos) visitar(filho, corta);
  };
  visitar(arvore.raiz, false);
  return vis;
}

export function exportarMapa(
  arvore: ArvoreWiki,
  opcoes: OpcoesExportacao
): string {
  const out: string[] = [];
  const visitar = (no: NoWiki, depth: number) => {
    if (opcoes.soNovos && no.estado !== "novo") return;
    out.push(`${"\t".repeat(depth)}${no.titulo}`);
    if (opcoes.conteudo && no.tipo === "folha") {
      for (const linha of no.linhas) {
        out.push(`${"\t".repeat(depth + 1)}${linhaPlana(linha)}`);
      }
    }
    for (const filho of no.filhos) visitar(filho, depth + 1);
  };
  visitar(arvore.raiz, 0);
  return out.join("\n");
}
