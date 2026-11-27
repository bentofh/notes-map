import { describe, expect, it } from "vitest";
import { dispor } from "../src/layout";
import { grafoMapa, montarArvore, visibleIds } from "../src/model";

const hub = `## Mapa
- Massas
  - [[Nhoque]]
  - [[Lasanha]]
  - [[Ravioli]]
- Molhos
  - Quentes
    - Brancos
      - [[Bechamel]]
      - [[Velouté]]
      - [[Mornay]]
`;
const nomes = ["Nhoque", "Lasanha", "Ravioli", "Bechamel", "Velouté", "Mornay"];
const arvore = montarArvore(
  "Cozinha",
  hub,
  nomes.map((nome) => ({ nome, caminho: `${nome}.md`, texto: "" }))
);

describe("dispor", () => {
  const grafo = grafoMapa(arvore);
  const vis = visibleIds(arvore, { recolhidos: [], soNovos: false });
  const r = dispor(grafo, vis);
  const nos = Object.values(grafo.nodes);
  const meio = (y = 0, h = 0) => y + h / 2;

  it("centraliza cada pai nos filhos", () => {
    for (const pai of nos.filter((n) => n.children.size > 0)) {
      const filhos = [...pai.children].map((id) => grafo.nodes[id]);
      const topo = Math.min(...filhos.map((f) => f?.y ?? 0));
      const base = Math.max(...filhos.map((f) => (f?.y ?? 0) + (f?.h ?? 0)));
      expect(meio(pai.y, pai.h)).toBeCloseTo((topo + base) / 2);
    }
  });

  it("mantém a subárvore funda abaixo da anterior", () => {
    expect(grafo.nodes["Bechamel"]?.y ?? 0).toBeGreaterThan(
      grafo.nodes["Ravioli"]?.y ?? 0
    );
  });

  it("não sobrepõe cards da mesma coluna", () => {
    for (const a of nos) {
      for (const b of nos) {
        if (a === b || a.x !== b.x || (a.y ?? 0) > (b.y ?? 0)) continue;
        expect((a.y ?? 0) + (a.h ?? 0)).toBeLessThanOrEqual(b.y ?? 0);
      }
    }
  });

  it("mede a largura só pelos níveis visíveis", () => {
    const fechado = visibleIds(arvore, {
      recolhidos: ["nó:Massas", "nó:Molhos"],
      soNovos: false,
    });
    expect(dispor(grafoMapa(arvore), fechado).contentRight).toBeLessThan(
      r.contentRight
    );
  });
});
