// Aba do mapa: barra fina no topo, SVG com pan/zoom e redraw sem perder a câmera.

import {
  App,
  ItemView,
  Menu,
  Notice,
  TAbstractFile,
  TFile,
  TFolder,
  WorkspaceLeaf,
} from "obsidian";
import type { MNode, RenderModel } from "./cards";
import { attachPanZoom, type PanZoom } from "./panzoom";
import { renderModel } from "./renderer";
import {
  exportarMapa,
  grafoMapa,
  linhasConteudo,
  montarArvore,
  visibleIds,
  type ArvoreWiki,
  type GrafoWiki,
  type NoWiki,
  type NotaWiki,
} from "./model";
import { dispor } from "./layout";
import { confirmarRevisao, NotaModal } from "./nota";
import type WikiMapaPlugin from "./main";

export const TIPO_VISTA = "wiki-mapa";

const ATRASO_MS = 200;
const ARRASTE_PX = 5;

interface Materia {
  nome: string;
  pasta: string;
  hub: string;
  hubArquivo: TFile;
  pastaArquivo: TFolder;
}

interface Ui {
  seletor: HTMLSelectElement;
  busca: HTMLInputElement;
  botaoNovos: HTMLButtonElement;
  botaoVoltar: HTMLButtonElement;
  mapa: HTMLDivElement;
  aviso: HTMLDivElement;
  svg: SVGSVGElement;
  rootG: SVGGElement;
}

interface Caixa {
  x: number;
  y: number;
  w: number;
  h: number;
}

function nfc(s: string): string {
  return s.normalize("NFC");
}

function diretorio(caminho: string): string {
  const n = nfc(caminho);
  const i = n.lastIndexOf("/");
  return i < 0 ? "" : n.slice(0, i);
}

export async function temSecaoMapa(app: App, arquivo: TFile): Promise<boolean> {
  const cache = app.metadataCache.getFileCache(arquivo);
  if (cache) {
    return (cache.headings ?? []).some(
      (h) => h.level === 2 && nfc(h.heading).trim() === "Mapa"
    );
  }
  const texto = nfc(await app.vault.cachedRead(arquivo));
  for (const linha of texto.split("\n")) {
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(linha.trim());
    const titulo = m?.[1] ?? "";
    if (titulo.trim() === "Mapa") return true;
  }
  return false;
}

function ehHub(arquivo: TFile): boolean {
  const pai = arquivo.parent;
  if (!pai || pai.isRoot()) return false;
  return nfc(arquivo.basename) === `_${nfc(pai.name)}`;
}

function notasDaPasta(pasta: TFolder): TFile[] {
  const saida: TFile[] = [];
  for (const filho of pasta.children) {
    if (!(filho instanceof TFile) || filho.extension !== "md") continue;
    if (nfc(filho.basename).startsWith("_")) continue;
    saida.push(filho);
  }
  return saida;
}

function caixaDe(n: MNode): Caixa | null {
  const { x, y, w, h } = n;
  if (x === undefined || y === undefined || w === undefined || h === undefined) {
    return null;
  }
  return { x, y, w, h };
}

function casaBusca(no: MNode, termo: string): boolean {
  if (!termo) return false;
  const texto = `${no.title}\n${no.sub}`.normalize("NFC").toLowerCase();
  return texto.includes(termo);
}

function coletarFolhas(no: NoWiki, folhas: Set<string>): void {
  if (no.tipo === "folha") folhas.add(no.id);
  for (const filho of no.filhos) coletarFolhas(filho, folhas);
}

function idsRecolhiveis(no: NoWiki, eRaiz: boolean, ids: string[]): void {
  if (!eRaiz && no.filhos.length > 0) ids.push(no.id);
  for (const filho of no.filhos) idsRecolhiveis(filho, false, ids);
}

function mensagemErro(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return "Não foi possível montar o mapa.";
}

function buscarNo(no: NoWiki, id: string): NoWiki | null {
  if (no.id === id) return no;
  for (const filho of no.filhos) {
    const achou = buscarNo(filho, id);
    if (achou) return achou;
  }
  return null;
}

