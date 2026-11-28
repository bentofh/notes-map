<div align="center">

# Notes Map

**Turn a folder of Obsidian notes into a review mind map.**

**English** · [Português](README.pt-BR.md)

*The interface is in Portuguese. Desktop only.*

![Mind map of a subject](docs/mapa.png)

</div>

## What it does

- Builds the map from a simple list written in one note.
- Shows what is new or changed in **yellow** and what you have already reviewed in **cyan**.
- Adds up each note's error counter all the way to the root.
- Does not modify your notes and does not use the network.

## Installation

**From Obsidian** (once the plugin is listed in the community directory): open *Settings → Community plugins →
Browse*, search for **Notes Map**, then install and enable it.

**Manual:**

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/bentofh/notes-map/releases/latest).
2. Copy the three files to `<your vault>/.obsidian/plugins/notes-map/`.
3. Reload Obsidian and enable **Notes Map** under *Settings → Community plugins*.

## Usage

The plugin looks for specific Portuguese headings in your notes. Type them exactly as shown.

### 1. Create the hub

In a folder (the "subject"), create a note named after the folder with a leading `_`:

```text
Astronomy/
├── _Astronomy.md   ← hub
├── Mercury.md
├── Venus.md
└── Jupiter.md
```

In the hub, write the tree under a `## Mapa` heading:

```markdown
## Mapa
- Solar System
  - Rocky
    - [[Mercury]]
    - [[Venus]]
  - Giants
    - [[Jupiter|The giant]]
```

`[[Note]]` becomes a note card. Plain text becomes a group.

### 2. Write the notes

Every part is optional:

```markdown
---
erros: 2
---

> [!summary]
> Dense atmosphere and a strong greenhouse effect.

## O que a banca cobra
- It is the hottest planet.

## Pegadinhas
- One day is longer than one year.
```

| Part | Purpose |
|---|---|
| `erros:` | error counter shown on the card and added up on groups |
| `> [!summary]` | summary shown on the card |
| `## O que a banca cobra` (what the exam asks) and `## Pegadinhas…` (traps) | together with the summary, define whether the note has changed |

### 3. Open the map

Use the map icon in the ribbon, the **Notes Map: Abrir mapa** (open map) command, or right-click the folder and
choose **Abrir Notes Map**.

## Reviewing

Double-click a note to read it without leaving the map. New lines are marked with 🆕. When you are done, use
**Marcar como revisto** (mark as reviewed).

![Note review window](docs/nota.png)

Click a card to highlight the path from the root to it.

![Highlighted path to a card](docs/destaque.png)

<sub>Images generated with the plugin code, fictional data and a simulated dark theme. The appearance follows your
Obsidian theme.</sub>

## Controls

| Action | Result |
|---|---|
| Click a card | highlights the path; click the background to clear |
| Double-click a note | opens the review window |
| `+` / `−` on a card | expands or collapses the branch |
| Right-click a card with children | focuses from that point |
| Drag / scroll | pans and zooms |

The top bar lets you switch subjects, search, expand or collapse everything, show only yellow cards and fit the map.

**Commands:** *Marcar todo o mapa como revisto* (mark the whole map as reviewed), *Exportar mapa em texto* (export
map as text) and *Exportar mapa em texto com conteúdo* (export with content). Exporting creates
`_Mapa <subject>.txt` in the folder itself.

## Map rules

- Includes the `.md` files in the folder itself (no subfolders) whose names do not start with `_`.
- Notes not listed in the hub appear under **Sem classificação** (unclassified).
- A missing note, or one listed twice, produces an error notice.

## Development

```bash
npm ci
npm test
npm run build
```

## License and credits

[MIT](LICENSE). Derived from [markdown-mindmap](https://github.com/kikocastro/markdown-mindmap), by Kiko Castro.
