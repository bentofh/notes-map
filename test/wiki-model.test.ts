import { describe, expect, it } from "vitest";
import { dispor } from "../src/layout";
import {
  exportarMapa,
  estadoFolha,
  grafoMapa,
  linhasConteudo,
  marcarConteudo,
  montarArvore,
  visibleIds,
  type ArvoreWiki,
  type NoWiki,
  type NotaWiki,
  type Vistos,
} from "../src/model";

function nota(nome: string, texto: string): NotaWiki {
  return { nome, caminho: `Culinária/${nome}.md`, texto };
}

function buscar(no: NoWiki, id: string): NoWiki | null {
  if (no.id === id) return no;
  for (const filho of no.filhos) {
    const achou = buscar(filho, id);
    if (achou) return achou;
  }
  return null;
}

function no(arvore: ArvoreWiki, id: string): NoWiki {
  const achou = buscar(arvore.raiz, id);
  if (!achou) throw new Error(`id ausente no teste: ${id}`);
  return achou;
}

function tab(nivel: number, texto: string): string {
  return `${"\t".repeat(nivel)}${texto}`;
}

const carbonara = [
  "---",
  "erros: 2",
  "atualizado: 2024-03-01",
  "---",
  "# Carbonara",
  "",
  "> [!summary]",
  "> Massa al dente com **gema** cremosa.",
  "",
  "Introdução.",
  "",
  "## O que a banca cobra",
  "- gema cremosa",
  "- sem creme de leite",
  "",
  "## História",
  "- lenda romana",
  "",
  "## Pegadinhas de sal",
  "1. não salgar a água duas vezes",
].join("\n");

const pesto = [
  "---",
  "erros: 0",
  "revisado: 2024-01-02",
  "---",
  "> [!summary]",
  "> Molho de **manjericão** com pinhão.",
  "",
  "## O que a banca cobra",
  "- bater manjericão com azeite",
  "",
  "## Pegadinhas do pilão",
  "1. não aquecer o molho",
  "",
  "## Guarda",
  "- azeite por cima",
].join("\n");

const bechamel = [
  "---",
  "erros: 1",
  "---",
  "## O que a banca cobra",
  "- manteiga e farinha em partes iguais",
].join("\n");

const tomate = [
  "---",
  "erros: 0",
  "---",
  "> [!summary]",
  "> Molho simples de tomate.",
].join("\n");

const caldo = [
  "---",
  "erros: 3",
  "---",
  "> [!summary]",
  "> Caldo de legumes.",
].join("\n");

const risoto = [
  "---",
  "erros: 4",
  "---",
  "> [!summary]",
  "> Arroz arbóreo.",
].join("\n");

const polenta = ["> [!summary]", "> Fubá cozido."].join("\n");

const rascunho = [
  "---",
  "erros: 100",
  "---",
  "> [!summary]",
  "> não entra.",
].join("\n");

const hub = [
  "---",
  "erros: 99",
  "---",
  "# Hub",
  "",
  "## Antes",
  "não entra",
  "",
  "## Mapa",
  "",
  "texto fora da lista",
  "- Massas",
  "  - [[Pesto]]",
  "  - [[Carbonara|Espaguete à carbonara]]",
  "- Molhos",
  "  - Brancos",
  "    - [[Bechamel]]",
  "  - [[Molhos/Tomate.md#Molho]]",
  "- [[Caldo]]",
  "",
  "## Depois",
  "- [[Carbonara]]",
].join("\n");

const vistos: Vistos = {
  "Culinária/Carbonara.md": linhasConteudo(carbonara),
  "Culinária/Pesto.md": linhasConteudo(pesto),
  Polenta: linhasConteudo(polenta),
};

