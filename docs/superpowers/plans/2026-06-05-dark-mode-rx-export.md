# Dark Mode + Rx Template Import/Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add system-preference dark mode and Rx template import/export (bulk + per-row) to the Vinavi Unified Extension.

**Architecture:** Dark mode uses pure CSS `@media (prefers-color-scheme: dark)` blocks in `popup.css` and `content.css` — no JS, no storage. Rx import/export mirrors the existing lab sets pattern in `popup.js`, adding export-all, import, and per-row export buttons to `renderRxTemplatesList()`.

**Tech Stack:** Chrome MV3, vanilla JS, CSS custom properties, Blob/URL.createObjectURL for file download, FileReader for import.

---

## File Structure

| File | What changes |
|---|---|
| `popup.css` | Add `@media (prefers-color-scheme: dark)` block at end |
| `content.css` | Add `@media (prefers-color-scheme: dark)` block at end |
| `popup.js` | Add `exportRxTemplates()`, `importRxTemplates()`, `exportSingleRxTemplate(id)` functions; wire into `renderRxTemplatesList()` |

No other files change.

---

### Task 1: Dark mode — popup.css

**Files:**
- Modify: `popup.css` (end of file)

- [ ] **Step 1: Append the dark mode block to `popup.css`**

Add this at the very end of `popup.css`:

```css
@media (prefers-color-scheme: dark) {
  :root {
    --blue-bg: #1e3a5f;
    --white:   #262d3f;
    --bg:      #1e2230;
    --border:  #374151;
    --text:    #e2e8f0;
    --muted:   #94a3b8;
    --muted2:  #64748b;
  }

  body { background: var(--bg); color: var(--text); }

  .popup-tab { color: var(--muted); }
  .popup-tab.active { color: #90caf9; border-bottom-color: #90caf9; }

  .search-row input,
  .form-group input,
  .form-group textarea,
  #rx-med-search { background: #2e3650; border-color: var(--border); color: var(--text); }

  .item-row { background: #2e3650; border-color: var(--border); }
  .item-row:hover { background: #374151; }

  .service-search-results { background: #2e3650; border-color: var(--border); }
  .service-result-item:hover { background: #374151; }

  .chip { background: #1e3a5f; color: #90caf9; }
  .chip .chip-remove { color: #90caf9; }

  .med-item { background: #2e3650; border-color: var(--border); }
  .med-item input { background: #1e2230; border-color: var(--border); color: var(--text); }

  .empty-state { color: var(--muted); }
  .footer-row { border-color: var(--border); }
  .btn-text { color: var(--muted); }
  .btn-text:hover { background: #2e3650; }

  .form-section { background: var(--bg); }
  .form-group label { color: var(--muted); }
}
```

- [ ] **Step 2: Verify visually**

Open the extension popup in Chrome. Switch OS to dark mode (macOS: System Settings → Appearance → Dark). The popup should show dark backgrounds, light text, no white flash.

- [ ] **Step 3: Commit**

```bash
git add popup.css
git commit -m "feat: dark mode for popup via prefers-color-scheme media query"
```

---

### Task 2: Dark mode — content.css

**Files:**
- Modify: `content.css` (end of file)

- [ ] **Step 1: Append the dark mode block to `content.css`**

Add this at the very end of `content.css`:

