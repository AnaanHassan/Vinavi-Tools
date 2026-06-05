# Dark Mode + Rx Template Import/Export — Design Spec
**Date:** 2026-06-05
**Project:** `/Users/anaan/Downloads/mfda-extension/`

---

## Overview

Two additive features to the Vinavi Unified Extension:

1. **Dark Mode** — automatic, system-preference-driven colour inversion for both the popup and the content-script UI (panel + history overlay).
2. **Rx Template Import/Export** — bulk export/import (JSON file) plus per-row single-template export, mirroring the existing Lab Sets pattern.

---

## Feature 1: Dark Mode

### Approach

Pure CSS `@media (prefers-color-scheme: dark)` blocks. No JavaScript changes, no storage, no toggle UI. The browser fires the media query automatically when the OS switches themes.

### Files Changed

| File | Change |
|---|---|
| `popup.css` | Add `@media (prefers-color-scheme: dark)` block overriding CSS custom properties and key selectors |
| `content.css` | Add `@media (prefers-color-scheme: dark)` block overriding CSS custom properties for panel and history overlay |

### Dark Colour Palette

| Token | Light | Dark |
|---|---|---|
| Page / overlay backdrop | `#F5F7FA` | `#1e2230` |
| Surface (panel, modal, cards) | `#ffffff` | `#262d3f` |
| Secondary surface (rows, note blocks) | `#F5F7FA` | `#2e3650` |
| Border | `#E2E8F0` | `#374151` |
| Text | `#1a2332` | `#e2e8f0` |
| Muted text | `#64748b` | `#94a3b8` |
| Primary blue | `#1565C0` | `#1565C0` (unchanged — used for headers/buttons, has sufficient contrast on dark) |
| Blue hover | `#1976D2` | `#1976D2` |
| Blue tint background (chips, active rows) | `#E3F2FD` | `#1e3a5f` |
| Panel/history header bg | `#1565C0` | `#1565C0` (unchanged) |

### Scope

- Popup (popup.css): body, tab bar, list items, form inputs, buttons, footer
- Content UI (content.css): FAB, panel, history overlay, all sub-components

### Out of Scope

- Manual toggle (not needed — OS preference is the source of truth)
- Storing the user's preference (OS handles it)
- Animating the transition

---

## Feature 2: Rx Template Import/Export

### Approach

Mirror the existing Lab Sets tab implementation in `popup.js`. Lab sets already have:
- Export All → `vuf-lab-sets.json`
- Import → merge by `id`

Rx Templates adds the same plus a per-row export button.

### UI Changes (popup.js)

**Tab footer** (below the template list, above any existing controls):
```
[ Import ]  [ Export All ]
```

**Per-row** (on each template card, alongside existing Edit / Delete / Star buttons):
```
[ ↓ ]   (download icon, exports that single template)
```

### Export Format

**Bulk export** — `vuf-rx-templates.json`:
```json
[
  {
    "id": "uuid",
    "name": "HTN Routine",
    "starred": false,
    "medicines": [
      {
        "medicineId": "<api id>",
        "medicineObj": { "<full medicine API object>" },
        "instructions": "Take 1 tablet once daily",
        "quantity": 30
      }
    ]
  }
]
```

**Single-template export** — `vuf-rx-<name>.json` — same format, array of one item.

### Import Logic

- File picker accepts `.json`
- Parse → validate it's an array
- Merge into existing `rxTemplates` by `id` (imported entry wins on conflict)
- Save via `chrome.storage.local.set({ rxTemplates })`
- Re-render list

### Files Changed

| File | Change |
|---|---|
| `popup.js` | Add export-all, import, and per-row export to Rx Templates tab |
| `popup.css` | Style the new footer buttons (reuse existing `.vuf-footer-btn` class from lab sets tab) |

No changes to `manifest.json`, `content_main.js`, `content_bridge.js`, or `content.css`.

---

## Out of Scope

- Dark mode manual toggle
- Exporting lab sets individually per-row (lab sets already have bulk; not requested)
- Importing templates from a URL
- Cloud sync