function cozinha(): ArvoreWiki {
  return montarArvore(
    "Culinária",
    hub,
    [
      nota("Carbonara", carbonara),
      nota("Pesto", pesto),
      nota("Bechamel", bechamel),
      nota("Tomate", tomate),
      nota("Caldo", caldo),
      nota("Risoto", risoto),
      nota("Polenta", polenta),
      nota("_rascunho", rascunho),
    ],
    vistos
  );
}

describe("árvore", () => {
  it("monta o mapa, o apelido e as notas sem classificação", () => {
    const arvore = cozinha();
    expect(arvore.raiz.id).toBe("raiz");
    expect(arvore.raiz.titulo).toBe("Culinária");
    expect(arvore.raiz.filhos.map((f) => f.id)).toEqual([
      "nó:Massas",
      "nó:Molhos",
      "Caldo",
      "nó:Sem classificação",
    ]);

    const massas = no(arvore, "nó:Massas");
    expect(massas.filhos.map((f) => f.id)).toEqual(["Pesto", "Carbonara"]);
    expect(no(arvore, "Carbonara").titulo).toBe("Espaguete à carbonara");
    expect(no(arvore, "Carbonara").id).toBe("Carbonara");

    const molhos = no(arvore, "nó:Molhos");
    expect(molhos.filhos.map((f) => f.id)).toEqual([
      "nó:Molhos/Brancos",
      "Tomate",
    ]);
    expect(no(arvore, "nó:Molhos/Brancos").filhos.map((f) => f.id)).toEqual([
      "Bechamel",
    ]);
    expect(no(arvore, "Tomate").titulo).toBe("Tomate");

    expect(no(arvore, "nó:Sem classificação").filhos.map((f) => f.id)).toEqual([
      "Risoto",
      "Polenta",
    ]);
    expect(buscar(arvore.raiz, "_rascunho")).toBeNull();
    expect(arvore.raiz.erros).toBe(10);
    expect(massas.erros).toBe(2);
    expect(molhos.erros).toBe(1);
    expect(no(arvore, "nó:Molhos/Brancos").erros).toBe(1);
    expect(no(arvore, "nó:Sem classificação").erros).toBe(4);
    expect(no(arvore, "Bechamel").erros).toBe(1);
    expect(no(arvore, "Polenta").erros).toBe(0);
  });

  it("aceita tab como indentação", () => {
    const arvore = montarArvore(
      "Culinária",
      "## Mapa\n- Massas\n\t- [[Pesto]]\n",
      [nota("Pesto", pesto)]
    );
    expect(arvore.raiz.filhos.map((f) => f.id)).toEqual(["nó:Massas"]);
    expect(arvore.raiz.filhos[0].filhos.map((f) => f.id)).toEqual(["Pesto"]);
  });

  it("trata o nível da lista pela indentação anterior", () => {
    const arvore = montarArvore(
      "Culinária",
      "## Mapa\n- Massas\n      - [[Pesto]]\n    - [[Carbonara]]\n",
      [nota("Pesto", pesto), nota("Carbonara", carbonara)]
    );
    expect(arvore.raiz.filhos[0].filhos.map((f) => f.id)).toEqual([
      "Pesto",
      "Carbonara",
    ]);
  });
});

describe("erros claros", () => {
  it("recusa hub sem a seção Mapa", () => {
    expect(() => montarArvore("Culinária", "# Hub\n## Outra\n- [[Pesto]]\n", [])).toThrow(
      'O hub não tem a seção "## Mapa".'
    );
  });

  it("recusa nota citada que não existe", () => {
    expect(() =>
      montarArvore("Culinária", "## Mapa\n- [[Fricassê]]\n", [])
    ).toThrow('Nota citada não existe: "Fricassê".');
  });

  it("recusa nota citada duas vezes", () => {
    expect(() =>
      montarArvore("Culinária", "## Mapa\n- [[Pesto]]\n- [[Pesto|Manjericão]]\n", [
        nota("Pesto", pesto),
      ])
    ).toThrow('Nota citada duas vezes: "Pesto".');
  });

  it("recusa nó intermediário repetido", () => {
    expect(() =>
      montarArvore("Culinária", "## Mapa\n- Massas\n- Molhos\n- Massas\n", [])
    ).toThrow('Nó intermediário repetido: "Massas".');
  });

  it("recusa filho pendurado numa nota", () => {
    expect(() =>
      montarArvore("Culinária", "## Mapa\n- [[Pesto]]\n  - sobra\n", [
        nota("Pesto", pesto),
      ])
    ).toThrow('Nota citada não pode ter filhos: "Pesto".');
  });
});