function caminhosFolhas(no: NoWiki, saida: string[]): void {
  if (no.tipo === "folha") {
    if (no.caminho) saida.push(no.caminho);
    return;
  }
  for (const filho of no.filhos) caminhosFolhas(filho, saida);
}

function modeloVisivel(
  grafo: GrafoWiki,
  vis: Set<string>,
  recolhidos: ReadonlySet<string>
): RenderModel {
  const { nodes } = grafo;
  const { ordem, contentBottom, contentRight } = dispor(grafo, vis);
  const desenhados: RenderModel["nodes"] = [];
  for (const id of ordem) {
    const n = nodes[id];
    if (!n) continue;
    const caixa = caixaDe(n);
    if (!caixa) continue;
    desenhados.push({
      id: n.id,
      x: caixa.x,
      y: caixa.y,
      w: caixa.w,
      h: caixa.h,
      color: n.color,
      title: n.title,
      sub: n.sub,
      meta: n.meta,
      hasKids: n.children.size > 0,
      collapsed: recolhidos.has(n.id),
    });
  }
  const edges: RenderModel["edges"] = [];
  for (const p of Object.values(nodes)) {
    if (!vis.has(p.id)) continue;
    const pai = caixaDe(p);
    if (!pai) continue;
    for (const cid of p.children) {
      if (!vis.has(cid)) continue;
      const filhoNo = nodes[cid];
      if (!filhoNo) continue;
      const filho = caixaDe(filhoNo);
      if (!filho) continue;
      edges.push({
        a: p.id,
        b: cid,
        x1: pai.x + pai.w,
        y1: pai.y + pai.h / 2,
        x2: filho.x,
        y2: filho.y + filho.h / 2,
        color: p.color,
      });
    }
  }
  return { nodes: desenhados, edges, contentRight, contentBottom };
}

