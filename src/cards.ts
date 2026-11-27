// Tipos e medidas dos cards. O layout dimensiona com estes valores e o renderer desenha com eles:
// mudar aqui ajusta os dois.

export const CARD_W = 270; // largura do card
export const V_GAP = 12; // espaço vertical entre irmãos
export const COL_GAP = 150; // espaço horizontal entre níveis
export const TOP = 64; // margem acima da árvore (abaixo da barra)
export const MIN_H = 44; // altura mínima do card
export const TITLE_LINES = 2; // linhas do título antes de cortar
export const SUB_LINES = 1; // linhas do resumo antes de cortar

export const CARD_METRICS = {
  padTop: 14,
  padBottom: 14,
  padLeft: 14,
  padRight: 16,
  padRightToggle: 42, // reserva o botão de recolher
  titleSize: 12,
  titleLine: 16,
  subSize: 10.5,
  subLine: 15,
  metaSize: 9.5,
  metaLine: 14,
} as const;

export interface MNode {
  id: string;
  levelIdx: number; // 0 = matéria
  path: string; // caminho da nota (ou o id, em nó intermediário)
  title: string;
  sub: string;
  meta: string;
  color: string;
  children: Set<string>; // na ordem do hub
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface RNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  title: string;
  sub: string;
  meta: string;
  hasKids: boolean;
  collapsed: boolean;
}

export interface REdge {
  a: string; // pai
  b: string; // filho
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

export interface RenderModel {
  nodes: RNode[];
  edges: REdge[];
  contentRight: number;
  contentBottom: number;
}

export const wrap = (
  s: string,
  width: number,
  size: number,
  max: number
): string[] => {
  const cpl = Math.max(8, Math.floor(width / (size * 0.55)));
  const out: string[] = [];
  let cur = "";
  for (const w of String(s).split(/\s+/)) {
    if ((cur + " " + w).trim().length > cpl) {
      out.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  return out.slice(0, max);
};

// o resumo fica abaixo do botão de recolher, então usa a largura inteira
export const subWidth = (cardW: number) =>
  cardW - CARD_METRICS.padLeft - CARD_METRICS.padRight;

// altura que abraça o conteúdo do card
export const cardContentHeight = (n: MNode): number => {
  const M = CARD_METRICS;
  const padR = n.children.size > 0 ? M.padRightToggle : M.padRight;
  const tLines =
    wrap(n.title, CARD_W - M.padLeft - padR, M.titleSize, TITLE_LINES).length ||
    1;
  const sLines = n.sub
    ? wrap(n.sub, subWidth(CARD_W), M.subSize, SUB_LINES).length || 1
    : 0;
  return (
    M.padTop +
    tLines * M.titleLine +
    sLines * M.subLine +
    (n.meta ? M.metaLine : 0) +
    M.padBottom
  );
};