describe("conteúdo, cores e 🆕", () => {
  it("lê só o resumo, a banca e as pegadinhas", () => {
    expect(linhasConteudo(carbonara)).toEqual([
      "Massa al dente com **gema** cremosa.",
      "- gema cremosa",
      "- sem creme de leite",
      "1. não salgar a água duas vezes",
    ]);
    expect(linhasConteudo(pesto)).toEqual([
      "Molho de **manjericão** com pinhão.",
      "- bater manjericão com azeite",
      "1. não aquecer o molho",
    ]);
  });

  it("sem seen fica novo e não marca o texto", () => {
    const cru = ["## O que a banca cobra", "- alfa", "- beta"].join("\n");
    expect(estadoFolha(cru)).toBe("novo");
    expect(marcarConteudo(cru)).toBe(cru);
    expect(marcarConteudo(carbonara).startsWith("# Carbonara")).toBe(true);
    expect(marcarConteudo(carbonara)).not.toContain("🆕");
    expect(marcarConteudo(carbonara)).not.toContain("erros:");
  });

  it("marca com 🆕 só a linha nova das seções acompanhadas", () => {
    const seen = linhasConteudo(carbonara).filter((l) => l !== "- sem creme de leite");
    const out = marcarConteudo(carbonara, seen);
    expect(estadoFolha(carbonara, seen)).toBe("novo");
    expect(out).toContain("- 🆕 sem creme de leite");
    expect(out).toContain("- gema cremosa");
    expect(out).toContain("> Massa al dente com **gema** cremosa.");
    expect(out).toContain("- lenda romana");
    expect(out).toContain("1. não salgar a água duas vezes");
    expect(out).not.toContain("> 🆕");
    expect(out).not.toContain("🆕 gema");
    expect(out).not.toContain("🆕 lenda");
    expect(out).not.toContain("1. 🆕");
    expect(out).not.toContain("erros:");
    expect(out).not.toContain("---");
  });

  it("não marca linha em branco, separador, cerca nem texto fora das seções", () => {
    const bolinho = [
      "---",
      "erros: 1",
      "atualizado: 2024-05-01",
      "---",
      "# Bolinho de chuva",
      "",
      "> [!summary]",
      "> Massa frita com canela.",
      "> - canela por cima",
      ">",
      "> 🆕 já marcado",
      "> [!warning]",
      "> ignorar aviso",
      "",
      "Introdução solta.",
      "",
      "## O que a banca cobra",
      "- fogo alto",
      "",
      "| item | qtd |",
      "| --- | --- |",
      "| ovo | 1 |",
      "",
      "```",
      "passo",
      "```",
      "  - forma com furos",
      "\t- tabulado",
      "### ponto do açúcar",
      "",
      "## História",
      "- lenda que não marca",
      "",
      "## Pegadinhas do óleo",
      "1. óleo frio demais",
      "",
      "## Sobrou",
      "texto livre",
    ].join("\n");
    expect(linhasConteudo(bolinho)).toEqual([
      "Massa frita com canela.",
      "- canela por cima",
      "já marcado",
      "- fogo alto",
      "| item | qtd |",
      "| --- | --- |",
      "| ovo | 1 |",
      "```",
      "passo",
      "```",
      "- forma com furos",
      "- tabulado",
      "### ponto do açúcar",
      "1. óleo frio demais",
    ]);
    const corpo = bolinho.split("\n").slice(4).join("\n");
    expect(marcarConteudo(bolinho)).toBe(corpo);
    expect(marcarConteudo(bolinho, ["Massa frita com canela."])).toBe(
      [
        "# Bolinho de chuva",
        "",
        "> [!summary]",
        "> Massa frita com canela.",
        "> - 🆕 canela por cima",
        ">",
        "> 🆕 já marcado",
        "> [!warning]",
        "> ignorar aviso",
        "",
        "Introdução solta.",
        "",
        "## O que a banca cobra",
        "- 🆕 fogo alto",
        "",
        "🆕 | item | qtd |",
        "| --- | --- |",
        "🆕 | ovo | 1 |",
        "",
        "```",
        "🆕 passo",
        "```",
        "  - 🆕 forma com furos",
        "\t- 🆕 tabulado",
        "🆕 ### ponto do açúcar",
        "",
        "## História",
        "- lenda que não marca",
        "",
        "## Pegadinhas do óleo",
        "1. 🆕 óleo frio demais",
        "",
        "## Sobrou",
        "texto livre",
      ].join("\n")
    );
  });

  it("mudança só de erros e data mantém a folha vista", () => {
    const base = [
      "---",
      "erros: 1",
      "atualizado: 2024-01-01",
      "---",
      "> [!summary]",
      "> Caldo claro.",
    ].join("\n");
    const mudou = [
      "---",
      "erros: 7",
      "atualizado: 2024-08-08",
      "---",
      "> [!summary]",
      "> Caldo claro.",
    ].join("\n");
    expect(linhasConteudo(mudou)).toEqual(linhasConteudo(base));
    expect(estadoFolha(mudou, linhasConteudo(base))).toBe("visto");
    const out = marcarConteudo(mudou, linhasConteudo(base));
    expect(out).not.toContain("🆕");
    expect(out).not.toContain("erros:");
    expect(out).toBe("> [!summary]\n> Caldo claro.");
  });

  it("linha só removida deixa a folha nova sem marca", () => {
    const texto = ["> [!summary]", "> Caldo claro."].join("\n");
    const seen = ["Caldo claro.", "- louro"];
    expect(estadoFolha(texto, seen)).toBe("novo");
    expect(marcarConteudo(texto, seen)).toBe(texto);
  });

  it("a mesma lista em outra ordem fica nova e sem 🆕", () => {
    const texto = ["## O que a banca cobra", "- alfa", "- beta"].join("\n");
    expect(estadoFolha(texto, ["- beta", "- alfa"])).toBe("novo");
    expect(marcarConteudo(texto, ["- beta", "- alfa"])).toBe(texto);
    expect(estadoFolha(texto, ["- alfa", "- beta"])).toBe("visto");
    expect(marcarConteudo(texto, linhasConteudo(texto))).not.toContain("🆕");
  });

  it("frontmatter sem fechar não conta erros", () => {
    const cru = "---\nerros: 8\n> [!summary]\n> Caldo.\n";
    const arvore = montarArvore("Culinária", "## Mapa\n- [[Cru]]\n", [
      nota("Cru", cru),
    ]);
    expect(arvore.raiz.filhos[0].erros).toBe(0);
    expect(arvore.raiz.filhos[0].linhas).toEqual(["Caldo."]);
    expect(arvore.raiz.filhos[0].resumo).toBe("Caldo.");
  });

  it("pinta a folha e sobe o estado até a raiz", () => {
    const arvore = cozinha();
    expect(no(arvore, "Carbonara").estado).toBe("visto");
    expect(no(arvore, "Pesto").estado).toBe("visto");
    expect(no(arvore, "nó:Massas").estado).toBe("visto");
    expect(no(arvore, "Polenta").estado).toBe("visto");
    expect(no(arvore, "Risoto").estado).toBe("novo");
    expect(no(arvore, "nó:Sem classificação").estado).toBe("novo");
    expect(no(arvore, "Bechamel").estado).toBe("novo");
    expect(no(arvore, "nó:Molhos").estado).toBe("novo");
    expect(arvore.raiz.estado).toBe("novo");
    expect(no(arvore, "Carbonara").resumo).toBe(
      "Massa al dente com gema cremosa."
    );
    expect(no(arvore, "Bechamel").resumo).toBe("");

    const tudoVisto = montarArvore(
      "Culinária",
      "## Mapa\n- [[Pesto]]\n",
      [nota("Pesto", pesto)],
      { "Culinária/Pesto.md": linhasConteudo(pesto) }
    );
    expect(tudoVisto.raiz.estado).toBe("visto");
    expect(tudoVisto.raiz.filhos.map((f) => f.titulo)).toEqual(["Pesto"]);
  });
});