export class WikiMapaView extends ItemView {
  private ui: Ui | null = null;
  private zoom: PanZoom | null = null;
  private materias: Materia[] = [];
  private arvore: ArvoreWiki | null = null;
  private nodes: Record<string, MNode> = {};
  private folhas = new Set<string>();
  private recolhidos = new Set<string>();
  private nodeEls: Record<string, SVGElement> = {};
  private links: { el: SVGElement; a: string; b: string }[] = [];
  private subir: Record<string, Set<string>> = {};
  private selecionado: string | null = null;
  private foco: string | null = null; // raiz temporária; nunca é salva
  private termo = "";
  private soNovos = false;
  private pastaAtual = "";
  private pastaCarregada = "";
  private pedida = ""; // matéria pedida pelo menu da pasta
  private hubAtual = "";
  private largura = 0;
  private altura = 0;
  private token = 0;
  private timer: ReturnType<Window["setTimeout"]> | null = null;
  private querEnquadrar = false;
  private silencio = false;
  private arquivos = new Map<string, TFile>();
  private materiaAtual: Materia | null = null;
  private janelaNota: NotaModal | null = null;
  private origemClique: { x: number; y: number } | null = null;
  private cliqueArrastado = false;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: WikiMapaPlugin
  ) {
    super(leaf);
  }

  override getViewType(): string {
    return TIPO_VISTA;
  }

  override getDisplayText(): string {
    return "Wiki Mapa";
  }

  override getIcon() {
    return "map";
  }

  override async onOpen(): Promise<void> {
    this.montar();
    this.ouvirArquivos();
    await this.redesenhar(true);
  }

  async mostrar(pasta: string): Promise<void> {
    this.pedida = pasta;
    await this.redesenhar(true);
  }

  override async onClose(): Promise<void> {
    this.token += 1;
    this.fecharNota();
    if (this.timer !== null) {
      this.relogio().clearTimeout(this.timer);
      this.timer = null;
    }
    this.contentEl.empty();
    this.contentEl.removeClass("wm-raiz");
    this.ui = null;
    this.zoom = null;
  }

  temArvore(): boolean {
    return this.arvore !== null && this.materiaAtual !== null;
  }

  openLeaf(id: string): void {
    const arvore = this.arvore;
    if (!arvore) return;
    const no = buscarNo(arvore.raiz, id);
    if (!no || no.tipo !== "folha" || !no.caminho) return;
    const arquivo = this.arquivoDaNota(no.caminho);
    if (!arquivo) {
      new Notice("Não encontrei a nota.");
      return;
    }
    this.fecharNota();
    const modal = new NotaModal(
      this.plugin,
      arquivo,
      no.titulo,
      () => {
        void this.redesenhar(false);
      },
      () => this.app.workspace.getMostRecentLeaf()?.view instanceof WikiMapaView
    );
    this.janelaNota = modal;
    modal.open();
  }

  marcarTudo(): void {
    const arvore = this.arvore;
    const materia = this.materiaAtual;
    if (!arvore || !materia) return;
    const caminhos: string[] = [];
    caminhosFolhas(arvore.raiz, caminhos);
    void this.confirmarEMarcar(materia.nome, caminhos);
  }

  exportar(conteudo: boolean): void {
    const arvore = this.arvore;
    const materia = this.materiaAtual;
    if (!arvore || !materia) return;
    const texto = exportarMapa(arvore, { soNovos: this.soNovos, conteudo });
    const destino = materia.pastaArquivo;
    const pasta = destino.path;
    const nome = `_Mapa ${materia.nome}.txt`;
    const caminho = pasta ? `${pasta}/${nome}` : nome;
    void this.gravarExportacao(destino, nome, caminho, texto);
  }

  private relogio(): Window {
    return this.contentEl.ownerDocument.defaultView ?? activeWindow;
  }

  private montar(): void {
    const raiz = this.contentEl;
    raiz.empty();
    raiz.addClass("wm-raiz");
    const barra = raiz.createDiv({ cls: "wm-barra" });
    const botaoVoltar = barra.createEl("button", {
      cls: "wm-botao mod-cta",
      text: "← Voltar à raiz",
      attr: { type: "button" },
    });
    botaoVoltar.hide();
    const seletor = barra.createEl("select", {
      cls: "wm-seletor",
      attr: { "aria-label": "Matéria" },
    });
    const busca = barra.createEl("input", {
      cls: "wm-busca",
      attr: { type: "search", placeholder: "Buscar", "aria-label": "Buscar" },
    });
    const expandir = barra.createEl("button", {
      cls: "wm-botao",
      text: "Expandir tudo",
      attr: { type: "button" },
    });
    const recolher = barra.createEl("button", {
      cls: "wm-botao",
      text: "Recolher tudo",
      attr: { type: "button" },
    });
    const botaoNovos = barra.createEl("button", {
      cls: "wm-botao",
      text: "Só amarelos",
      attr: { type: "button", "aria-pressed": "false" },
    });
    const enquadrar = barra.createEl("button", {
      cls: "wm-botao",
      text: "Enquadrar",
      attr: { type: "button" },
    });
    const mapa = raiz.createDiv({ cls: "wm-mapa" });
    const svg = mapa.createSvg("svg", { cls: "wm-svg" });
    const rootG = svg.createSvg("g");
    const aviso = mapa.createDiv({ cls: "wm-aviso" });
    this.ui = {
      seletor,
      busca,
      botaoNovos,
      botaoVoltar,
      mapa,
      aviso,
      svg,
      rootG,
    };
    this.registerDomEvent(botaoVoltar, "click", () => {
      this.focar(null);
    });
    this.registerDomEvent(mapa, "contextmenu", (ev) => {
      if (!this.foco) return;
      ev.preventDefault();
      const menu = new Menu();
      this.itemVoltar(menu);
      menu.showAtMouseEvent(ev);
    });

    this.registerDomEvent(seletor, "change", () => {
      if (this.silencio || seletor.value === this.pastaCarregada) return;
      void this.redesenhar(true);
    });
    this.registerDomEvent(busca, "input", () => {
      this.termo = nfc(busca.value).trim().toLowerCase();
      this.reaplicar();
    });
    this.registerDomEvent(expandir, "click", () => {
      this.expandirTudo();
    });
    this.registerDomEvent(recolher, "click", () => {
      this.recolherTudo();
    });
    this.registerDomEvent(botaoNovos, "click", () => {
      this.soNovos = !this.soNovos;
      botaoNovos.toggleClass("wm-on", this.soNovos);
      botaoNovos.setAttr("aria-pressed", this.soNovos ? "true" : "false");
      void this.redesenhar(true);
    });
    this.registerDomEvent(enquadrar, "click", () => {
      this.zoom?.fit();
    });
    this.registerDomEvent(mapa, "click", (ev) => {
      if (this.cliqueArrastado) return;
      const alvo = ev.target;
      if (alvo instanceof Element && alvo.closest(".mm-node")) return;
      this.selecionado = null;
      this.reaplicar();
    });
    // Captura antes do click do nó: mais de 5px entre mousedown e click é arraste.
    this.registerDomEvent(mapa, "mousedown", (ev) => {
      this.origemClique = { x: ev.clientX, y: ev.clientY };
      this.cliqueArrastado = false;
    });
    this.registerDomEvent(
      mapa,
      "click",
      (ev) => {
        const origem = this.origemClique;
        this.origemClique = null;
        if (!origem) {
          this.cliqueArrastado = false;
          return;
        }
        const dx = ev.clientX - origem.x;
        const dy = ev.clientY - origem.y;
        this.cliqueArrastado = Math.hypot(dx, dy) > ARRASTE_PX;
      },
      { capture: true }
    );

    const janela = this.relogio();
    this.zoom = attachPanZoom({
      stage: mapa,
      rootG,
      dragClass: "wm-arrastando",
      getViewport: () => ({
        w: svg.clientWidth || mapa.clientWidth,
        h: svg.clientHeight || mapa.clientHeight,
      }),
      getContent: () => ({ right: this.largura, bottom: this.altura }),
      getInsetLeft: () => 0,
      listenWindow: (type, handler) => {
        this.registerDomEvent(janela, type, handler);
      },
    });
  }

  private ouvirArquivos(): void {
    const vault = this.app.vault;
    this.registerEvent(vault.on("modify", (arquivo) => this.aoArquivo(arquivo)));
    this.registerEvent(vault.on("create", (arquivo) => this.aoArquivo(arquivo)));
    this.registerEvent(vault.on("delete", (arquivo) => this.aoArquivo(arquivo)));
    this.registerEvent(
      vault.on("rename", (arquivo, antigo) => {
        if (this.afeta(antigo) || this.afetaArquivo(arquivo)) this.agendar();
      })
    );
  }

  private aoArquivo(arquivo: TAbstractFile): void {
    if (this.afetaArquivo(arquivo)) this.agendar();
  }

  private afetaArquivo(arquivo: TAbstractFile): boolean {
    if (!(arquivo instanceof TFile) || arquivo.extension !== "md") return false;
    if (!this.pastaAtual) return ehHub(arquivo);
    return this.afeta(arquivo.path) || ehHub(arquivo);
  }

  private afeta(caminho: string): boolean {
    if (!this.pastaAtual) return false;
    return diretorio(caminho) === this.pastaAtual;
  }

  private agendar(): void {
    const janela = this.relogio();
    if (this.timer !== null) janela.clearTimeout(this.timer);
    this.timer = janela.setTimeout(() => {
      this.timer = null;
      void this.redesenhar(false);
    }, ATRASO_MS);
  }

  private async redesenhar(enquadrar: boolean): Promise<void> {
    if (enquadrar) this.querEnquadrar = true;
    if (this.timer !== null) {
      this.relogio().clearTimeout(this.timer);
      this.timer = null;
    }
    const token = ++this.token;
    const ui = this.ui;
    if (!ui || !this.zoom) return;
    try {
      const materias = await this.listarMaterias();
      if (token !== this.token) return;
      this.materias = materias;
      const preferida =
        this.pedida || ui.seletor.value || this.plugin.dados.materia;
      const pasta = this.preencherSeletor(preferida);
      this.pedida = "";
      const mudou = pasta !== this.pastaCarregada;
      const materia = this.materias.find((m) => m.pasta === pasta) ?? null;
      if (!pasta || !materia) {
        this.pastaCarregada = "";
        this.pastaAtual = "";
        this.hubAtual = "";
        this.arvore = null;
        this.materiaAtual = null;
        this.arquivos = new Map();
        this.limparDesenho();
        this.mostrarAviso("Nenhuma matéria com a seção Mapa.", false);
        this.posicionar(token, mudou);
        return;
      }
      if (mudou) {
        this.pastaCarregada = pasta;
        this.selecionado = null;
        this.foco = null;
        this.carregarRecolhidos(materia.hub);
        if (this.plugin.dados.materia !== pasta) {
          this.plugin.dados.materia = pasta;
          void this.plugin.salvar();
        }
      }
      this.pastaAtual = pasta;
      const hubTexto = nfc(await this.app.vault.cachedRead(materia.hubArquivo));
      const lista = notasDaPasta(materia.pastaArquivo);
      const notas = await Promise.all(
        lista.map((arquivo) => this.lerNota(arquivo))
      );
      if (token !== this.token) return;
      const arquivos = new Map<string, TFile>();
      for (let i = 0; i < lista.length; i++) {
        const arquivo = lista[i];
        const nota = notas[i];
        if (!arquivo || !nota) continue;
        arquivos.set(nota.caminho, arquivo);
      }
      this.arquivos = arquivos;
      this.materiaAtual = materia;
      const arvore = montarArvore(
        materia.nome,
        hubTexto,
        notas,
        this.plugin.dados.seen
      );
      this.arvore = arvore;
      const exibida = this.arvoreExibida(arvore);
      ui.botaoVoltar.toggle(this.foco !== null);
      const vis = visibleIds(exibida, {
        recolhidos: [...this.recolhidos].filter((id) => id !== this.foco),
        soNovos: this.soNovos,
      });
      if (vis.size === 0) {
        this.limparDesenho();
        this.mostrarAviso("Nenhum nó amarelo neste mapa.", false);
        this.posicionar(token, mudou);
        return;
      }
      const grafo = grafoMapa(exibida);
      const fechados = new Set(this.recolhidos);
      if (this.foco) fechados.delete(this.foco);
      const model = modeloVisivel(grafo, vis, fechados);
      this.nodes = grafo.nodes;
      this.folhas = new Set();
      coletarFolhas(arvore.raiz, this.folhas);
      this.largura = model.contentRight;
      this.altura = model.contentBottom;
      this.esconderAviso();
      this.pintar(ui, model, arvore);
      this.posicionar(token, mudou);
    } catch (e) {
      if (token !== this.token) return;
      this.arvore = null;
      this.materiaAtual = null;
      this.arquivos = new Map();
      this.limparDesenho();
      this.mostrarAviso(mensagemErro(e), true);
      this.posicionar(token, false);
    }
  }

  private posicionar(token: number, mudou: boolean): void {
    if (token !== this.token) return;
    const zoom = this.zoom;
    if (!zoom) return;
    if (!(this.querEnquadrar || mudou)) {
      zoom.apply();
      return;
    }
    this.querEnquadrar = false;
    const fazer = () => {
      if (token !== this.token) return;
      this.zoom?.fit();
    };
    fazer();
    this.relogio().requestAnimationFrame(fazer);
  }

  private async listarMaterias(): Promise<Materia[]> {
    const candidatos = this.app.vault.getMarkdownFiles().filter(ehHub);
    const marcas = await Promise.all(
      candidatos.map((arquivo) => temSecaoMapa(this.app, arquivo))
    );
    const saida: Materia[] = [];
    for (let i = 0; i < candidatos.length; i++) {
      if (!marcas[i]) continue;
      const arquivo = candidatos[i];
      const pai = arquivo?.parent;
      if (!arquivo || !pai || pai.isRoot()) continue;
      saida.push({
        nome: nfc(pai.name),
        pasta: nfc(pai.path),
        hub: nfc(arquivo.path),
        hubArquivo: arquivo,
        pastaArquivo: pai,
      });
    }
    saida.sort(
      (a, b) =>
        a.nome.localeCompare(b.nome, "pt") || a.pasta.localeCompare(b.pasta, "pt")
    );
    return saida;
  }

  private async lerNota(arquivo: TFile): Promise<NotaWiki> {
    return {
      nome: nfc(arquivo.basename),
      caminho: nfc(arquivo.path),
      texto: await this.app.vault.cachedRead(arquivo),
    };
  }

  private preencherSeletor(preferida: string): string {
    const ui = this.ui;
    if (!ui) return "";
    this.silencio = true;
    let pasta = "";
    try {
      ui.seletor.empty();
      if (this.materias.length === 0) {
        const vazio = ui.seletor.createEl("option", { text: "Nenhuma matéria" });
        vazio.value = "";
      } else {
        for (const m of this.materias) {
          const op = ui.seletor.createEl("option", { text: this.rotulo(m) });
          op.value = m.pasta;
        }
        const existe = this.materias.some((m) => m.pasta === preferida);
        const primeira = this.materias[0];
        pasta = existe && preferida ? preferida : (primeira?.pasta ?? "");
      }
      ui.seletor.value = pasta;
    } finally {
      this.silencio = false;
    }
    return ui.seletor.value;
  }

  private rotulo(m: Materia): string {
    let repetido = false;
    for (const outra of this.materias) {
      if (outra !== m && outra.nome === m.nome) repetido = true;
    }
    return repetido ? m.pasta : m.nome;
  }

  private carregarRecolhidos(hub: string): void {
    this.hubAtual = hub;
    this.recolhidos = new Set(this.plugin.dados.collapsed[hub] ?? []);
  }

  private gravarRecolhidos(): void {
    if (!this.hubAtual) return;
    this.plugin.dados.collapsed[this.hubAtual] = [...this.recolhidos];
    void this.plugin.salvar();
  }

  private arvoreExibida(arvore: ArvoreWiki): ArvoreWiki {
    const no = this.foco ? buscarNo(arvore.raiz, this.foco) : null;
    if (!no) {
      this.foco = null;
      return arvore;
    }
    return { materia: arvore.materia, raiz: no };
  }

  private focar(id: string | null): void {
    this.foco = id;
    this.selecionado = null;
    void this.redesenhar(true);
  }

  private itemVoltar(menu: Menu): void {
    menu.addItem((item) =>
      item
        .setTitle("Voltar à raiz")
        .setIcon("undo-2")
        .onClick(() => this.focar(null))
    );
  }

  private abrirMenu(ev: MouseEvent, id: string): void {
    const arvore = this.arvore;
    const no = arvore ? buscarNo(arvore.raiz, id) : null;
    const podeFocar =
      !!no && no.filhos.length > 0 && no.tipo !== "raiz" && id !== this.foco;
    if (!podeFocar && !this.foco) return;
    ev.preventDefault();
    ev.stopPropagation();
    const menu = new Menu();
    if (podeFocar) {
      menu.addItem((item) =>
        item
          .setTitle("Destacar a partir daqui")
          .setIcon("focus")
          .onClick(() => this.focar(id))
      );
    }
    if (this.foco) this.itemVoltar(menu);
    menu.showAtMouseEvent(ev);
  }

  private expandirTudo(): void {
    const arvore = this.arvore;
    if (!arvore) return;
    const ids: string[] = [];
    idsRecolhiveis(this.arvoreExibida(arvore).raiz, false, ids);
    if (this.foco) for (const id of ids) this.recolhidos.delete(id);
    else this.recolhidos.clear();
    this.gravarRecolhidos();
    void this.redesenhar(true);
  }

  private recolherTudo(): void {
    const arvore = this.arvore;
    if (!arvore) return;
    const ids: string[] = [];
    idsRecolhiveis(this.arvoreExibida(arvore).raiz, true, ids);
    // com foco, o que está fora do ramo continua como estava
    if (this.foco) for (const id of ids) this.recolhidos.add(id);
    else this.recolhidos = new Set(ids);
    this.gravarRecolhidos();
    void this.redesenhar(true);
  }

  private pintar(ui: Ui, model: RenderModel, arvore: ArvoreWiki): void {
    const handles = renderModel(ui.svg.ownerDocument, ui.rootG, model, {
      onToggle: (id) => {
        if (this.recolhidos.has(id)) this.recolhidos.delete(id);
        else this.recolhidos.add(id);
        this.gravarRecolhidos();
        void this.redesenhar(true);
      },
    });
    this.links = handles.links;
    this.nodeEls = handles.nodeEls;
    this.ouvirCards();
    this.subir = {};
    for (const aresta of model.edges) {
      const sobe = this.subir[aresta.b] ?? new Set<string>();
      sobe.add(aresta.a);
      this.subir[aresta.b] = sobe;
    }
    this.pintarEstados(arvore.raiz);
    this.reaplicar();
  }

  private ouvirCards(): void {
    for (const [id, el] of Object.entries(this.nodeEls)) {
      const noBotao = (ev: Event) =>
        ev.target instanceof Element && !!ev.target.closest(".mm-toggle");
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        // o segundo clique de um duplo clique fica para o "dblclick"
        if (this.cliqueArrastado || (ev as MouseEvent).detail > 1) return;
        this.selecionado = this.selecionado === id ? null : id;
        this.reaplicar();
      });
      el.addEventListener("dblclick", (ev) => {
        if (this.cliqueArrastado || noBotao(ev) || !this.folhas.has(id)) return;
        this.selecionado = id;
        this.reaplicar();
        this.openLeaf(id);
      });
      el.addEventListener("contextmenu", (ev) => {
        this.abrirMenu(ev as MouseEvent, id);
      });
    }
  }

  private pintarEstados(no: NoWiki): void {
    const el = this.nodeEls[no.id];
    if (el) el.classList.add(no.estado === "novo" ? "wm-novo" : "wm-visto");
    for (const filho of no.filhos) this.pintarEstados(filho);
  }

  private destacar(id: string): void {
    const manter = new Set<string>([id]);
    const andar = (adj: Record<string, Set<string>>, inicio: string) => {
      const fila = [inicio];
      while (fila.length > 0) {
        const atual = fila.shift();
        if (atual === undefined) break;
        const vizinhos = adj[atual];
        if (!vizinhos) continue;
        for (const prox of vizinhos) {
          if (manter.has(prox)) continue;
          manter.add(prox);
          fila.push(prox);
        }
      }
    };
    andar(this.subir, id);
    for (const lk of this.links) {
      const quente = manter.has(lk.a) && manter.has(lk.b);
      lk.el.classList.toggle("mm-hot", quente);
      lk.el.classList.toggle("mm-dim", !quente);
    }
    for (const nid of Object.keys(this.nodeEls)) {
      const el = this.nodeEls[nid];
      if (!el) continue;
      el.classList.toggle("mm-dim", !manter.has(nid));
      el.classList.remove("mm-hit");
    }
  }

  private aplicarBusca(): void {
    for (const id of Object.keys(this.nodeEls)) {
      const no = this.nodes[id];
      const el = this.nodeEls[id];
      if (!el) continue;
      const casa = no ? casaBusca(no, this.termo) : false;
      el.classList.toggle("mm-hit", casa);
      el.classList.toggle("mm-dim", !casa);
    }
    for (const lk of this.links) {
      lk.el.classList.remove("mm-hot");
      lk.el.classList.add("mm-dim");
    }
  }

  private limparDestaque(): void {
    for (const lk of this.links) lk.el.classList.remove("mm-hot", "mm-dim");
    for (const el of Object.values(this.nodeEls)) {
      el.classList.remove("mm-dim", "mm-hit");
    }
  }

  private reaplicar(): void {
    if (this.termo) this.aplicarBusca();
    else if (this.selecionado && this.nodeEls[this.selecionado]) {
      this.destacar(this.selecionado);
    } else this.limparDestaque();
  }

  private limparDesenho(): void {
    const ui = this.ui;
    if (!ui) return;
    while (ui.rootG.firstChild) ui.rootG.removeChild(ui.rootG.firstChild);
    this.nodeEls = {};
    this.links = [];
    this.subir = {};
    this.largura = 0;
    this.altura = 0;
  }

  private mostrarAviso(texto: string, erro: boolean): void {
    const ui = this.ui;
    if (!ui) return;
    ui.aviso.setText(texto);
    ui.aviso.toggleClass("wm-erro", erro);
    ui.aviso.addClass("wm-visivel");
  }

  private esconderAviso(): void {
    const ui = this.ui;
    if (!ui) return;
    ui.aviso.removeClass("wm-visivel");
    ui.aviso.removeClass("wm-erro");
    ui.aviso.setText("");
  }

  private fecharNota(): void {
    const modal = this.janelaNota;
    this.janelaNota = null;
    if (modal?.containerEl.isConnected) modal.close();
  }

  private arquivoDaNota(caminho: string): TFile | null {
    const chave = nfc(caminho);
    const guardado = this.arquivos.get(chave);
    if (guardado) return guardado;
    const direto = this.app.vault.getAbstractFileByPath(caminho);
    if (direto instanceof TFile) return direto;
    if (chave !== caminho) {
      const porNfc = this.app.vault.getAbstractFileByPath(chave);
      if (porNfc instanceof TFile) return porNfc;
    }
    for (const arquivo of this.app.vault.getMarkdownFiles()) {
      if (nfc(arquivo.path) === chave) return arquivo;
    }
    return null;
  }

  private async confirmarEMarcar(
    materia: string,
    caminhos: string[]
  ): Promise<void> {
    const ok = await confirmarRevisao(this.app, materia);
    if (!ok) return;
    await this.gravarVistos(caminhos);
  }

  private async gravarVistos(caminhos: string[]): Promise<void> {
    let falhas = 0;
    for (const caminho of caminhos) {
      const arquivo = this.arquivoDaNota(caminho);
      if (!arquivo) {
        falhas += 1;
        continue;
      }
      try {
        const texto = await this.app.vault.cachedRead(arquivo);
        this.plugin.dados.seen[nfc(caminho)] = linhasConteudo(texto);
      } catch {
        falhas += 1;
      }
    }
    await this.plugin.salvar();
    await this.redesenhar(false);
    if (falhas === 0) return;
    new Notice(
      falhas === 1
        ? "1 nota não foi marcada."
        : `${falhas} notas não foram marcadas.`
    );
  }

  private async gravarExportacao(
    pasta: TFolder,
    nome: string,
    caminho: string,
    texto: string
  ): Promise<void> {
    try {
      // Compara em NFC: o macOS pode entregar o nome em NFD.
      const existente = pasta.children.find(
        (f): f is TFile => f instanceof TFile && nfc(f.name) === nfc(nome)
      );
      if (existente) await this.app.vault.process(existente, () => texto);
      else await this.app.vault.create(caminho, texto);
      new Notice(
        texto.length > 0
          ? `Mapa exportado para ${caminho}`
          : `Nenhum nó para exportar. Arquivo vazio em ${caminho}`
      );
    } catch (e) {
      const detalhe = e instanceof Error && e.message ? e.message : "";
      new Notice(
        detalhe
          ? `Não foi possível exportar o mapa: ${detalhe}`
          : "Não foi possível exportar o mapa."
      );
    }
  }
}
