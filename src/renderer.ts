// Desenha um RenderModel (já posicionado) dentro de um grupo SVG.

import {
  CARD_METRICS,
  SUB_LINES,
  TITLE_LINES,
  subWidth,
  wrap,
} from "./cards";
import type { RenderModel } from "./cards";

const NS = "http://www.w3.org/2000/svg";

export interface RendererCallbacks {
  onToggle(id: string): void; // clique em recolher/expandir
}

// elementos usados para destacar o caminho e a busca depois do desenho
export interface RenderHandles {
  nodeEls: Record<string, SVGElement>;
  links: { el: SVGElement; a: string; b: string }[];
}

export function renderModel(
  doc: Document,
  rootG: SVGElement,
  model: RenderModel,
  cb: RendererCallbacks
): RenderHandles {
  const svgEl = (
    tag: string,
    attrs: Record<string, string | number>,
    parent: Element
  ): SVGElement => {
    const e = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent.appendChild(e);
    return e;
  };

  while (rootG.firstChild) rootG.removeChild(rootG.firstChild);
  const links: RenderHandles["links"] = [];
  const nodeEls: RenderHandles["nodeEls"] = {};
  const M = CARD_METRICS;

  const linkLayer = svgEl("g", {}, rootG);
  const nodeLayer = svgEl("g", {}, rootG);

  // ligações: meio da direita do pai -> meio da esquerda do filho
  for (const e of model.edges) {
    const mx = (e.x1 + e.x2) / 2;
    const path = svgEl(
      "path",
      {
        class: "mm-link",
        d: `M${e.x1},${e.y1} C${mx},${e.y1} ${mx},${e.y2} ${e.x2},${e.y2}`,
        stroke: e.color,
        "stroke-width": 2.5,
      },
      linkLayer
    );
    links.push({ el: path, a: e.a, b: e.b });
  }

  for (const n of model.nodes) {
    const g = svgEl("g", { class: "mm-node" }, nodeLayer);
    svgEl(
      "rect",
      {
        class: "mm-box",
        x: n.x,
        y: n.y,
        width: n.w,
        height: n.h,
        rx: 9,
        stroke: n.color,
      },
      g
    );

    const padR = n.hasKids ? M.padRightToggle : M.padRight;
    const lines: { t: string; cls: string; size: number; lh: number }[] = [];
    const cortou = (partes: string[], inteiro: string) =>
      partes.join(" ").length < inteiro.replace(/\s+/g, " ").trim().length;

    const titulo = wrap(
      n.title,
      n.w - M.padLeft - padR,
      M.titleSize,
      TITLE_LINES
    );
    let truncated = cortou(titulo, n.title);
    for (const t of titulo)
      lines.push({ t, cls: "mm-t1", size: M.titleSize, lh: M.titleLine });
    if (n.sub) {
      const sub = wrap(n.sub, subWidth(n.w), M.subSize, SUB_LINES);
      if (cortou(sub, n.sub)) truncated = true;
      for (const t of sub)
        lines.push({ t, cls: "mm-t2", size: M.subSize, lh: M.subLine });
    }
    if (n.meta)
      lines.push({
        t: n.meta,
        cls: "mm-meta",
        size: M.metaSize,
        lh: M.metaLine,
      });

    // bloco de texto centrado na altura do card
    const totalH = lines.reduce((s, b) => s + b.lh, 0);
    const firstSize = lines[0]?.size ?? M.titleSize;
    const freeH = Math.max(totalH, n.h - M.padTop - M.padBottom);
    let ty = n.y + M.padTop + (freeH - totalH) / 2 + firstSize;
    for (const b of lines) {
      svgEl(
        "text",
        { class: b.cls, x: n.x + M.padLeft, y: ty, "font-size": b.size },
        g
      ).textContent = b.t;
      ty += b.lh;
    }

    // dica nativa com o texto completo quando algo foi cortado
    if (truncated)
      svgEl("title", {}, g).textContent = n.title + (n.sub ? "\n" + n.sub : "");

    // botão de recolher no canto superior direito
    if (n.hasKids) {
      const cx = n.x + n.w - 16;
      const cy = n.y + 15;
      const tg = svgEl(
        "g",
        { class: "mm-toggle" + (n.collapsed ? " mm-collapsed" : "") },
        g
      );
      svgEl("circle", { cx, cy, r: n.collapsed ? 9 : 8 }, tg);
      svgEl("text", { x: cx, y: cy + 4 }, tg).textContent = n.collapsed
        ? "+"
        : "−";
      tg.addEventListener("click", (ev) => {
        ev.stopPropagation();
        cb.onToggle(n.id);
      });
    }

    nodeEls[n.id] = g;
  }

  return { nodeEls, links };
}