describe("grafo do mapa", () => {
  it("liga filhos na ordem do hub e posiciona a árvore", () => {
    const arvore = cozinha();
    const grafo = grafoMapa(arvore);
    const { nodes } = grafo;
    const filhos = (id: string) => [...nodes[id].children];
    expect(grafo.raiz).toBe("raiz");
    expect(nodes["raiz"].title).toBe("Culinária");
    expect(filhos("nó:Massas")).toEqual(["Pesto", "Carbonara"]);
    expect(filhos("nó:Molhos/Brancos")).toEqual(["Bechamel"]);
    expect(filhos("nó:Molhos")).toContain("Tomate");
    expect(filhos("nó:Sem classificação")).toContain("Risoto");
    expect(filhos("raiz")).toContain("nó:Massas");

    expect(nodes["Carbonara"].title).toBe("Espaguete à carbonara");
    expect(nodes["Carbonara"].path).toBe("Culinária/Carbonara.md");
    expect(nodes["Carbonara"].sub).toBe("Massa al dente com gema cremosa.");
    expect(nodes["Carbonara"].meta).toBe("erros: 2");
    expect(nodes["Carbonara"].color).toBe("#1abc9c");
    expect(nodes["nó:Massas"].color).toBe("#1abc9c");
    expect(nodes["nó:Massas"].meta).toBe("erros: 2");
    expect(nodes["nó:Massas"].sub).toBe("");
    expect(nodes["Bechamel"].sub).toBe("");
    expect(nodes["Bechamel"].meta).toBe("erros: 1");
    expect(nodes["Bechamel"].color).toBe("#f1c40f");
    expect(nodes["raiz"].meta).toBe("erros: 10");
    expect(nodes["raiz"].color).toBe("#f1c40f");
    expect(nodes["Polenta"].color).toBe("#1abc9c");
    expect(nodes["Risoto"].color).toBe("#f1c40f");
    expect(nodes["_rascunho"]).toBeUndefined();

    const vis = visibleIds(arvore, { recolhidos: [], soNovos: false });
    const layout = dispor(grafo, vis);
    expect(layout.ordem).toHaveLength(12);
    expect(layout.ordem[0]).toBe("raiz");
    expect(nodes["raiz"].x).toBeLessThan(nodes["nó:Massas"].x ?? 0);
    expect(nodes["nó:Massas"].x).toBeLessThan(nodes["Pesto"].x ?? 0);
    expect(nodes["Pesto"].x).toBeLessThan(nodes["Bechamel"].x ?? 0);
    for (const nodo of Object.values(nodes)) {
      expect(nodo.y).toEqual(expect.any(Number));
      expect(nodo.w).toEqual(expect.any(Number));
      expect(nodo.h).toEqual(expect.any(Number));
    }
    expect(layout.contentBottom).toBeGreaterThan(0);
    expect(layout.contentRight).toBeGreaterThan(nodes["raiz"].x ?? 0);
  });
});

