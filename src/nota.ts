// Janela da nota (markdown marcado) e confirmação para marcar o mapa inteiro.
// Não grava nas notas: "visto" fica só em dados.seen.

import {
  Component,
  getLinkpath,
  MarkdownRenderer,
  Modal,
  Notice,
  TFile,
  type App,
} from "obsidian";
import {
  estadoFolha,
  linhasConteudo,
  marcarConteudo,
} from "./model";
import type WikiMapaPlugin from "./main";

export class NotaModal extends Modal {
  private comp = new Component();
  private token = 0;
  private texto = "";

  constructor(
    private readonly plugin: WikiMapaPlugin,
    private readonly arquivo: TFile,
    private readonly titulo: string,
    private readonly aoMudar: () => void,
    private readonly mapaAtivo: () => boolean
  ) {
    super(plugin.app);
  }

  override onOpen(): void {
    this.modalEl.addClass("wm-janela");
    this.contentEl.addClass("wm-nota");
    this.setTitle(this.titulo || this.arquivo.basename.normalize("NFC"));
    void this.desenhar();
  }

  override onClose(): void {
    this.token += 1;
    this.comp.unload();
    this.contentEl.empty();
  }

  private async desenhar(): Promise<void> {
    const token = ++this.token;
    const caminho = this.arquivo.path.normalize("NFC");
    let texto = "";
    let leituraOk = true;
    try {
      texto = await this.app.vault.cachedRead(this.arquivo);
    } catch {
      leituraOk = false;
    }
    if (token !== this.token) return;
    this.texto = texto;

    this.comp.unload();
    this.comp = new Component();
    this.comp.load();

    const contentEl = this.contentEl;
    contentEl.empty();
    contentEl.addClass("wm-nota");
    const seen = leituraOk ? this.plugin.dados.seen[caminho] : undefined;
    const visto = leituraOk && estadoFolha(texto, seen) === "visto";
    this.montarAcoes(visto, leituraOk, seen !== undefined);

    const corpo = contentEl.createDiv({
      cls: "wm-nota-corpo markdown-rendered",
    });
    if (!leituraOk) {
      corpo.setText("Não foi possível ler a nota.");
      return;
    }
    try {
      await MarkdownRenderer.render(
        this.app,
        marcarConteudo(texto, seen),
        corpo,
        this.arquivo.path,
        this.comp
      );
    } catch {
      if (token !== this.token) return;
      corpo.setText("Não foi possível renderizar a nota.");
      return;
    }
    if (token !== this.token) return;
    this.ligarLinks(corpo);
  }

  private montarAcoes(visto: boolean, leituraOk: boolean, temSeen: boolean): void {
    const acoes = this.contentEl.createDiv({ cls: "wm-nota-acoes" });
    if (leituraOk) {
      const marcar = acoes.createEl("button", {
        text: "Marcar como revisto",
        attr: { type: "button" },
      });
      if (visto) marcar.disabled = true;
      else marcar.addClass("mod-cta");
      this.comp.registerDomEvent(marcar, "click", () => {
        void this.definirVisto(true);
      });
      const voltar = acoes.createEl("button", {
        text: "Voltar para amarelo",
        attr: { type: "button" },
      });
      if (!temSeen) voltar.disabled = true;
      else if (visto) voltar.addClass("mod-cta");
      this.comp.registerDomEvent(voltar, "click", () => {
        void this.definirVisto(false);
      });
    }
    const abrir = acoes.createEl("button", {
      text: "Abrir nota",
      attr: { type: "button" },
    });
    this.comp.registerDomEvent(abrir, "click", () => {
      void this.app.workspace.getLeaf("tab").openFile(this.arquivo);
      this.close();
    });
  }

  private async definirVisto(marcar: boolean): Promise<void> {
    const caminho = this.arquivo.path.normalize("NFC");
    const seen = this.plugin.dados.seen;
    if (marcar) {
      if (estadoFolha(this.texto, seen[caminho]) === "visto") return;
      seen[caminho] = linhasConteudo(this.texto);
    } else if (seen[caminho] === undefined) {
      return;
    } else {
      delete seen[caminho];
    }
    await this.plugin.salvar();
    this.aoMudar();
    await this.desenhar();
  }

  // A aba do mapa não hospeda markdown: clique normal abre outra aba.
  private ligarLinks(corpo: HTMLElement): void {
    const abrir = (evt: MouseEvent) => {
      if (evt.button !== 0 && evt.button !== 1) return;
      const bruto = evt.target;
      if (!(bruto instanceof Element)) return;
      const link = bruto.closest("a");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (!link.classList.contains("internal-link")) return;
      const href = link.dataset.href;
      if (!href) return;
      evt.preventDefault();
      evt.stopPropagation();
      const linkpath = getLinkpath(href);
      const destino =
        linkpath.length > 0
          ? this.app.metadataCache.getFirstLinkpathDest(
              linkpath,
              this.arquivo.path
            )
          : this.arquivo;
      if (!(destino instanceof TFile)) {
        new Notice("Nota não encontrada.");
        return;
      }
      const novaAba =
        evt.button === 1 || evt.ctrlKey || evt.metaKey || this.mapaAtivo();
      void this.app.workspace.openLinkText(
        href,
        this.arquivo.path,
        novaAba ? "tab" : false
      );
      this.close();
    };
    this.comp.registerDomEvent(corpo, "click", abrir);
    this.comp.registerDomEvent(corpo, "auxclick", abrir);
  }
}

export function confirmarRevisao(app: App, materia: string): Promise<boolean> {
  return new Promise((resolve) => {
    new ModalConfirmar(app, materia, resolve).open();
  });
}

class ModalConfirmar extends Modal {
  private resolvido = false;

  constructor(
    app: App,
    private readonly materia: string,
    private readonly resolver: (ok: boolean) => void
  ) {
    super(app);
  }

  override onOpen(): void {
    this.modalEl.addClass("wm-confirma");
    this.setTitle("Marcar todo o mapa como revisto");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("p", {
      cls: "wm-confirma-texto",
      text:
        `Marcar todas as folhas de "${this.materia}" como revistas? ` +
        "O conteúdo atual passa a ser o visto. Nenhuma nota é modificada.",
    });
    const acoes = contentEl.createDiv({ cls: "wm-confirma-acoes" });
    const cancelar = acoes.createEl("button", {
      text: "Cancelar",
      attr: { type: "button" },
    });
    const ok = acoes.createEl("button", {
      text: "Marcar como revisto",
      cls: "mod-cta",
      attr: { type: "button" },
    });
    cancelar.addEventListener("click", () => {
      this.encerrar(false);
    });
    ok.addEventListener("click", () => {
      this.encerrar(true);
    });
  }

  override onClose(): void {
    if (!this.resolvido) {
      this.resolvido = true;
      this.resolver(false);
    }
    this.contentEl.empty();
  }

  private encerrar(ok: boolean): void {
    if (this.resolvido) return;
    this.resolvido = true;
    this.resolver(ok);
    this.close();
  }
}