```css
@media (prefers-color-scheme: dark) {
  #vuf-fab, #vuf-panel, #vuf-history {
    --blue-bg: #1e3a5f;
    --white:   #262d3f;
    --bg:      #1e2230;
    --border:  #374151;
    --text:    #e2e8f0;
    --muted:   #94a3b8;
    --muted2:  #64748b;
  }

  /* Panel */
  #vuf-panel { background: var(--white); }
  .vuf-sub-tab { color: var(--muted); background: var(--bg); }
  .vuf-sub-tab.active { color: #90caf9; border-bottom-color: #90caf9; }
  .vuf-item { background: #2e3650; border-color: var(--border); }
  .vuf-item:hover { background: #374151; }
  .vuf-panel-search input { background: #2e3650; border-color: var(--border); color: var(--text); }
  .vuf-panel-footer { border-color: var(--border); background: var(--bg); }
  .vuf-foot-tab { color: var(--muted); }
  .vuf-foot-tab.active { color: #90caf9; }
  .vuf-foot-btn { color: var(--muted); border-color: var(--border); background: var(--bg); }
  .vuf-foot-btn:hover { background: #2e3650; }

  /* History overlay */
  #vuf-history { background: rgba(0,0,0,0.7); }
  .vuf-history-modal { background: var(--white); }
  .vuf-ep-list-pane { border-color: var(--border); }
  .vuf-ep-filter input { background: #2e3650; border-color: var(--border); color: var(--text); }
  .vuf-ep-row:hover { background: #2e3650; }
  .vuf-ep-row.active { background: var(--blue-bg); border-left-color: var(--blue); }
  .vuf-detail-meta { background: #2e3650; }
  .vuf-detail-section .vuf-note-block { background: #2e3650; color: var(--text); }
  .vuf-dx-chip { background: var(--blue-bg); }
  .vuf-rx-table-wrap { background: #2e3650; }
  .vuf-rx-table tr { border-color: var(--border); }
  .vuf-status.info { background: #1e3a5f; color: #90caf9; }
  .vuf-status.error { background: #3b1f1f; color: #f87171; }
}
```

- [ ] **Step 2: Verify visually**

Reload the extension, switch to dark mode, open a patient page, click the FAB. Panel and history overlay should render with dark backgrounds and light text. Blue headers (`#1565C0`) should remain unchanged.

- [ ] **Step 3: Commit**

```bash
git add content.css
git commit -m "feat: dark mode for content panel and history overlay"
```

---

### Task 3: Rx Template Export All + Import

**Files:**
- Modify: `popup.js` — add `exportRxTemplates()`, `importRxTemplates()`, footer in `renderRxTemplatesList()`

- [ ] **Step 1: Add `exportRxTemplates()` and `importRxTemplates()` functions**

Add these two functions at the end of `popup.js`, after the existing `deleteRxTemplate` function (around line 515):

```javascript
function exportRxTemplates() {
  const blob = new Blob([JSON.stringify(rxTemplates, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vuf-rx-templates.json';
  a.click();
}

function importRxTemplates() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    try {
      const text = await input.files[0].text();
      const imported = JSON.parse(text);
      if (!Array.isArray(imported)) throw new Error('Not an array');
      const merged = [...rxTemplates];
      imported.forEach(item => {
        if (!item.id || !item.name || !Array.isArray(item.medicines)) return;
        const idx = merged.findIndex(t => t.id === item.id);
        if (idx >= 0) merged[idx] = item; // imported wins on conflict
        else merged.push(item);
      });
      rxTemplates = merged;
      await setStorage({ rxTemplates });
      renderRxTemplatesList();
    } catch (e) { alert('Invalid JSON file.'); }
  });
  input.click();
}
```

- [ ] **Step 2: Add footer with Export All + Import buttons to `renderRxTemplatesList()`**

In `renderRxTemplatesList()`, after `container.appendChild(listEl)` and before `render('')`, add:

```javascript
  const footer = document.createElement('div');
  footer.className = 'footer-row';
  footer.innerHTML = `
    <button class="btn-text import-btn"><span class="material-icons-round">upload</span> Import</button>
    <button class="btn-text export-btn"><span class="material-icons-round">download</span> Export All</button>
  `;
  footer.querySelector('.import-btn').addEventListener('click', importRxTemplates);
  footer.querySelector('.export-btn').addEventListener('click', exportRxTemplates);
  container.appendChild(footer);
```

- [ ] **Step 3: Verify**