describe("visibilidade", () => {
  it("mostra tudo, esconde a subárvore recolhida e filtra só os novos", () => {
    const arvore = cozinha();
    const todos = visibleIds(arvore, { recolhidos: [], soNovos: false });
    expect(todos.size).toBe(12);
    expect(todos.has("Carbonara")).toBe(true);
    expect(todos.has("_rascunho")).toBe(false);

    const recolhido = visibleIds(arvore, {
      recolhidos: ["nó:Molhos"],
      soNovos: false,
    });
    expect(recolhido.has("nó:Molhos")).toBe(true);
    expect(recolhido.has("Caldo")).toBe(true);
    expect(recolhido.has("nó:Molhos/Brancos")).toBe(false);
    expect(recolhido.has("Bechamel")).toBe(false);
    expect(recolhido.has("Tomate")).toBe(false);
    expect(recolhido.has("Pesto")).toBe(true);

    const soNovos = visibleIds(arvore, { recolhidos: [], soNovos: true });
    expect([...soNovos].sort()).toEqual(
      [
        "raiz",
        "nó:Molhos",
        "nó:Molhos/Brancos",
        "Bechamel",
        "Tomate",
        "Caldo",
        "nó:Sem classificação",
        "Risoto",
      ].sort()
    );

    const junto = visibleIds(arvore, {
      recolhidos: ["nó:Molhos"],
      soNovos: true,
    });
    expect([...junto].sort()).toEqual(
      ["raiz", "nó:Molhos", "Caldo", "nó:Sem classificação", "Risoto"].sort()
    );

    const raizFechada = visibleIds(arvore, {
      recolhidos: ["raiz"],
      soNovos: false,
    });
    expect([...raizFechada]).toEqual(["raiz"]);

    const tudoVisto = montarArvore(
      "Culinária",
      "## Mapa\n- [[Pesto]]\n",
      [nota("Pesto", pesto)],
      { "Culinária/Pesto.md": linhasConteudo(pesto) }
    );
    expect(visibleIds(tudoVisto, { recolhidos: [], soNovos: true }).size).toBe(0);
  });
});

