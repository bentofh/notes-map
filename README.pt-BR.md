<div align="center">

# Notes Map

**Transforme uma pasta de notas do Obsidian em um mapa mental de revisão.**

[English](README.md) · **Português**

*Interface em português. Somente desktop.*

![Mapa mental de uma matéria](docs/mapa.png)

</div>

## O que ele faz

- Monta o mapa a partir de uma lista simples escrita em uma nota.
- Mostra em **amarelo** o que é novo ou mudou e em **ciano** o que já foi revisto.
- Soma o contador de erros de cada nota até a raiz.
- Não altera suas notas e não usa rede.

## Instalação

**Pelo Obsidian** (quando o plugin estiver listado no diretório da comunidade): *Configurações → Plugins da
comunidade → Procurar*, busque **Notes Map**, instale e ative.

**Manual:**

1. Baixe `main.js`, `manifest.json` e `styles.css` da [release mais recente](https://github.com/bentofh/notes-map/releases/latest).
2. Copie os três para `<seu cofre>/.obsidian/plugins/notes-map/`.
3. Recarregue o Obsidian e ative **Notes Map** em *Configurações → Plugins da comunidade*.

## Começando em 3 passos

### 1. Crie o hub

Em uma pasta (a "matéria"), crie uma nota com o nome da pasta precedido de `_`:

```text
Astronomia/
├── _Astronomia.md   ← hub
├── Mercúrio.md
├── Vênus.md
└── Júpiter.md
```

No hub, escreva a árvore na seção `## Mapa`:

```markdown
## Mapa
- Sistema Solar
  - Rochosos
    - [[Mercúrio]]
    - [[Vênus]]
  - Gigantes
    - [[Júpiter|O gigante]]
```

`[[Nota]]` vira um card de nota. Texto comum vira um agrupador.

### 2. Escreva as notas

Todas as partes são opcionais:

```markdown
---
erros: 2
---

> [!summary]
> Atmosfera densa e efeito estufa intenso.

## O que a banca cobra
- É o planeta mais quente.

## Pegadinhas
- Um dia dura mais que um ano.
```

| Parte | Para que serve |
|---|---|
| `erros:` | contador exibido no card e somado nos agrupadores |
| `> [!summary]` | resumo exibido no card |
| `## O que a banca cobra` e `## Pegadinhas…` | junto com o resumo, definem se a nota mudou |

### 3. Abra o mapa

Use o ícone de mapa na faixa lateral, o comando **Notes Map: Abrir mapa** ou clique com o botão direito na
pasta e escolha **Abrir Notes Map**.

## Revisando

Dê um duplo clique em uma nota para lê-la sem sair do mapa. As linhas novas aparecem marcadas com 🆕.
Ao terminar, use **Marcar como revisto**.

![Janela de revisão de uma nota](docs/nota.png)

Clique em um card para destacar o caminho da raiz até ele.

![Caminho destacado até um card](docs/destaque.png)

<sub>Imagens geradas com o código do plugin, dados fictícios e um tema escuro simulado. A aparência segue o tema do seu Obsidian.</sub>

## Controles

| Ação | Resultado |
|---|---|
| Clique em um card | destaca o caminho; clique no fundo para limpar |
| Duplo clique em uma nota | abre a janela de revisão |
| `+` / `−` no card | expande ou recolhe o ramo |
| Botão direito em um card com filhos | destaca a partir dali |
| Arrastar / rolar | move e aplica zoom |

A barra superior permite trocar de matéria, buscar, expandir ou recolher tudo, mostrar só os amarelos e
enquadrar o mapa.

**Comandos:** *Marcar todo o mapa como revisto*, *Exportar mapa em texto* e *Exportar mapa em texto com
conteúdo*. A exportação cria `_Mapa <matéria>.txt` na própria pasta.

## Regras do mapa

- Entram os arquivos `.md` da própria pasta (sem subpastas) cujo nome não começa com `_`.
- Notas não citadas aparecem em **Sem classificação**.
- Uma nota inexistente ou citada duas vezes gera um aviso de erro.

## Desenvolvimento

```bash
npm ci
npm test
npm run build
```

## Licença e créditos

[MIT](LICENSE). Derivado de [markdown-mindmap](https://github.com/kikocastro/markdown-mindmap), de Kiko Castro.