Open the popup → Rx Templates tab. You should see Import and Export All buttons at the bottom. Click Export All — a `vuf-rx-templates.json` file downloads. Create a template, export, delete it, import the file back — the template reappears.

- [ ] **Step 4: Commit**

```bash
git add popup.js
git commit -m "feat: Rx template export all and import"
```

---

### Task 4: Rx Template Per-Row Export

**Files:**
- Modify: `popup.js` — add `exportSingleRxTemplate(id)`, add export button to each item row in `renderRxTemplatesList()`

- [ ] **Step 1: Add `exportSingleRxTemplate(id)` function**

Add this function directly after `exportRxTemplates()`:

```javascript
function exportSingleRxTemplate(id) {
  const tpl = rxTemplates.find(t => t.id === id);
  if (!tpl) return;
  const blob = new Blob([JSON.stringify([tpl], null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vuf-rx-${tpl.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
  a.click();
}
```

- [ ] **Step 2: Add export button to each item row**

In `renderRxTemplatesList()`, inside `filtered.forEach(tpl => { ... })`, update the `item-actions` div in `itemRow.innerHTML` to add a download button:

```javascript
      itemRow.innerHTML = `
        <div class="item-icon"><span class="material-icons-round">medication</span></div>
        <div class="item-body">
          <div class="item-title">${escHtml(tpl.name)}</div>
          <div class="item-desc">${escHtml(medNames)}</div>
        </div>
        <div class="item-actions">
          <button class="icon-btn star-btn ${tpl.starred ? 'star-on' : ''}" data-id="${tpl.id}" title="Star">
            <span class="material-icons-round">star</span>
          </button>
          <button class="icon-btn export-single-btn" data-id="${tpl.id}" title="Export">
            <span class="material-icons-round">download</span>
          </button>
          <button class="icon-btn edit-btn" data-id="${tpl.id}" title="Edit">
            <span class="material-icons-round">edit</span>
          </button>
          <button class="icon-btn delete delete-btn" data-id="${tpl.id}" title="Delete">
            <span class="material-icons-round">delete</span>
          </button>
        </div>
      `;
      itemRow.querySelector('.star-btn').addEventListener('click', () => toggleRxStar(tpl.id));
      itemRow.querySelector('.export-single-btn').addEventListener('click', () => exportSingleRxTemplate(tpl.id));
      itemRow.querySelector('.edit-btn').addEventListener('click', () => renderRxTemplateForm(tpl));
      itemRow.querySelector('.delete-btn').addEventListener('click', () => deleteRxTemplate(tpl.id));
```

- [ ] **Step 3: Verify**

Open popup → Rx Templates. Each template row now shows a download icon button. Clicking it downloads `vuf-rx-<name>.json` containing only that template as a single-item array. Importing that file back merges it correctly.

- [ ] **Step 4: Commit**

```bash
git add popup.js
git commit -m "feat: per-row Rx template export"
```

---

### Task 5: Sync to vinavi-unified-extension

**Files:**
- Copy: `popup.css`, `content.css`, `popup.js` → `../vinavi-unified-extension/`

- [ ] **Step 1: Copy all changed files**

```bash
cp popup.css content.css popup.js /Users/anaan/Downloads/vinavi-unified-extension/
```

- [ ] **Step 2: Commit in vinavi-unified-extension**

```bash
cd /Users/anaan/Downloads/vinavi-unified-extension
git add popup.css content.css popup.js
git commit -m "feat: dark mode + Rx template import/export"
```

- [ ] **Step 3: Final verification**

Reload extension in Chrome (`chrome://extensions` → ↺). Test:
- [ ] Switch OS to dark mode — popup and content panel go dark
- [ ] Switch back to light — everything returns to light
- [ ] Rx Templates tab: Import / Export All buttons visible at bottom
- [ ] Each template row: download icon button present
- [ ] Export single → correct filename, single-item JSON array
- [ ] Import single-item export file → template appears / updates