describe("exportação", () => {
  it("indenta com tab, respeita só novos e inclui o conteúdo plano", () => {
    const arvore = cozinha();
    expect(exportarMapa(arvore, { soNovos: false, conteudo: false })).toBe(
      [
        tab(0, "Culinária"),
        tab(1, "Massas"),
        tab(2, "Pesto"),
        tab(2, "Espaguete à carbonara"),
        tab(1, "Molhos"),
        tab(2, "Brancos"),
        tab(3, "Bechamel"),
        tab(2, "Tomate"),
        tab(1, "Caldo"),
        tab(1, "Sem classificação"),
        tab(2, "Risoto"),
        tab(2, "Polenta"),
      ].join("\n")
    );
    expect(exportarMapa(arvore, { soNovos: true, conteudo: false })).toBe(
      [
        tab(0, "Culinária"),
        tab(1, "Molhos"),
        tab(2, "Brancos"),
        tab(3, "Bechamel"),
        tab(2, "Tomate"),
        tab(1, "Caldo"),
        tab(1, "Sem classificação"),
        tab(2, "Risoto"),
      ].join("\n")
    );

    const soPesto = montarArvore("Culinária", "## Mapa\n- [[Pesto]]\n", [
      nota("Pesto", pesto),
    ]);
    expect(exportarMapa(soPesto, { soNovos: false, conteudo: true })).toBe(
      [
        tab(0, "Culinária"),
        tab(1, "Pesto"),
        tab(2, "Molho de manjericão com pinhão."),
        tab(2, "bater manjericão com azeite"),
        tab(2, "não aquecer o molho"),
      ].join("\n")
    );
    expect(exportarMapa(soPesto, { soNovos: true, conteudo: true })).toContain(
      "bater manjericão com azeite"
    );
    expect(exportarMapa(soPesto, { soNovos: false, conteudo: true })).not.toContain(
      "azeite por cima"
    );
  });
});
