// Plugin Notes Map: abre a aba, guarda matéria / visto / recolhidos e acompanha rename.

import { Notice, Plugin, TAbstractFile, TFile, TFolder } from "obsidian";
import { TIPO_VISTA, temSecaoMapa, NotesMapView } from "./view";

export interface DadosWiki {
  materia: string;
  seen: Record<string, string[]>;
  collapsed: Record<string, string[]>;
}

function dadosIniciais(): DadosWiki {
  return { materia: "", seen: {}, collapsed: {} };
}

function ehRegistro(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function listaDeTexto(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const saida: string[] = [];
  for (const item of v) {
    if (typeof item !== "string") return null;
    saida.push(item);
  }
  return saida;
}

function normalizarDados(bruto: unknown): DadosWiki {
  const dados = dadosIniciais();
  if (!ehRegistro(bruto)) return dados;
  if (typeof bruto.materia === "string") {
    dados.materia = bruto.materia.normalize("NFC");
  }
  if (ehRegistro(bruto.seen)) {
    for (const [chave, valor] of Object.entries(bruto.seen)) {
      const linhas = listaDeTexto(valor);
      if (!linhas) continue;
      dados.seen[chave.normalize("NFC")] = linhas;
    }
  }
  if (ehRegistro(bruto.collapsed)) {
    for (const [chave, valor] of Object.entries(bruto.collapsed)) {
      const ids = listaDeTexto(valor);
      if (!ids) continue;
      dados.collapsed[chave.normalize("NFC")] = ids.map((id) =>
        id.normalize("NFC")
      );
    }
  }
  return dados;
}

export default class NotesMapPlugin extends Plugin {
  dados: DadosWiki = dadosIniciais();
  private fila: Promise<void> = Promise.resolve();

  override async onload(): Promise<void> {
    this.dados = normalizarDados((await this.loadData()) as unknown);
    this.registerEvent(
      this.app.vault.on("rename", (arquivo, antigo) => {
        this.moverVisto(arquivo, antigo);
      })
    );
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, arquivo) => {
        if (!(arquivo instanceof TFolder)) return;
        menu.addItem((item) =>
          item
            .setTitle("Abrir Notes Map")
            .setIcon("map")
            .onClick(() => {
              void this.abrirPasta(arquivo);
            })
        );
      })
    );
    this.registerView(TIPO_VISTA, (leaf) => new NotesMapView(leaf, this));
    this.addRibbonIcon("map", "Abrir mapa", () => {
      void this.abrir();
    });
    this.addCommand({
      id: "abrir-mapa",
      name: "Abrir mapa",
      callback: () => {
        void this.abrir();
      },
    });
    const registrar = (
      id: string,
      name: string,
      run: (vista: NotesMapView) => void
    ): void => {
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const vista = this.vistaPronta();
          if (!vista) return false;
          if (!checking) run(vista);
          return true;
        },
      });
    };
    registrar("marcar-todo-revisto", "Marcar todo o mapa como revisto", (vista) => {
      vista.marcarTudo();
    });
    registrar("exportar-mapa-texto", "Exportar mapa em texto", (vista) => {
      vista.exportar(false);
    });
    registrar(
      "exportar-mapa-texto-conteudo",
      "Exportar mapa em texto com conteúdo",
      (vista) => {
        vista.exportar(true);
      }
    );
  }

  async salvar(): Promise<void> {
    const gravar = this.fila.then(() => this.saveData(this.dados));
    this.fila = gravar.then(
      () => undefined,
      () => undefined
    );
    try {
      await gravar;
    } catch {
      return;
    }
  }

  private vistaPronta(): NotesMapView | null {
    const ativa = this.app.workspace.getActiveViewOfType(NotesMapView);
    if (ativa?.temArvore()) return ativa;
    for (const leaf of this.app.workspace.getLeavesOfType(TIPO_VISTA)) {
      const view = leaf.view;
      if (view instanceof NotesMapView && view.temArvore()) return view;
    }
    return null;
  }

  private async abrir(): Promise<void> {
    const { workspace } = this.app;
    const aberta = workspace.getLeavesOfType(TIPO_VISTA)[0];
    if (aberta) {
      await workspace.revealLeaf(aberta);
      return;
    }
    const leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: TIPO_VISTA, active: true });
    await workspace.revealLeaf(leaf);
  }

  private async abrirPasta(pasta: TFolder): Promise<void> {
    const nome = pasta.name.normalize("NFC");
    const hub = pasta.children.find(
      (f): f is TFile =>
        f instanceof TFile &&
        f.extension === "md" &&
        f.basename.normalize("NFC") === `_${nome}`
    );
    if (pasta.isRoot() || !hub || !(await temSecaoMapa(this.app, hub))) {
      const titulo = nome || "raiz do cofre";
      const nota = nome ? `"_${nome}.md"` : "do mapa";
      new Notice(
        `Não dá para abrir o mapa de "${titulo}": primeiro crie ou edite a nota ${nota} com a seção "## Mapa".`,
        8000
      );
      return;
    }
    const caminho = pasta.path.normalize("NFC");
    this.dados.materia = caminho;
    void this.salvar();
    await this.abrir();
    const view = this.app.workspace.getLeavesOfType(TIPO_VISTA)[0]?.view;
    if (view instanceof NotesMapView) await view.mostrar(caminho);
  }

  // A chave de `seen` é o caminho NFC. No macOS o vault pode entregar NFD.
  private moverVisto(arquivo: TAbstractFile, antigo: string): void {
    if (!(arquivo instanceof TFile) || arquivo.extension !== "md") return;
    const de = antigo.normalize("NFC");
    const para = arquivo.path.normalize("NFC");
    if (de === para) return;
    const seen = this.dados.seen;
    let chave: string | undefined;
    for (const k of Object.keys(seen)) {
      if (k.normalize("NFC") === de) {
        chave = k;
        break;
      }
    }
    if (chave === undefined) return;
    const linhas = seen[chave];
    if (linhas === undefined) return;
    delete seen[chave];
    seen[para] = linhas;
    void this.salvar();
  }
}
