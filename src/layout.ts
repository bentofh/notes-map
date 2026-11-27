// Árvore em blocos: cada subárvore ocupa a sua faixa vertical e o pai fica no centro dos filhos,
// em qualquer profundidade. Preenche x/y/w/h dos nós visíveis.

import {
  CARD_W,
  COL_GAP,
  MIN_H,
  TOP,
  V_GAP,
  cardContentHeight,
} from "./cards";
import type { MNode } from "./cards";
import type { GrafoWiki } from "./model";

export function dispor(
  grafo: GrafoWiki,
  vis: ReadonlySet<string>
): { ordem: string[]; contentRight: number; contentBottom: number } {
  const { nodes } = grafo;
  const ordem: string[] = [];
  let contentRight = 0;
  let contentBottom = TOP;

  const descer = (n: MNode, dy: number) => {
    if (n.y !== undefined) n.y += dy;
    for (const id of n.children) {
      const filho = nodes[id];
      if (filho && vis.has(id)) descer(filho, dy);
    }
  };

  // coloca a subárvore a partir de `inicio` e devolve onde a faixa dela termina
  const colocar = (n: MNode, inicio: number): number => {
    ordem.push(n.id);
    n.w = CARD_W;
    n.h = Math.max(MIN_H, cardContentHeight(n));
    n.x = 40 + n.levelIdx * (CARD_W + COL_GAP);
    contentRight = Math.max(contentRight, n.x + n.w);

    const filhos: MNode[] = [];
    for (const id of n.children) {
      const filho = nodes[id];
      if (filho && vis.has(id)) filhos.push(filho);
    }
    let fim = inicio;
    for (const filho of filhos) {
      fim = colocar(filho, fim === inicio ? inicio : fim + V_GAP);
    }

    const primeiro = filhos[0];
    const ultimo = filhos[filhos.length - 1];
    if (!primeiro || !ultimo) {
      n.y = inicio;
      fim = inicio + n.h;
    } else {
      const centro =
        ((primeiro.y ?? inicio) + (ultimo.y ?? inicio) + (ultimo.h ?? 0)) / 2;
      n.y = centro - n.h / 2;
      // pai mais alto que os filhos: empurra a faixa toda para baixo
      const sobra = inicio - n.y;
      if (sobra > 0) {
        descer(n, sobra);
        fim += sobra;
      }
      fim = Math.max(fim, n.y + n.h);
    }
    contentBottom = Math.max(contentBottom, fim + V_GAP);
    return fim;
  };

  const raiz = nodes[grafo.raiz];
  if (raiz && vis.has(raiz.id)) colocar(raiz, TOP);
  return { ordem, contentRight, contentBottom };
}
