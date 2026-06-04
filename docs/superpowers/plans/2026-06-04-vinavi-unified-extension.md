# Vinavi Unified Extension — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single Chrome MV3 extension that unifies Lab Order Sets, Rx Templates, Rx Reorder, and Patient Consultation History for vinavi.aasandha.mv.

**Architecture:** Two content scripts (ISOLATED world bridge + MAIN world logic), a toolbar popup for management, and a contextual side panel + history overlay injected into episode pages. All AngularJS injection uses the proven two-world postMessage pattern from the predecessor extensions.

**Tech Stack:** Chrome MV3, vanilla JS (no bundler), Inter font + Material Icons Round (Google CDN), Vinavi blue palette (#1565C0).

---

## File Map

| File | Responsibility |
|---|---|
| `manifest.json` | MV3 manifest — permissions, content scripts, popup |
| `content_bridge.js` | ISOLATED world — chrome.storage bridge, seeds defaults |
| `content_main.js` | MAIN world — FAB, panel, history overlay, all AngularJS injection |
| `content.css` | Injected page styles — FAB, panel, history overlay |
| `popup.html` | Toolbar popup shell |
| `popup.js` | Popup logic — Lab Sets tab + Rx Templates tab |
| `popup.css` | Popup styles |
| `defaults.json` | 10 default lab sets (copied from vinavi-labsets) |
| `services.json` | 1,675 L/LR lab codes (copied from vinavi-labsets) |
| `icons/icon16.png` | Extension icon 16px |
| `icons/icon48.png` | Extension icon 48px |
| `icons/icon128.png` | Extension icon 128px |

---

## Task 1: Project Scaffold

**Files:**
- Create: `manifest.json`
- Create: `content.css` (empty placeholder)
- Create: `content_bridge.js` (empty placeholder)
- Create: `content_main.js` (empty placeholder)
- Create: `popup.html` (empty placeholder)
- Create: `popup.js` (empty placeholder)
- Create: `popup.css` (empty placeholder)
- Copy from vinavi-labsets: `defaults.json`, `services.json`, `icons/`

- [ ] **Step 1: Create the project directory and copy assets**

```bash
mkdir -p /Users/anaan/Downloads/mfda-extension/icons
cp /Users/anaan/Downloads/vinavi-labsets/defaults.json /Users/anaan/Downloads/mfda-extension/defaults.json
cp /Users/anaan/Downloads/vinavi-labsets/services.json /Users/anaan/Downloads/mfda-extension/services.json
cp /Users/anaan/Downloads/vinavi-labsets/icons/icon16.png /Users/anaan/Downloads/mfda-extension/icons/icon16.png
cp /Users/anaan/Downloads/vinavi-labsets/icons/icon48.png /Users/anaan/Downloads/mfda-extension/icons/icon48.png
cp /Users/anaan/Downloads/vinavi-labsets/icons/icon128.png /Users/anaan/Downloads/mfda-extension/icons/icon128.png
```

- [ ] **Step 2: Write manifest.json**

```json
{
  "manifest_version": 3,
  "name": "Vinavi Tools",
  "version": "1.0.0",
  "description": "Lab sets, Rx templates, Rx reorder, and patient history for vinavi.aasandha.mv",
  "permissions": ["storage"],
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "content_scripts": [
    {
      "matches": ["https://vinavi.aasandha.mv/*"],
      "js": ["content_bridge.js"],
      "css": ["content.css"],
      "run_at": "document_idle"
    },
    {
      "matches": ["https://vinavi.aasandha.mv/*"],
      "js": ["content_main.js"],
      "run_at": "document_idle",
      "world": "MAIN"
    }
  ]
}
```

- [ ] **Step 3: Create empty placeholder files**

Create each of these as empty files (they will be filled in subsequent tasks):
- `content_bridge.js` — add comment `// Task 2`
- `content_main.js` — add comment `// Task 4+`
- `content.css` — add comment `/* Task 3 */`
- `popup.html` — add `<!DOCTYPE html><html><body></body></html>`
- `popup.js` — add comment `// Task 10+`
- `popup.css` — add comment `/* Task 10 */`

- [ ] **Step 4: Load unpacked in Chrome and verify it loads without errors**

Go to `chrome://extensions` → Developer mode → Load unpacked → select `/Users/anaan/Downloads/mfda-extension/`.
Expected: extension appears in the list, no errors shown.

- [ ] **Step 5: Commit**

```bash
cd /Users/anaan/Downloads/mfda-extension
git init
git add .
git commit -m "feat: project scaffold — manifest, assets, placeholder files"
```

---

## Task 2: Storage Bridge (content_bridge.js)

**Files:**
- Write: `content_bridge.js`

The bridge runs in the ISOLATED world where `chrome.storage` is available. It listens for postMessages from the MAIN world and responds with storage data. Message prefix is `vuf` (Vinavi Unified Feature) to avoid collisions with any previously-loaded extensions.

- [ ] **Step 1: Write content_bridge.js**

```javascript
// content_bridge.js — ISOLATED world
// Bridges chrome.storage to the MAIN world via postMessage.
// Message prefix: vuf (Vinavi Unified Feature)

function storageAvailable() {
  return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

async function seedDefaults() {
  if (!storageAvailable()) return;
  try {
    const stored = await chrome.storage.local.get(['labSets', 'rxTemplates']);
    const updates = {};
    if (!stored.labSets || stored.labSets.length === 0) {
      const resp = await fetch(chrome.runtime.getURL('defaults.json'));
      updates.labSets = await resp.json();
    }
    if (!stored.rxTemplates) {
      updates.rxTemplates = [];
    }
    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
  } catch (e) { /* non-fatal */ }
}

seedDefaults();

window.addEventListener('message', async e => {
  if (!e.data || e.data.vufFrom !== 'main') return;
  if (!storageAvailable()) return;

  try {
    switch (e.data.type) {

      case 'GET_ALL': {
        const data = await chrome.storage.local.get(['labSets', 'rxTemplates']);
        window.postMessage({
          vufFrom: 'storage',
          type: 'GET_ALL_RESULT',
          labSets: data.labSets || [],
          rxTemplates: data.rxTemplates || []
        }, '*');
        break;
      }

      case 'SAVE_LAB_SETS': {
        await chrome.storage.local.set({ labSets: e.data.labSets });
        window.postMessage({ vufFrom: 'storage', type: 'SAVE_LAB_SETS_OK' }, '*');
        break;
      }

      case 'SAVE_RX_TEMPLATES': {
        await chrome.storage.local.set({ rxTemplates: e.data.rxTemplates });
        window.postMessage({ vufFrom: 'storage', type: 'SAVE_RX_TEMPLATES_OK' }, '*');
        break;
      }
    }
  } catch (e) { /* extension context invalidated — page needs refresh */ }
});
```

- [ ] **Step 2: Reload the extension in Chrome and verify no console errors on a Vinavi tab**

Open any page on `vinavi.aasandha.mv`, open DevTools → Console. Expected: no errors from `content_bridge.js`.

- [ ] **Step 3: Commit**

```bash
git add content_bridge.js
git commit -m "feat: storage bridge — GET_ALL, SAVE_LAB_SETS, SAVE_RX_TEMPLATES"
```

---

## Task 3: Content CSS (content.css)

**Files:**
- Write: `content.css`

All injected styles for the FAB, panel, and history overlay. Uses Inter (loaded via `@import`) and Material Icons Round. Vinavi blue palette.

- [ ] **Step 1: Write content.css**

```css
/* content.css — injected into vinavi.aasandha.mv */
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
@import url('https://fonts.googleapis.com/icon?family=Material+Icons+Round');

/* ── Variables ── */
#vuf-fab, #vuf-panel, #vuf-history {
  --blue:    #1565C0;
  --blue-lt: #1976D2;
  --blue-bg: #E3F2FD;
  --white:   #ffffff;
  --bg:      #F5F7FA;
  --border:  #E2E8F0;
  --text:    #1a2332;
  --muted:   #64748b;
  --muted2:  #94a3b8;
  --gold:    #FFC107;
  font-family: 'Inter', sans-serif;
}

/* ── FAB ── */
#vuf-fab {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 10000;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--blue);
  color: #fff;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(21,101,192,0.4);
  transition: background 0.15s, box-shadow 0.15s;
}
#vuf-fab:hover { background: var(--blue-lt); box-shadow: 0 4px 14px rgba(21,101,192,0.5); }
#vuf-fab .material-icons-round { font-size: 22px; }

/* ── Panel ── */
#vuf-panel {
  position: fixed;
  bottom: 78px;
  right: 24px;
  z-index: 10000;
  width: 284px;
  max-height: 420px;
  background: var(--white);
  border-radius: 10px;
  box-shadow: 0 4px 24px rgba(0,0,0,0.14);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.vuf-panel-header {
  background: var(--blue);
  color: #fff;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
}
.vuf-panel-header button {
  background: none;
  border: none;
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  opacity: 0.8;
  padding: 0;
}
.vuf-panel-header button:hover { opacity: 1; }
.vuf-panel-header .material-icons-round { font-size: 18px; }

.vuf-sub-tabs {
  display: flex;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.vuf-sub-tab {
  flex: 1;
  text-align: center;
  padding: 8px 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  cursor: pointer;
  border-bottom: 2px solid transparent;
  border: none;
  background: none;
  font-family: inherit;
}
.vuf-sub-tab.active { color: var(--blue); border-bottom: 2px solid var(--blue); }

.vuf-search {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.vuf-search input {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 12px;
  font-family: inherit;
  color: var(--text);
  outline: none;
  background: var(--bg);
  box-sizing: border-box;
}
.vuf-search input:focus { border-color: var(--blue-lt); background: #fff; }

.vuf-list { flex: 1; overflow-y: auto; padding: 6px 8px; }

.vuf-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 9px;
  border-radius: 7px;
  margin-bottom: 3px;
  cursor: default;
}
.vuf-item:hover { background: var(--bg); }
.vuf-item .vuf-item-info { flex: 1; min-width: 0; }
.vuf-item .vuf-item-name { font-size: 12px; font-weight: 500; color: var(--text); }
.vuf-item .vuf-item-sub  { font-size: 11px; color: var(--muted2); margin-top: 1px;
                            white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vuf-star { font-size: 15px; color: var(--gold); flex-shrink: 0; }
.vuf-star.off { color: var(--border); }
.vuf-star .material-icons-round { font-size: 15px; }

.vuf-btn-apply {
  flex-shrink: 0;
  background: var(--blue);
  color: #fff;
  border: none;
  border-radius: 5px;
  padding: 5px 10px;
  font-size: 11px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
}
.vuf-btn-apply:hover { background: var(--blue-lt); }
.vuf-btn-apply:disabled { background: var(--muted2); cursor: not-allowed; }

.vuf-status {
  font-size: 10px;
  margin-top: 3px;
  line-height: 1.4;
}
.vuf-status.ok   { color: #2e7d32; }
.vuf-status.err  { color: #c62828; }
.vuf-status.warn { color: #e65100; }
.vuf-status.info { color: var(--muted); }

.vuf-empty {
  padding: 16px 12px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.vuf-panel-footer {
  border-top: 1px solid var(--border);
  padding: 7px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.vuf-mode-tabs { display: flex; gap: 2px; }
.vuf-mode-tab {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
  cursor: pointer;
  border: none;
  background: transparent;
  font-family: inherit;
}
.vuf-mode-tab.active { background: var(--blue-bg); color: var(--blue); }
.vuf-mode-tab .material-icons-round { font-size: 14px; }

.vuf-btn-history {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
  cursor: pointer;
  border: 1px solid var(--border);
  background: transparent;
  font-family: inherit;
}
.vuf-btn-history:hover { color: var(--text); border-color: var(--muted2); }
.vuf-btn-history .material-icons-round { font-size: 14px; }

/* ── History Overlay ── */
#vuf-history {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0,0,0,0.4);
}

.vuf-history-modal {
  width: 700px;
  max-width: 95vw;
  height: 500px;
  max-height: 90vh;
  background: var(--white);
  border-radius: 10px;
  box-shadow: 0 8px 40px rgba(0,0,0,0.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.vuf-history-header {
  background: var(--blue);
  color: #fff;
  padding: 9px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.vuf-history-header .patient-name { font-size: 13px; font-weight: 600; }
.vuf-history-header .patient-meta { font-size: 11px; opacity: 0.75; }
.vuf-history-header button {
  background: none; border: none; color: #fff; cursor: pointer;
  opacity: 0.8; display: flex; align-items: center; padding: 0;
}
.vuf-history-header button:hover { opacity: 1; }
.vuf-history-header .material-icons-round { font-size: 18px; }

.vuf-history-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* Left pane */
.vuf-ep-list-pane {
  width: 210px;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}
.vuf-ep-filter {
  padding: 7px 8px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.vuf-ep-filter input {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 5px 8px;
  font-size: 11px;
  font-family: inherit;
  color: var(--text);
  outline: none;
  background: var(--bg);
  box-sizing: border-box;
}
.vuf-ep-filter input:focus { border-color: var(--blue-lt); background: #fff; }

.vuf-ep-list { flex: 1; overflow-y: auto; padding: 4px 6px; }

.vuf-ep-row {
  padding: 7px 8px;
  border-radius: 6px;
  margin-bottom: 2px;
  cursor: pointer;
  border-left: 2px solid transparent;
}
.vuf-ep-row:hover { background: var(--bg); }
.vuf-ep-row.active { background: var(--blue-bg); border-left-color: var(--blue); }
.vuf-ep-row .ep-date   { font-size: 10px; color: var(--muted2); }
.vuf-ep-row .ep-doctor { font-size: 11px; font-weight: 500; color: var(--text); margin-top: 1px; }
.vuf-ep-row .ep-hosp   { font-size: 10px; color: var(--muted); }
.vuf-ep-more { text-align: center; padding: 8px 0; font-size: 10px; color: var(--muted2); }

/* Right pane */
.vuf-ep-detail {
  flex: 1;
  overflow-y: auto;
  padding: 11px 14px;
}

.vuf-detail-meta {
  display: flex;
  gap: 18px;
  flex-wrap: wrap;
  background: var(--bg);
  border-radius: 7px;
  padding: 8px 12px;
  margin-bottom: 10px;
}
.vuf-detail-meta .field-label {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted2);
}
.vuf-detail-meta .field-value {
  font-size: 11px;
  font-weight: 600;
  color: var(--text);
  margin-top: 1px;
}

.vuf-detail-section { margin-bottom: 9px; }
.vuf-detail-title {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted2);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.vuf-detail-title .material-icons-round { font-size: 13px; color: var(--blue); }

.vuf-dx-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.vuf-dx-chip {
  display: flex; align-items: center; gap: 5px;
  background: var(--blue-bg);
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 11px;
}
.vuf-dx-chip .code { font-weight: 600; color: var(--blue); }

.vuf-note-block {
  background: var(--bg);
  border-radius: 6px;
  padding: 6px 10px;
  margin-bottom: 4px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text);
}

.vuf-rx-table-wrap { background: var(--bg); border-radius: 6px; overflow: hidden; }
.vuf-rx-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.vuf-rx-table tr { border-bottom: 1px solid var(--border); }
.vuf-rx-table tr:last-child { border-bottom: none; }
.vuf-rx-table td { padding: 5px 7px; vertical-align: top; }
.vuf-rx-table td.med   { font-weight: 500; color: var(--text); width: 42%; }
.vuf-rx-table td.qty   { color: var(--muted); white-space: nowrap; width: 44px; }
.vuf-rx-table td.instr { color: var(--muted); }

.vuf-detail-empty { color: var(--muted2); font-size: 11px; font-style: italic; padding: 2px 0; }
.vuf-loading { color: var(--muted); font-size: 11px; padding: 20px; text-align: center; }
```

- [ ] **Step 2: Reload extension, open a Vinavi episode page, check DevTools for CSS errors**

Expected: no errors. The styles are scoped to `#vuf-fab`, `#vuf-panel`, `#vuf-history` so they won't bleed into the page.

- [ ] **Step 3: Commit**

```bash
git add content.css
git commit -m "feat: injected styles — FAB, panel, history overlay (Vinavi blue, Inter, Material Icons)"
```

---

## Task 4: FAB + Panel Shell + Context Detection (content_main.js)

**Files:**
- Write: `content_main.js` (foundation — FAB, panel open/close, mode detection, storage loading)

- [ ] **Step 1: Write content_main.js foundation**

```javascript
// content_main.js — MAIN world
// Vinavi Unified Extension — FAB, contextual panel, history overlay

(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────────────────────────────
  let panelOpen = false;
  let currentMode = 'labs'; // 'labs' | 'rx'
  let rxSubTab = 'templates'; // 'templates' | 'reorder'
  let store = { labSets: [], rxTemplates: [] };

  // ─── Utilities ────────────────────────────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function isEpisodePage() {
    return /\/#\/patients\/\d+\/episodes\/\d+/.test(location.href);
  }

  function getPatientId() {
    const m = location.href.match(/\/patients\/(\d+)\/episodes/);
    return m ? m[1] : null;
  }

  function getDialog() {
    return document.querySelector('md-dialog');
  }

  function isServicesDialog() {
    const d = getDialog();
    if (!d) return false;
    const title = d.querySelector('md-toolbar, .md-toolbar-tools, h2');
    if (title && /service/i.test(title.textContent)) return true;
    // Check for episodeServices on scope
    try {
      const scope = angular.element(d).scope();
      return !!(scope && scope.ctrl && Array.isArray(scope.ctrl.episodeServices));
    } catch (e) { return false; }
  }

  function isPrescriptionDialog() {
    const d = getDialog();
    if (!d) return false;
    try {
      const scope = angular.element(d).scope();
      return !!(scope && scope.ctrl && Array.isArray(scope.ctrl.prescriptionItems));
    } catch (e) { return false; }
  }

  function detectMode() {
    if (isServicesDialog()) return 'labs';
    if (isPrescriptionDialog()) return 'rx';
    return currentMode; // keep last mode if no dialog
  }

  function getAngularHttp() {
    try { return angular.element(document.body).injector().get('$http'); }
    catch (e) { return null; }
  }

  // ─── Storage bridge ───────────────────────────────────────────────────────────
  function loadStore() {
    return new Promise(resolve => {
      function onMsg(e) {
        if (!e.data || e.data.vufFrom !== 'storage' || e.data.type !== 'GET_ALL_RESULT') return;
        window.removeEventListener('message', onMsg);
        store.labSets = e.data.labSets || [];
        store.rxTemplates = e.data.rxTemplates || [];
        resolve();
      }
      window.addEventListener('message', onMsg);
      window.postMessage({ vufFrom: 'main', type: 'GET_ALL' }, '*');
      setTimeout(() => { window.removeEventListener('message', onMsg); resolve(); }, 1500);
    });
  }

  // ─── FAB ─────────────────────────────────────────────────────────────────────
  function injectFab() {
    if (document.getElementById('vuf-fab')) return;
    const btn = document.createElement('button');
    btn.id = 'vuf-fab';
    btn.title = 'Vinavi Tools';
    btn.innerHTML = '<span class="material-icons-round">tune</span>';
    btn.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
    document.body.appendChild(btn);
  }

  function removeFab() {
    document.getElementById('vuf-fab')?.remove();
    closePanel();
  }

  // ─── Panel open/close ─────────────────────────────────────────────────────────
  async function togglePanel() {
    if (panelOpen) { closePanel(); return; }
    await loadStore();
    currentMode = detectMode();
    panelOpen = true;
    renderPanel();
  }

  function closePanel() {
    panelOpen = false;
    document.getElementById('vuf-panel')?.remove();
  }

  function getOrCreatePanel() {
    let p = document.getElementById('vuf-panel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'vuf-panel';
      // Prevent outside-click handler from firing for clicks inside the panel
      p.addEventListener('click', e => e.stopPropagation());
      document.body.appendChild(p);
    }
    p.innerHTML = '';
    return p;
  }

  // ─── Panel render (dispatcher) ────────────────────────────────────────────────
  function renderPanel() {
    const panel = getOrCreatePanel();
    if (currentMode === 'labs') renderLabsPanel(panel);
    else renderRxPanel(panel);
  }

  // ─── Panel footer (shared) ────────────────────────────────────────────────────
  function buildPanelFooter(panel) {
    const footer = document.createElement('div');
    footer.className = 'vuf-panel-footer';

    const modeTabs = document.createElement('div');
    modeTabs.className = 'vuf-mode-tabs';

    const labTab = document.createElement('button');
    labTab.className = 'vuf-mode-tab' + (currentMode === 'labs' ? ' active' : '');
    labTab.innerHTML = '<span class="material-icons-round">biotech</span> Labs';
    labTab.addEventListener('click', () => { currentMode = 'labs'; renderPanel(); });

    const rxTab = document.createElement('button');
    rxTab.className = 'vuf-mode-tab' + (currentMode === 'rx' ? ' active' : '');
    rxTab.innerHTML = '<span class="material-icons-round">medication</span> Rx';
    rxTab.addEventListener('click', () => { currentMode = 'rx'; renderPanel(); });

    modeTabs.appendChild(labTab);
    modeTabs.appendChild(rxTab);

    const histBtn = document.createElement('button');
    histBtn.className = 'vuf-btn-history';
    histBtn.innerHTML = '<span class="material-icons-round">history</span> History';
    histBtn.addEventListener('click', openHistory);

    footer.appendChild(modeTabs);
    footer.appendChild(histBtn);
    panel.appendChild(footer);
  }

  // ─── Placeholder render functions (filled in Tasks 5–7) ──────────────────────
  function renderLabsPanel(panel) {
    const h = document.createElement('div');
    h.className = 'vuf-panel-header';
    h.innerHTML = '<span>Lab Sets</span><button onclick=""><span class="material-icons-round">close</span></button>';
    h.querySelector('button').addEventListener('click', closePanel);
    panel.appendChild(h);
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.textContent = 'Labs panel — coming in Task 5';
    panel.appendChild(msg);
    buildPanelFooter(panel);
  }

  function renderRxPanel(panel) {
    const h = document.createElement('div');
    h.className = 'vuf-panel-header';
    h.innerHTML = '<span>Prescriptions</span><button><span class="material-icons-round">close</span></button>';
    h.querySelector('button').addEventListener('click', closePanel);
    panel.appendChild(h);
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.textContent = 'Rx panel — coming in Tasks 6–7';
    panel.appendChild(msg);
    buildPanelFooter(panel);
  }

  function openHistory() {
    closePanel();
    // History overlay — Task 8–9
    const overlay = document.createElement('div');
    overlay.id = 'vuf-history';
    overlay.innerHTML = '<div class="vuf-history-modal"><div class="vuf-loading">History coming in Task 8</div></div>';
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  // ─── Outside-click to close panel ────────────────────────────────────────────
  document.addEventListener('click', e => {
    if (!panelOpen) return;
    const panel = document.getElementById('vuf-panel');
    const fab = document.getElementById('vuf-fab');
    if (panel && !panel.contains(e.target) && fab && !fab.contains(e.target)) closePanel();
  });

  // ─── SPA navigation detection ─────────────────────────────────────────────────
  let lastHref = location.href;

  function onNavigate() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (isEpisodePage()) setTimeout(injectFab, 600);
    else removeFab();
  }

  new MutationObserver(onNavigate).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', onNavigate);

  if (isEpisodePage()) setTimeout(injectFab, 800);

})();
```

- [ ] **Step 2: Reload extension, navigate to an episode page on Vinavi**

Expected: a circular blue button with a tune icon appears bottom-right. Clicking it opens a small panel that says "Labs panel — coming in Task 5" with Labs/Rx/History buttons in the footer. Clicking outside the panel closes it.

- [ ] **Step 3: Commit**

```bash
git add content_main.js
git commit -m "feat: FAB + panel shell + context detection + SPA navigation"
```

---

## Task 5: Labs Panel (content_main.js — renderLabsPanel)

**Files:**
- Modify: `content_main.js` — replace `renderLabsPanel` stub

- [ ] **Step 1: Replace the renderLabsPanel stub with the full implementation**

Replace the entire `function renderLabsPanel(panel) { ... }` block with:

```javascript
function renderLabsPanel(panel) {
  // Header
  const header = document.createElement('div');
  header.className = 'vuf-panel-header';
  header.innerHTML = '<span>Lab Sets</span>';
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '<span class="material-icons-round">close</span>';
  closeBtn.addEventListener('click', closePanel);
  header.appendChild(closeBtn);
  panel.appendChild(header);

  // Check dialog is open
  if (!isServicesDialog()) {
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.innerHTML = 'Open the <strong>SERVICE</strong> dialog first, then apply a lab set.';
    panel.appendChild(msg);
    buildPanelFooter(panel);
    return;
  }

  if (store.labSets.length === 0) {
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.textContent = 'No lab sets saved. Use the extension popup to create sets.';
    panel.appendChild(msg);
    buildPanelFooter(panel);
    return;
  }

  // Search
  const searchWrap = document.createElement('div');
  searchWrap.className = 'vuf-search';
  const searchInput = document.createElement('input');
  searchInput.placeholder = 'Search lab sets…';
  searchWrap.appendChild(searchInput);
  panel.appendChild(searchWrap);

  // List
  const list = document.createElement('div');
  list.className = 'vuf-list';
  panel.appendChild(list);

  const sorted = [...store.labSets].sort((a, b) => {
    if (a.starred && !b.starred) return -1;
    if (!a.starred && b.starred) return 1;
    return a.name.localeCompare(b.name);
  });

  function renderList(query) {
    list.innerHTML = '';
    const filtered = query
      ? sorted.filter(s => s.name.toLowerCase().includes(query.toLowerCase()))
      : sorted;

    if (filtered.length === 0) {
      list.innerHTML = '<div class="vuf-empty">No sets match.</div>';
      return;
    }

    filtered.forEach(set => {
      const item = document.createElement('div');
      item.className = 'vuf-item';

      const star = document.createElement('span');
      star.className = 'vuf-star' + (set.starred ? '' : ' off');
      star.innerHTML = '<span class="material-icons-round">star</span>';

      const info = document.createElement('div');
      info.className = 'vuf-item-info';
      info.innerHTML = `
        <div class="vuf-item-name">${escHtml(set.name)}</div>
        <div class="vuf-item-sub">${set.codes.length} test${set.codes.length !== 1 ? 's' : ''}</div>
      `;

      const applyBtn = document.createElement('button');
      applyBtn.className = 'vuf-btn-apply';
      applyBtn.textContent = 'Apply';

      const statusEl = document.createElement('div');
      statusEl.className = 'vuf-status info';

      applyBtn.addEventListener('click', async () => {
        applyBtn.disabled = true;
        applyBtn.textContent = '…';
        statusEl.textContent = 'Fetching…';
        statusEl.className = 'vuf-status info';
        await applyLabSet(set, applyBtn, statusEl);
        applyBtn.disabled = false;
        applyBtn.textContent = 'Apply';
      });

      item.appendChild(star);
      item.appendChild(info);
      item.appendChild(applyBtn);

      const wrap = document.createElement('div');
      wrap.style.padding = '0 2px';
      wrap.appendChild(item);
      wrap.appendChild(statusEl);
      list.appendChild(wrap);
    });
  }

  renderList('');
  searchInput.addEventListener('input', () => renderList(searchInput.value.trim()));

  buildPanelFooter(panel);
}

async function applyLabSet(set, btn, statusEl) {
  const dialog = getDialog();
  if (!dialog) { showStatus(statusEl, 'err', 'Dialog closed.'); return; }

  let scope;
  try { scope = angular.element(dialog).scope(); } catch (e) {}
  if (!scope || !scope.ctrl) { showStatus(statusEl, 'err', 'Could not access dialog scope.'); return; }

  const $http = getAngularHttp();
  if (!$http) { showStatus(statusEl, 'err', 'AngularJS not available.'); return; }

  const diagnosisId = getFirstDiagnosisId(scope);
  if (!diagnosisId) { showStatus(statusEl, 'err', 'Add a diagnosis to the episode first.'); return; }

  const results = await Promise.all(
    set.codes.map(code => fetchService($http, code).then(r => ({ code, result: r })))
  );

  const found = results.filter(r => r.result).map(r => r.result);
  const missing = results.filter(r => !r.result).map(r => r.code);

  if (found.length === 0) {
    showStatus(statusEl, 'err', `No services matched: ${missing.join(', ')}`);
    return;
  }

  ensureDiagnosisChecked();

  const ctrl = scope.ctrl;
  if (!Array.isArray(ctrl.episodeServices)) ctrl.episodeServices = [];
  const existing = new Set(ctrl.episodeServices.map(s => s.attributes?.code).filter(Boolean));

  const skipped = [];
  found.forEach(svc => {
    const code = svc.attributes?.code;
    if (existing.has(code)) { skipped.push(code); return; }
    ctrl.episodeServices.push({ ...svc, diagnosis: diagnosisId, quantity: 1, remarks: null });
  });

  try { scope.$apply(); } catch (e) {}

  const added = found.length - skipped.length;
  let msg = `${added} added`;
  if (skipped.length) msg += `, ${skipped.length} already in list`;
  if (missing.length) msg += `, not found: ${missing.join(', ')}`;
  showStatus(statusEl, missing.length ? 'warn' : 'ok', msg);
  if (!missing.length && !skipped.length) setTimeout(closePanel, 1400);
}

function fetchService($http, code) {
  return $http.get('/api/services', { params: {
    'filter[query]': code, 'filter[is_active]': 'true',
    'filter[category]': '-\\0,4000', 'filter[code]': '-ADM001',
    'include': 'service-professions'
  }})
  .then(r => (r.data?.data || []).find(s => s.attributes?.code === code) || null)
  .catch(() => null);
}

function getFirstDiagnosisId(scope) {
  let s = scope;
  while (s) {
    if (s.episode?.diagnoses?.length) return String(s.episode.diagnoses[0].id);
    if (Array.isArray(s.diagnoses) && s.diagnoses.length) return String(s.diagnoses[0].id);
    s = s.$parent;
  }
  const dialog = getDialog();
  if (!dialog) return null;
  for (const row of dialog.querySelectorAll('.ng-scope')) {
    try {
      const rs = angular.element(row).scope();
      if (rs?.item?.id) return String(rs.item.id);
      if (rs?.diagnosis?.id) return String(rs.diagnosis.id);
    } catch (e) {}
  }
  return null;
}

function ensureDiagnosisChecked() {
  const dialog = getDialog();
  if (!dialog) return;
  if (dialog.querySelector('md-checkbox.md-checked, input[type="checkbox"]:checked')) return;
  dialog.querySelector('md-checkbox, input[type="checkbox"]')?.click();
}

function showStatus(el, type, msg) {
  el.className = 'vuf-status ' + type;
  el.textContent = msg;
}
```

- [ ] **Step 2: Reload, navigate to an episode page, open Add Services dialog, click the FAB**

Expected: panel shows list of lab sets from storage (defaults should be seeded). Click Apply on one — services appear in the dialog list. Status message shows count.

- [ ] **Step 3: Commit**

```bash
git add content_main.js
git commit -m "feat: labs panel — list, search, apply lab set with AngularJS injection"
```

---

## Task 6: Rx Panel — Reorder Sub-tab (content_main.js)

**Files:**
- Modify: `content_main.js` — replace `renderRxPanel` stub, add reorder logic

- [ ] **Step 1: Replace renderRxPanel with full implementation including both sub-tabs**

Replace the entire `function renderRxPanel(panel) { ... }` stub with:

```javascript
function renderRxPanel(panel) {
  // Header
  const header = document.createElement('div');
  header.className = 'vuf-panel-header';
  header.innerHTML = '<span>Prescriptions</span>';
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '<span class="material-icons-round">close</span>';
  closeBtn.addEventListener('click', closePanel);
  header.appendChild(closeBtn);
  panel.appendChild(header);

  if (!isPrescriptionDialog()) {
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.innerHTML = 'Open the <strong>PRESCRIPTION</strong> dialog first.';
    panel.appendChild(msg);
    buildPanelFooter(panel);
    return;
  }

  // Sub-tabs
  const subTabs = document.createElement('div');
  subTabs.className = 'vuf-sub-tabs';
  const tplTab = document.createElement('button');
  tplTab.className = 'vuf-sub-tab' + (rxSubTab === 'templates' ? ' active' : '');
  tplTab.textContent = 'Templates';
  tplTab.addEventListener('click', () => { rxSubTab = 'templates'; renderPanel(); });
  const reTab = document.createElement('button');
  reTab.className = 'vuf-sub-tab' + (rxSubTab === 'reorder' ? ' active' : '');
  reTab.textContent = 'Reorder Past';
  reTab.addEventListener('click', () => { rxSubTab = 'reorder'; renderPanel(); });
  subTabs.appendChild(tplTab);
  subTabs.appendChild(reTab);
  panel.appendChild(subTabs);

  if (rxSubTab === 'templates') renderTemplatesSubTab(panel);
  else renderReorderSubTab(panel);

  buildPanelFooter(panel);
}
```

- [ ] **Step 2: Add renderReorderSubTab function**

Add after `renderRxPanel`:

```javascript
function renderReorderSubTab(panel) {
  const list = document.createElement('div');
  list.className = 'vuf-list';
  list.innerHTML = '<div class="vuf-loading">Loading past prescriptions…</div>';
  panel.appendChild(list);

  const patientId = getPatientId();
  if (!patientId) {
    list.innerHTML = '<div class="vuf-empty">Could not detect patient ID.</div>';
    return;
  }

  const $http = getAngularHttp();
  if (!$http) {
    list.innerHTML = '<div class="vuf-empty">AngularJS not available.</div>';
    return;
  }

  $http.get('/api/prescriptions', { params: {
    'filter[episode_patient_id]': patientId,
    'include': 'prescription-items,prescription-items.medicine',
    'page[size]': 20
  }})
  .then(resp => {
    const prescriptions = parsePrescriptions(resp.data);
    if (prescriptions.length === 0) {
      list.innerHTML = '<div class="vuf-empty">No past prescriptions found.</div>';
      return;
    }
    list.innerHTML = '';
    prescriptions.forEach(rx => {
      const item = document.createElement('div');
      item.className = 'vuf-item';
      item.style.flexDirection = 'column';
      item.style.alignItems = 'flex-start';
      item.style.gap = '4px';

      const topRow = document.createElement('div');
      topRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;width:100%';

      const info = document.createElement('div');
      info.className = 'vuf-item-info';
      info.innerHTML = `
        <div class="vuf-item-name">${escHtml(rx.number)}</div>
        <div class="vuf-item-sub">${escHtml(rx.date)} · ${rx.medicines.length} medicine${rx.medicines.length !== 1 ? 's' : ''}</div>
      `;

      const applyBtn = document.createElement('button');
      applyBtn.className = 'vuf-btn-apply';
      applyBtn.textContent = 'Reorder';

      const statusEl = document.createElement('div');
      statusEl.className = 'vuf-status info';

      applyBtn.addEventListener('click', async () => {
        applyBtn.disabled = true;
        applyBtn.textContent = '…';
        await injectPrescription(rx.medicines, statusEl);
        applyBtn.textContent = 'Reorder';
        applyBtn.disabled = false;
      });

      topRow.appendChild(info);
      topRow.appendChild(applyBtn);
      item.appendChild(topRow);
      item.appendChild(statusEl);
      list.appendChild(item);
    });
  })
  .catch(() => {
    list.innerHTML = '<div class="vuf-empty">Failed to load prescriptions.</div>';
  });
}

function parsePrescriptions(data) {
  const included = data.included || [];
  const rxItems = included.filter(i => i.type === 'prescription-items');
  const medicines = included.filter(i => i.type === 'medicines');
  const medMap = Object.fromEntries(medicines.map(m => [m.id, m]));

  return (data.data || []).map(rx => {
    const itemIds = (rx.relationships?.['prescription-items']?.data || []).map(i => i.id);
    const rxMeds = itemIds.map(id => {
      const item = rxItems.find(i => i.id === id);
      if (!item) return null;
      const medId = item.relationships?.medicine?.data?.id;
      const med = medMap[medId];
      return {
        medicineObj: med || null,
        instructions: item.attributes?.instructions || '',
        quantity: item.attributes?.quantity || 1,
      };
    }).filter(Boolean).filter(m => m.medicineObj);

    const dateStr = rx.attributes?.created_at
      ? rx.attributes.created_at.substring(0, 10)
      : '';

    return {
      number: rx.attributes?.memo_number || rx.id,
      date: dateStr,
      medicines: rxMeds,
    };
  });
}
```

- [ ] **Step 3: Add injectPrescription helper**

Add after `parsePrescriptions`:

```javascript
function injectPrescription(medicines, statusEl) {
  const dialog = getDialog();
  if (!dialog) { showStatus(statusEl, 'err', 'Prescription dialog not open.'); return Promise.resolve(); }

  let scope;
  try { scope = angular.element(dialog).scope(); } catch (e) {}
  if (!scope?.ctrl?.prescriptionItems) { showStatus(statusEl, 'err', 'Could not access dialog scope.'); return Promise.resolve(); }

  const ctrl = scope.ctrl;
  let injected = 0;

  for (const med of medicines) {
    if (!med.medicineObj) continue;

    ctrl.formItem = { item: med.medicineObj };
    ctrl.selectedMedicineChange(med.medicineObj); // synchronous

    if (!ctrl.formItem.data) ctrl.formItem.data = {};
    if (!ctrl.formItem.data.attributes) ctrl.formItem.data.attributes = {};
    ctrl.formItem.data.attributes.instructions = med.instructions || '';
    ctrl.formItem.quantity = med.quantity || 1;
    ctrl.formItem.diagnosis = ctrl.diagnosis?.[0] || '';
    ctrl.addItem();
    injected++;
  }

  try { scope.$apply(); } catch (e) {}

  if (injected > 0) {
    showStatus(statusEl, 'ok', `${injected} medicine${injected !== 1 ? 's' : ''} added — review and save`);
    setTimeout(closePanel, 1500);
  } else {
    showStatus(statusEl, 'warn', 'No medicines could be injected.');
  }

  return Promise.resolve();
}
```

- [ ] **Step 4: Reload, navigate to an episode page, open Prescription dialog, open panel, switch to Rx → Reorder Past**

Expected: past prescriptions listed by number and date. Click Reorder on one — medicines appear in the prescription dialog. Panel auto-closes after 1.5s.

- [ ] **Step 5: Commit**

```bash
git add content_main.js
git commit -m "feat: Rx panel reorder sub-tab — fetch past prescriptions + inject"
```

---

## Task 7: Rx Panel — Templates Sub-tab (content_main.js)

**Files:**
- Modify: `content_main.js` — add `renderTemplatesSubTab`

- [ ] **Step 1: Add renderTemplatesSubTab and applyRxTemplate**

Add after `renderReorderSubTab`:

```javascript
function renderTemplatesSubTab(panel) {
  if (store.rxTemplates.length === 0) {
    const msg = document.createElement('div');
    msg.className = 'vuf-empty';
    msg.textContent = 'No templates saved. Use the extension popup to create templates.';
    panel.appendChild(msg);
    return;
  }

  const searchWrap = document.createElement('div');
  searchWrap.className = 'vuf-search';
  const searchInput = document.createElement('input');
  searchInput.placeholder = 'Search templates…';
  searchWrap.appendChild(searchInput);
  panel.appendChild(searchWrap);

  const list = document.createElement('div');
  list.className = 'vuf-list';
  panel.appendChild(list);

  const sorted = [...store.rxTemplates].sort((a, b) => {
    if (a.starred && !b.starred) return -1;
    if (!a.starred && b.starred) return 1;
    return a.name.localeCompare(b.name);
  });

  function renderList(query) {
    list.innerHTML = '';
    const filtered = query
      ? sorted.filter(t => t.name.toLowerCase().includes(query.toLowerCase()))
      : sorted;

    if (filtered.length === 0) {
      list.innerHTML = '<div class="vuf-empty">No templates match.</div>';
      return;
    }

    filtered.forEach(tpl => {
      const item = document.createElement('div');
      item.className = 'vuf-item';

      const star = document.createElement('span');
      star.className = 'vuf-star' + (tpl.starred ? '' : ' off');
      star.innerHTML = '<span class="material-icons-round">star</span>';

      const info = document.createElement('div');
      info.className = 'vuf-item-info';
      const medNames = tpl.medicines.map(m => {
        const a = m.medicineObj?.attributes;
        return a ? `${a.name}${a.strength ? ' ' + a.strength : ''}` : '?';
      }).join(', ');
      info.innerHTML = `
        <div class="vuf-item-name">${escHtml(tpl.name)}</div>
        <div class="vuf-item-sub">${escHtml(medNames)}</div>
      `;

      const applyBtn = document.createElement('button');
      applyBtn.className = 'vuf-btn-apply';
      applyBtn.textContent = 'Apply';

      const statusEl = document.createElement('div');
      statusEl.className = 'vuf-status info';

      applyBtn.addEventListener('click', async () => {
        applyBtn.disabled = true;
        await injectPrescription(tpl.medicines, statusEl);
        applyBtn.disabled = false;
      });

      item.appendChild(star);
      item.appendChild(info);
      item.appendChild(applyBtn);

      const wrap = document.createElement('div');
      wrap.style.padding = '0 2px';
      wrap.appendChild(item);
      wrap.appendChild(statusEl);
      list.appendChild(wrap);
    });
  }

  renderList('');
  searchInput.addEventListener('input', () => renderList(searchInput.value.trim()));
}
```

- [ ] **Step 2: Reload, open Prescription dialog, open panel → Rx → Templates**

Expected: any saved templates appear (empty state shown if none saved yet — that's correct until Task 11). Applying a template injects all medicines.

- [ ] **Step 3: Commit**

```bash
git add content_main.js
git commit -m "feat: Rx panel templates sub-tab — list + apply"
```

---

## Task 8: History Overlay — Episode List (content_main.js)

**Files:**
- Modify: `content_main.js` — replace `openHistory` stub with full two-pane overlay

- [ ] **Step 1: Replace openHistory stub**

Replace the `function openHistory() { ... }` stub with:

```javascript
function openHistory() {
  closePanel();
  if (document.getElementById('vuf-history')) return;

  const patientId = getPatientId();
  const $http = getAngularHttp();

  const overlay = document.createElement('div');
  overlay.id = 'vuf-history';
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  const modal = document.createElement('div');
  modal.className = 'vuf-history-modal';

  // Header (patient info filled once loaded)
  const header = document.createElement('div');
  header.className = 'vuf-history-header';
  header.innerHTML = `
    <div>
      <div class="patient-name">Loading…</div>
      <div class="patient-meta"></div>
    </div>
  `;
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '<span class="material-icons-round">close</span>';
  closeBtn.addEventListener('click', () => overlay.remove());
  header.appendChild(closeBtn);
  modal.appendChild(header);

  // Body
  const body = document.createElement('div');
  body.className = 'vuf-history-body';

  // Left pane
  const listPane = document.createElement('div');
  listPane.className = 'vuf-ep-list-pane';

  const filterWrap = document.createElement('div');
  filterWrap.className = 'vuf-ep-filter';
  const filterInput = document.createElement('input');
  filterInput.placeholder = 'Doctor or hospital…';
  filterWrap.appendChild(filterInput);
  listPane.appendChild(filterWrap);

  const epList = document.createElement('div');
  epList.className = 'vuf-ep-list';
  epList.innerHTML = '<div class="vuf-loading">Loading…</div>';
  listPane.appendChild(epList);

  // Right pane
  const detailPane = document.createElement('div');
  detailPane.className = 'vuf-ep-detail';
  detailPane.innerHTML = '<div class="vuf-detail-empty" style="padding:20px">Select a consultation to view details.</div>';

  body.appendChild(listPane);
  body.appendChild(detailPane);
  modal.appendChild(body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Load episodes
  if (!patientId || !$http) {
    epList.innerHTML = '<div class="vuf-empty">Could not detect patient context.</div>';
    return;
  }

  let allEpisodes = [];
  let page = 1;
  let loading = false;
  let exhausted = false;

  async function loadPage() {
    if (loading || exhausted) return;
    loading = true;
    try {
      const resp = await $http.get('/api/episodes', { params: {
        'filter[patient_id]': patientId,
        'page[number]': page,
        'page[size]': 25,
        'sort': '-created_at'
      }});

      // NOTE: If this endpoint returns 0 results, check the network tab for the
      // correct filter param name — it may be filter[episode_patient_id] or
      // filter[patient] depending on the API version.
      const episodes = resp.data?.data || [];
      const included = resp.data?.included || [];

      episodes.forEach(ep => {
        // Inline professional/service-provider from included
        const profId = ep.relationships?.professional?.data?.id;
        const spId = ep.relationships?.['service-provider']?.data?.id;
        const prof = included.find(i => i.id === profId);
        const sp = included.find(i => i.id === spId);
        allEpisodes.push({
          id: ep.id,
          date: ep.attributes?.created_at?.substring(0, 16).replace('T', ' ') || '',
          doctor: prof?.attributes?.name || ep.attributes?.professional_name || 'Unknown',
          hospital: sp?.attributes?.name || ep.attributes?.service_provider_name || '',
        });
      });

      if (episodes.length < 25) exhausted = true;
      else page++;

      // Update header count
      header.querySelector('.patient-name').textContent = 'Consultation History';
      header.querySelector('.patient-meta').textContent = `Patient ${patientId} · ${allEpisodes.length}${exhausted ? '' : '+'} consultations`;

      renderEpisodeList(allEpisodes, filterInput.value);
    } catch (e) {
      epList.innerHTML = '<div class="vuf-empty">Failed to load episodes. Check network tab for correct API params.</div>';
    }
    loading = false;
  }

  function renderEpisodeList(episodes, query) {
    const filtered = query
      ? episodes.filter(ep =>
          ep.doctor.toLowerCase().includes(query.toLowerCase()) ||
          ep.hospital.toLowerCase().includes(query.toLowerCase()))
      : episodes;

    epList.innerHTML = '';

    if (filtered.length === 0) {
      epList.innerHTML = '<div class="vuf-empty">No results.</div>';
      return;
    }

    filtered.forEach(ep => {
      const row = document.createElement('div');
      row.className = 'vuf-ep-row';
      row.dataset.epId = ep.id;
      row.innerHTML = `
        <div class="ep-date">${escHtml(ep.date)}</div>
        <div class="ep-doctor">${escHtml(ep.doctor)}</div>
        <div class="ep-hosp">${escHtml(ep.hospital)}</div>
      `;
      row.addEventListener('click', () => {
        epList.querySelectorAll('.vuf-ep-row').forEach(r => r.classList.remove('active'));
        row.classList.add('active');
        loadEpisodeDetail(ep, detailPane, $http);
      });
      epList.appendChild(row);
    });

    if (!exhausted) {
      const more = document.createElement('div');
      more.className = 'vuf-ep-more';
      more.textContent = 'Scroll for more…';
      epList.appendChild(more);
    }
  }

  filterInput.addEventListener('input', () => renderEpisodeList(allEpisodes, filterInput.value));

  // Infinite scroll
  epList.addEventListener('scroll', () => {
    if (epList.scrollTop + epList.clientHeight >= epList.scrollHeight - 40) loadPage();
  });

  loadPage();
}
```

- [ ] **Step 2: Add placeholder loadEpisodeDetail (filled in Task 9)**

Add after `openHistory`:

```javascript
function loadEpisodeDetail(ep, pane, $http) {
  pane.innerHTML = '<div class="vuf-loading">Loading…</div>';
  // Full implementation in Task 9
}
```

- [ ] **Step 3: Reload, navigate to a patient episode page, click History button in the panel footer**

Expected: overlay appears, episode list loads on the left with date/doctor/hospital rows. Filter input narrows results. Scrolling to bottom loads more.

> **API verification step:** If the episode list shows 0 results, open DevTools → Network, find the `/api/episodes` request, and check the actual filter parameters used by the Vinavi app's own CONSULTATIONS tab. Adjust `filter[patient_id]` in the `loadPage` function to match.

- [ ] **Step 4: Commit**

```bash
git add content_main.js
git commit -m "feat: history overlay — episode list with pagination and doctor/hospital filter"
```

---

## Task 9: History Overlay — Episode Detail (content_main.js)

**Files:**
- Modify: `content_main.js` — replace `loadEpisodeDetail` stub

- [ ] **Step 1: Replace loadEpisodeDetail with full implementation**

Replace the `function loadEpisodeDetail(ep, pane, $http) { ... }` stub with:

```javascript
async function loadEpisodeDetail(ep, pane, $http) {
  pane.innerHTML = '<div class="vuf-loading">Loading…</div>';

  try {
    // Fetch diagnoses, prescriptions, and notes in parallel
    const [dxResp, rxResp, notesResp] = await Promise.all([
      $http.get('/api/diagnoses', { params: { 'filter[episode_id]': ep.id } }).catch(() => null),
      $http.get('/api/prescriptions', { params: {
        'filter[episode_id]': ep.id,
        'include': 'prescription-items,prescription-items.medicine'
      }}).catch(() => null),
      $http.get('/api/episode-notes', { params: { 'filter[episode_id]': ep.id } }).catch(() => null),
    ]);

    // NOTE: If any of these return 0 results, inspect the Network tab while
    // navigating to the episode normally. Look for the real filter param names.
    // Common alternatives: filter[episodeId], filter[episode], filter[memo_number]

    const diagnoses = dxResp?.data?.data || [];
    const prescriptions = rxResp ? parsePrescriptions(rxResp?.data || { data: [], included: [] }) : [];
    const notes = notesResp?.data?.data || [];

    pane.innerHTML = '';

    // Meta strip
    const meta = document.createElement('div');
    meta.className = 'vuf-detail-meta';
    meta.innerHTML = `
      <div>
        <div class="field-label">Professional</div>
        <div class="field-value">${escHtml(ep.doctor)}</div>
      </div>
      <div>
        <div class="field-label">Hospital</div>
        <div class="field-value">${escHtml(ep.hospital)}</div>
      </div>
      <div>
        <div class="field-label">Visited</div>
        <div class="field-value">${escHtml(ep.date.substring(0, 10))}</div>
      </div>
    `;
    pane.appendChild(meta);

    // 1. Diagnoses
    appendDetailSection(pane, 'diagnosis', 'Diagnosis',
      diagnoses.length === 0
        ? '<div class="vuf-detail-empty">None recorded</div>'
        : '<div class="vuf-dx-chips">' +
          diagnoses.map(d => `
            <div class="vuf-dx-chip">
              <span class="code">${escHtml(d.attributes?.code || '')}</span>
              <span>${escHtml(d.attributes?.description || d.attributes?.name || '')}</span>
            </div>`).join('') +
          '</div>'
    );

    // 2. Complaints
    const complaints = notes.filter(n => (n.attributes?.note_type || n.attributes?.type || '').toLowerCase().includes('complain'));
    const complaintText = complaints.map(n => n.attributes?.note || n.attributes?.content || '').join('\n').trim();
    appendDetailSection(pane, 'chat_bubble_outline', 'Complaints',
      complaintText
        ? `<div class="vuf-note-block">${escHtml(complaintText)}</div>`
        : '<div class="vuf-detail-empty">None recorded</div>'
    );

    // 3. Examination (clinical details)
    const clinical = notes.filter(n => {
      const t = (n.attributes?.note_type || n.attributes?.type || '').toLowerCase();
      return t.includes('clinical') || t.includes('examination') || t.includes('finding');
    });
    const clinicalText = clinical.map(n => n.attributes?.note || n.attributes?.content || '').join('\n').trim();
    appendDetailSection(pane, 'content_paste_search', 'Examination',
      clinicalText
        ? `<div class="vuf-note-block">${escHtml(clinicalText)}</div>`
        : '<div class="vuf-detail-empty">None recorded</div>'
    );

    // 4. Advice
    const advice = notes.filter(n => (n.attributes?.note_type || n.attributes?.type || '').toLowerCase().includes('advice'));
    const adviceText = advice.map(n => n.attributes?.note || n.attributes?.content || '').join('\n').trim();
    appendDetailSection(pane, 'tips_and_updates', 'Advice',
      adviceText
        ? `<div class="vuf-note-block">${escHtml(adviceText)}</div>`
        : '<div class="vuf-detail-empty">None recorded</div>'
    );

    // 5. Prescriptions
    const allMeds = prescriptions.flatMap(rx => rx.medicines);
    appendDetailSection(pane, 'medication', 'Prescriptions',
      allMeds.length === 0
        ? '<div class="vuf-detail-empty">None recorded</div>'
        : `<div class="vuf-rx-table-wrap">
            <table class="vuf-rx-table">
              ${allMeds.map(m => {
                const a = m.medicineObj?.attributes || {};
                const name = `${a.name || '?'}${a.strength ? ' ' + a.strength : ''}`;
                return `<tr>
                  <td class="med">${escHtml(name)}</td>
                  <td class="qty">Qty ${m.quantity}</td>
                  <td class="instr">${escHtml(m.instructions)}</td>
                </tr>`;
              }).join('')}
            </table>
          </div>`
    );

  } catch (e) {
    pane.innerHTML = '<div class="vuf-empty">Error loading episode detail.</div>';
  }
}

function appendDetailSection(pane, icon, title, contentHtml) {
  const section = document.createElement('div');
  section.className = 'vuf-detail-section';
  section.innerHTML = `
    <div class="vuf-detail-title">
      <span class="material-icons-round">${icon}</span> ${title}
    </div>
    ${contentHtml}
  `;
  pane.appendChild(section);
}
```

- [ ] **Step 2: Reload, open history overlay, click any episode row**

Expected: right pane shows meta strip + Diagnosis → Complaints → Examination → Advice → Prescriptions.

> **API verification:** If sections appear empty, open DevTools → Network and inspect the actual response from `/api/episode-notes` and `/api/diagnoses`. Check the `note_type`/`type` attribute values for complaints, clinical, and advice notes and update the `.filter()` conditions to match.

- [ ] **Step 3: Commit**

```bash
git add content_main.js
git commit -m "feat: history overlay — episode detail (diagnosis, complaints, examination, advice, prescriptions)"
```

---

## Task 10: Popup — Lab Sets Tab (popup.html / popup.js / popup.css)

**Files:**
- Write: `popup.html`
- Write: `popup.css`
- Write: `popup.js` (Lab Sets tab)

- [ ] **Step 1: Write popup.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons+Round">
  <link rel="stylesheet" href="popup.css">
  <title>Vinavi Tools</title>
</head>
<body>
  <div id="app">
    <div class="popup-header">
      <span class="material-icons-round">medical_services</span>
      Vinavi Tools
    </div>
    <div class="popup-tabs">
      <button class="popup-tab active" data-tab="labs">
        <span class="material-icons-round">biotech</span> Lab Sets
      </button>
      <button class="popup-tab" data-tab="rx">
        <span class="material-icons-round">medication</span> Rx Templates
      </button>
    </div>
    <div id="tab-labs" class="tab-content"></div>
    <div id="tab-rx" class="tab-content" style="display:none"></div>
  </div>
  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write popup.css**

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');

* { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --blue: #1565C0; --blue-lt: #1976D2; --blue-bg: #E3F2FD;
  --white: #fff; --bg: #F5F7FA; --border: #E2E8F0;
  --text: #1a2332; --muted: #64748b; --muted2: #94a3b8;
  --gold: #FFC107; --red: #EF5350;
}

body { font-family: 'Inter', sans-serif; width: 340px; min-height: 200px; background: var(--white); color: var(--text); }

.popup-header {
  background: var(--blue); color: #fff;
  padding: 12px 14px; font-size: 14px; font-weight: 600;
  display: flex; align-items: center; gap: 8px;
}
.popup-header .material-icons-round { font-size: 18px; }

.popup-tabs { display: flex; border-bottom: 1px solid var(--border); }
.popup-tab {
  flex: 1; padding: 9px 0; font-size: 12px; font-weight: 500;
  color: var(--muted); cursor: pointer; border: none; background: none;
  border-bottom: 2px solid transparent; font-family: inherit;
  display: flex; align-items: center; justify-content: center; gap: 5px;
}
.popup-tab .material-icons-round { font-size: 15px; }
.popup-tab.active { color: var(--blue); border-bottom-color: var(--blue); }

.tab-content { padding: 10px 12px; max-height: 420px; overflow-y: auto; }

.search-row { display: flex; gap: 8px; margin-bottom: 10px; }
.search-row input {
  flex: 1; border: 1px solid var(--border); border-radius: 6px;
  padding: 7px 10px; font-size: 12px; font-family: inherit;
  color: var(--text); outline: none; background: var(--bg);
}
.search-row input:focus { border-color: var(--blue-lt); background: #fff; }

.btn-primary {
  background: var(--blue); color: #fff; border: none; border-radius: 6px;
  padding: 7px 12px; font-size: 12px; font-weight: 500; font-family: inherit;
  cursor: pointer; display: flex; align-items: center; gap: 4px; flex-shrink: 0;
}
.btn-primary:hover { background: var(--blue-lt); }
.btn-primary .material-icons-round { font-size: 15px; }

.item-row {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 6px; border-radius: 7px; margin-bottom: 2px;
}
.item-row:hover { background: var(--bg); }
.item-icon {
  width: 28px; height: 28px; border-radius: 6px; background: var(--blue-bg);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.item-icon .material-icons-round { font-size: 15px; color: var(--blue); }
.item-body { flex: 1; min-width: 0; }
.item-title { font-size: 12px; font-weight: 500; }
.item-desc { font-size: 11px; color: var(--muted2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item-actions { display: flex; gap: 2px; align-items: center; }
.icon-btn {
  background: none; border: none; cursor: pointer; padding: 3px;
  border-radius: 4px; display: flex; align-items: center; color: var(--muted2);
}
.icon-btn:hover { background: var(--border); color: var(--text); }
.icon-btn .material-icons-round { font-size: 16px; }
.icon-btn.star-on .material-icons-round { color: var(--gold); }
.icon-btn.delete:hover { color: var(--red); }

/* Form */
.form-section { margin-top: 2px; }
.form-title { font-size: 13px; font-weight: 600; margin-bottom: 10px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
.form-group { margin-bottom: 10px; }
.form-group label { display: block; font-size: 11px; font-weight: 500; color: var(--muted); margin-bottom: 4px; }
.form-group input, .form-group textarea {
  width: 100%; border: 1px solid var(--border); border-radius: 6px;
  padding: 7px 10px; font-size: 12px; font-family: inherit;
  color: var(--text); outline: none; background: var(--bg);
}
.form-group input:focus, .form-group textarea:focus { border-color: var(--blue-lt); background: #fff; }

.service-search-results {
  max-height: 120px; overflow-y: auto;
  border: 1px solid var(--border); border-radius: 6px;
  margin-top: 4px; background: #fff;
}
.service-result {
  padding: 6px 10px; font-size: 11px; cursor: pointer;
  display: flex; justify-content: space-between;
  border-bottom: 1px solid var(--border);
}
.service-result:last-child { border-bottom: none; }
.service-result:hover { background: var(--blue-bg); }
.service-result .code { color: var(--blue); font-weight: 600; margin-right: 8px; }

.selected-codes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.code-chip {
  display: flex; align-items: center; gap: 4px;
  background: var(--blue-bg); border-radius: 4px;
  padding: 2px 6px; font-size: 11px; color: var(--blue);
}
.code-chip button {
  background: none; border: none; cursor: pointer;
  color: var(--muted2); font-size: 13px; line-height: 1; padding: 0;
}
.code-chip button:hover { color: var(--red); }

.form-actions { display: flex; gap: 8px; margin-top: 12px; }
.btn-secondary {
  flex: 1; border: 1px solid var(--border); background: none;
  border-radius: 6px; padding: 7px; font-size: 12px; font-weight: 500;
  font-family: inherit; cursor: pointer; color: var(--muted);
}
.btn-secondary:hover { background: var(--bg); }
.btn-save { flex: 1; }

.footer-row { border-top: 1px solid var(--border); padding: 8px 12px; display: flex; gap: 4px; }
.btn-text {
  background: none; border: none; font-family: inherit; font-size: 11px;
  color: var(--muted); cursor: pointer; display: flex; align-items: center;
  gap: 3px; padding: 4px 6px; border-radius: 5px;
}
.btn-text:hover { background: var(--bg); color: var(--text); }
.btn-text .material-icons-round { font-size: 14px; }

.empty-state { padding: 20px 12px; text-align: center; color: var(--muted2); font-size: 12px; }

/* Med item in template builder */
.med-item {
  display: flex; align-items: flex-start; gap: 6px;
  padding: 7px 8px; background: var(--bg); border-radius: 6px; margin-bottom: 5px;
}
.med-item-body { flex: 1; min-width: 0; }
.med-item-name { font-size: 12px; font-weight: 500; }
.med-item-fields { display: flex; gap: 6px; margin-top: 4px; }
.med-item-fields input {
  border: 1px solid var(--border); border-radius: 5px;
  padding: 4px 7px; font-size: 11px; font-family: inherit;
  color: var(--text); outline: none; background: #fff;
}
.med-item-fields input:focus { border-color: var(--blue-lt); }
.med-item-fields input[type="number"] { width: 54px; }
.med-item-fields input[placeholder="Instructions"] { flex: 1; }
```

- [ ] **Step 3: Write popup.js — tabs + Lab Sets tab**

```javascript
// popup.js

// ── Tab switching ──────────────────────────────────────────────────────────────
document.querySelectorAll('.popup-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.popup-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).style.display = '';
  });
});

// ── Storage helpers ────────────────────────────────────────────────────────────
function getStorage(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}
function setStorage(obj) {
  return new Promise(resolve => chrome.storage.local.set(obj, resolve));
}
function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

// ── Lab Sets tab ───────────────────────────────────────────────────────────────
let labSets = [];
let labSetEditId = null;  // null = creating new, string = editing existing
let pendingCodes = [];     // codes being built in the form
let servicesDb = null;     // loaded lazily from services.json

async function initLabSetsTab() {
  const data = await getStorage('labSets');
  labSets = data.labSets || [];
  renderLabSetsList();
}

function renderLabSetsList() {
  const container = document.getElementById('tab-labs');
  container.innerHTML = '';

  // Search + New button
  const row = document.createElement('div');
  row.className = 'search-row';
  const input = document.createElement('input');
  input.placeholder = 'Search lab sets…';
  const newBtn = document.createElement('button');
  newBtn.className = 'btn-primary';
  newBtn.innerHTML = '<span class="material-icons-round">add</span> New';
  newBtn.addEventListener('click', () => renderLabSetForm(null));
  row.appendChild(input);
  row.appendChild(newBtn);
  container.appendChild(row);

  const listEl = document.createElement('div');
  container.appendChild(listEl);

  const sorted = [...labSets].sort((a, b) => {
    if (a.starred && !b.starred) return -1;
    if (!a.starred && b.starred) return 1;
    return a.name.localeCompare(b.name);
  });

  function render(query) {
    listEl.innerHTML = '';
    const filtered = query ? sorted.filter(s => s.name.toLowerCase().includes(query.toLowerCase())) : sorted;
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">No lab sets yet. Click New to create one.</div>';
      return;
    }
    filtered.forEach(set => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-icon"><span class="material-icons-round">biotech</span></div>
        <div class="item-body">
          <div class="item-title">${escHtml(set.name)}</div>
          <div class="item-desc">${set.codes.join(', ')}</div>
        </div>
        <div class="item-actions">
          <button class="icon-btn star-btn ${set.starred ? 'star-on' : ''}" data-id="${set.id}" title="Star">
            <span class="material-icons-round">star</span>
          </button>
          <button class="icon-btn edit-btn" data-id="${set.id}" title="Edit">
            <span class="material-icons-round">edit</span>
          </button>
          <button class="icon-btn delete delete-btn" data-id="${set.id}" title="Delete">
            <span class="material-icons-round">delete</span>
          </button>
        </div>
      `;
      row.querySelector('.star-btn').addEventListener('click', () => toggleLabSetStar(set.id));
      row.querySelector('.edit-btn').addEventListener('click', () => renderLabSetForm(set));
      row.querySelector('.delete-btn').addEventListener('click', () => deleteLabSet(set.id));
      listEl.appendChild(row);
    });
  }

  render('');
  input.addEventListener('input', () => render(input.value.trim()));

  // Footer
  const footer = document.createElement('div');
  footer.className = 'footer-row';
  footer.innerHTML = `
    <button class="btn-text import-btn"><span class="material-icons-round">upload</span> Import</button>
    <button class="btn-text export-btn"><span class="material-icons-round">download</span> Export</button>
  `;
  footer.querySelector('.import-btn').addEventListener('click', importLabSets);
  footer.querySelector('.export-btn').addEventListener('click', exportLabSets);
  container.appendChild(footer);
}

async function renderLabSetForm(existing) {
  labSetEditId = existing ? existing.id : null;
  pendingCodes = existing ? [...existing.codes] : [];

  const container = document.getElementById('tab-labs');
  container.innerHTML = '';

  const form = document.createElement('div');
  form.className = 'form-section';
  form.innerHTML = `
    <div class="form-title">${existing ? 'Edit' : 'New'} Lab Set</div>
    <div class="form-group">
      <label>Name</label>
      <input id="ls-name" placeholder="e.g. Lipid Profile" value="${existing ? escHtml(existing.name) : ''}">
    </div>
    <div class="form-group">
      <label>Search and add lab codes</label>
      <input id="ls-code-search" placeholder="Type code or name (e.g. Lipid, L0120)…">
      <div id="ls-search-results" class="service-search-results" style="display:none"></div>
    </div>
    <div class="form-group">
      <label>Selected codes</label>
      <div id="ls-codes"></div>
    </div>
  `;
  container.appendChild(form);

  renderCodeChips();

  // Search in services.json
  const searchInput = document.getElementById('ls-code-search');
  const resultsEl = document.getElementById('ls-search-results');

  if (!servicesDb) {
    const resp = await fetch(chrome.runtime.getURL('services.json'));
    servicesDb = await resp.json();
  }

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (q.length < 2) { resultsEl.style.display = 'none'; return; }
    const matches = servicesDb.filter(s =>
      s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    ).slice(0, 20);
    if (matches.length === 0) { resultsEl.style.display = 'none'; return; }
    resultsEl.style.display = '';
    resultsEl.innerHTML = '';
    matches.forEach(s => {
      const row = document.createElement('div');
      row.className = 'service-result';
      row.innerHTML = `<span><span class="code">${escHtml(s.code)}</span>${escHtml(s.name)}</span>
                       <span style="color:#94a3b8;font-size:10px">+ Add</span>`;
      row.addEventListener('click', () => {
        if (!pendingCodes.includes(s.code)) { pendingCodes.push(s.code); renderCodeChips(); }
        searchInput.value = '';
        resultsEl.style.display = 'none';
      });
      resultsEl.appendChild(row);
    });
  });

  const actions = document.createElement('div');
  actions.className = 'form-actions';
  actions.innerHTML = `
    <button class="btn-secondary cancel-btn">Cancel</button>
    <button class="btn-primary btn-save save-btn"><span class="material-icons-round">save</span> Save</button>
  `;
  actions.querySelector('.cancel-btn').addEventListener('click', renderLabSetsList);
  actions.querySelector('.save-btn').addEventListener('click', saveLabSet);
  container.appendChild(actions);
}

function renderCodeChips() {
  const el = document.getElementById('ls-codes');
  if (!el) return;
  el.innerHTML = '';
  if (pendingCodes.length === 0) {
    el.innerHTML = '<span style="font-size:11px;color:#94a3b8">No codes added yet.</span>';
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'selected-codes';
  pendingCodes.forEach(code => {
    const chip = document.createElement('div');
    chip.className = 'code-chip';
    chip.innerHTML = `${escHtml(code)}<button data-code="${escHtml(code)}">×</button>`;
    chip.querySelector('button').addEventListener('click', () => {
      pendingCodes = pendingCodes.filter(c => c !== code);
      renderCodeChips();
    });
    wrap.appendChild(chip);
  });
  el.appendChild(wrap);
}

async function saveLabSet() {
  const name = document.getElementById('ls-name')?.value.trim();
  if (!name) { alert('Please enter a name.'); return; }
  if (pendingCodes.length === 0) { alert('Add at least one lab code.'); return; }

  if (labSetEditId) {
    const idx = labSets.findIndex(s => s.id === labSetEditId);
    if (idx >= 0) { labSets[idx].name = name; labSets[idx].codes = pendingCodes; }
  } else {
    labSets.push({ id: uuid(), name, codes: pendingCodes, starred: false });
  }
  await setStorage({ labSets });
  renderLabSetsList();
}

async function toggleLabSetStar(id) {
  const set = labSets.find(s => s.id === id);
  if (set) set.starred = !set.starred;
  await setStorage({ labSets });
  renderLabSetsList();
}

async function deleteLabSet(id) {
  if (!confirm('Delete this lab set?')) return;
  labSets = labSets.filter(s => s.id !== id);
  await setStorage({ labSets });
  renderLabSetsList();
}

function exportLabSets() {
  const blob = new Blob([JSON.stringify(labSets, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vinavi-lab-sets.json';
  a.click();
}

function importLabSets() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    try {
      const text = await input.files[0].text();
      const imported = JSON.parse(text);
      if (!Array.isArray(imported)) throw new Error('Not an array');
      const merged = [...labSets];
      imported.forEach(item => {
        if (!item.id || !item.name || !Array.isArray(item.codes)) return;
        if (!merged.find(s => s.id === item.id)) merged.push(item);
      });
      labSets = merged;
      await setStorage({ labSets });
      renderLabSetsList();
    } catch (e) { alert('Invalid JSON file.'); }
  });
  input.click();
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Init ───────────────────────────────────────────────────────────────────────
initLabSetsTab();
// Rx Templates tab init added in Task 11
```

- [ ] **Step 4: Reload extension, click toolbar icon**

Expected: popup opens with Lab Sets tab. Default sets are listed. Creating a new set shows the form with code search from services.json. Star/edit/delete work. Import/export work.

- [ ] **Step 5: Commit**

```bash
git add popup.html popup.js popup.css
git commit -m "feat: popup — Lab Sets tab with create/edit/delete/star/import/export"
```

---

## Task 11: Popup — Rx Templates Tab (popup.js)

**Files:**
- Modify: `popup.js` — add Rx Templates tab logic

- [ ] **Step 1: Add Rx Templates tab logic to popup.js**

Append to the bottom of `popup.js`:

```javascript
// ── Rx Templates tab ───────────────────────────────────────────────────────────
let rxTemplates = [];
let rxEditId = null;
let pendingMeds = []; // { medicineObj, instructions, quantity }

async function initRxTemplatesTab() {
  const data = await getStorage('rxTemplates');
  rxTemplates = data.rxTemplates || [];
  renderRxTemplatesList();
}

function renderRxTemplatesList() {
  const container = document.getElementById('tab-rx');
  container.innerHTML = '';

  const row = document.createElement('div');
  row.className = 'search-row';
  const input = document.createElement('input');
  input.placeholder = 'Search templates…';
  const newBtn = document.createElement('button');
  newBtn.className = 'btn-primary';
  newBtn.innerHTML = '<span class="material-icons-round">add</span> New';
  newBtn.addEventListener('click', () => renderRxTemplateForm(null));
  row.appendChild(input);
  row.appendChild(newBtn);
  container.appendChild(row);

  const listEl = document.createElement('div');
  container.appendChild(listEl);

  const sorted = [...rxTemplates].sort((a, b) => {
    if (a.starred && !b.starred) return -1;
    if (!a.starred && b.starred) return 1;
    return a.name.localeCompare(b.name);
  });

  function render(query) {
    listEl.innerHTML = '';
    const filtered = query ? sorted.filter(t => t.name.toLowerCase().includes(query.toLowerCase())) : sorted;
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">No templates yet. Click New to create one.</div>';
      return;
    }
    filtered.forEach(tpl => {
      const medNames = tpl.medicines.map(m => {
        const a = m.medicineObj?.attributes;
        return a ? `${a.name}${a.strength ? ' ' + a.strength : ''}` : '?';
      }).join(', ');

      const itemRow = document.createElement('div');
      itemRow.className = 'item-row';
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
          <button class="icon-btn edit-btn" data-id="${tpl.id}" title="Edit">
            <span class="material-icons-round">edit</span>
          </button>
          <button class="icon-btn delete delete-btn" data-id="${tpl.id}" title="Delete">
            <span class="material-icons-round">delete</span>
          </button>
        </div>
      `;
      itemRow.querySelector('.star-btn').addEventListener('click', () => toggleRxStar(tpl.id));
      itemRow.querySelector('.edit-btn').addEventListener('click', () => renderRxTemplateForm(tpl));
      itemRow.querySelector('.delete-btn').addEventListener('click', () => deleteRxTemplate(tpl.id));
      listEl.appendChild(itemRow);
    });
  }

  render('');
  input.addEventListener('input', () => render(input.value.trim()));
}

function renderRxTemplateForm(existing) {
  rxEditId = existing ? existing.id : null;
  pendingMeds = existing ? existing.medicines.map(m => ({ ...m })) : [];

  const container = document.getElementById('tab-rx');
  container.innerHTML = '';

  const form = document.createElement('div');
  form.className = 'form-section';
  form.innerHTML = `
    <div class="form-title">${existing ? 'Edit' : 'New'} Rx Template</div>
    <div class="form-group">
      <label>Template name</label>
      <input id="rx-name" placeholder="e.g. HTN Routine" value="${existing ? escHtml(existing.name) : ''}">
    </div>
    <div class="form-group">
      <label>Search and add medicines</label>
      <input id="rx-med-search" placeholder="Type medicine name (e.g. Amlodipine)…">
      <div id="rx-med-results" class="service-search-results" style="display:none"></div>
    </div>
    <div class="form-group">
      <label>Medicines in template</label>
      <div id="rx-med-list"></div>
    </div>
  `;
  container.appendChild(form);

  renderPendingMeds();

  // Medicine search via API — requires a Vinavi tab to be open for $http access.
  // We fetch directly using the auth cookies from the browser session.
  const medSearchInput = document.getElementById('rx-med-search');
  const medResultsEl = document.getElementById('rx-med-results');
  let searchTimer;

  medSearchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = medSearchInput.value.trim();
    if (q.length < 2) { medResultsEl.style.display = 'none'; return; }
    searchTimer = setTimeout(() => searchMedicines(q, medResultsEl), 300);
  });

  const actions = document.createElement('div');
  actions.className = 'form-actions';
  actions.innerHTML = `
    <button class="btn-secondary cancel-btn">Cancel</button>
    <button class="btn-primary btn-save save-btn"><span class="material-icons-round">save</span> Save</button>
  `;
  actions.querySelector('.cancel-btn').addEventListener('click', renderRxTemplatesList);
  actions.querySelector('.save-btn').addEventListener('click', saveRxTemplate);
  container.appendChild(actions);
}

async function searchMedicines(query, resultsEl) {
  try {
    // The popup runs in the extension context, not the page context.
    // We fetch the prescribable medicines API using the browser's stored cookies
    // (the user must be logged in to Vinavi).
    const url = `https://api.aasandha.mv/api/medicines/prescribable?filter[query]=${encodeURIComponent(query)}&filter[is_active]=true&page[size]=20`;
    const resp = await fetch(url, { credentials: 'include' });
    const data = await resp.json();
    const medicines = data.data || [];

    if (medicines.length === 0) { resultsEl.style.display = 'none'; return; }
    resultsEl.style.display = '';
    resultsEl.innerHTML = '';
    medicines.forEach(med => {
      const a = med.attributes || {};
      const label = `${a.name || ''}${a.strength ? ' ' + a.strength : ''}${a.preparation ? ' ' + a.preparation : ''}`;
      const row = document.createElement('div');
      row.className = 'service-result';
      row.innerHTML = `<span>${escHtml(label)}</span><span style="color:#94a3b8;font-size:10px">+ Add</span>`;
      row.addEventListener('click', () => {
        pendingMeds.push({ medicineObj: med, instructions: '', quantity: 1 });
        renderPendingMeds();
        document.getElementById('rx-med-search').value = '';
        resultsEl.style.display = 'none';
      });
      resultsEl.appendChild(row);
    });
  } catch (e) {
    resultsEl.innerHTML = '<div style="padding:8px;font-size:11px;color:#94a3b8">Could not reach API. Ensure you are logged in to Vinavi.</div>';
    resultsEl.style.display = '';
  }
}

function renderPendingMeds() {
  const el = document.getElementById('rx-med-list');
  if (!el) return;
  el.innerHTML = '';
  if (pendingMeds.length === 0) {
    el.innerHTML = '<span style="font-size:11px;color:#94a3b8">No medicines added yet.</span>';
    return;
  }
  pendingMeds.forEach((med, idx) => {
    const a = med.medicineObj?.attributes || {};
    const name = `${a.name || '?'}${a.strength ? ' ' + a.strength : ''}`;
    const item = document.createElement('div');
    item.className = 'med-item';
    item.innerHTML = `
      <div class="med-item-body">
        <div class="med-item-name">${escHtml(name)}</div>
        <div class="med-item-fields">
          <input type="number" min="1" max="999" placeholder="Qty" value="${med.quantity}">
          <input type="text" placeholder="Instructions" value="${escHtml(med.instructions)}">
        </div>
      </div>
      <button class="icon-btn delete" title="Remove" style="margin-top:2px">
        <span class="material-icons-round">close</span>
      </button>
    `;
    item.querySelector('input[type="number"]').addEventListener('change', e => {
      pendingMeds[idx].quantity = parseInt(e.target.value) || 1;
    });
    item.querySelector('input[type="text"]').addEventListener('change', e => {
      pendingMeds[idx].instructions = e.target.value;
    });
    item.querySelector('.delete').addEventListener('click', () => {
      pendingMeds.splice(idx, 1);
      renderPendingMeds();
    });
    el.appendChild(item);
  });
}

async function saveRxTemplate() {
  const name = document.getElementById('rx-name')?.value.trim();
  if (!name) { alert('Please enter a template name.'); return; }
  if (pendingMeds.length === 0) { alert('Add at least one medicine.'); return; }

  const tpl = { id: rxEditId || uuid(), name, starred: false, medicines: pendingMeds };

  if (rxEditId) {
    const idx = rxTemplates.findIndex(t => t.id === rxEditId);
    if (idx >= 0) { tpl.starred = rxTemplates[idx].starred; rxTemplates[idx] = tpl; }
  } else {
    rxTemplates.push(tpl);
  }

  await setStorage({ rxTemplates });
  renderRxTemplatesList();
}

async function toggleRxStar(id) {
  const tpl = rxTemplates.find(t => t.id === id);
  if (tpl) tpl.starred = !tpl.starred;
  await setStorage({ rxTemplates });
  renderRxTemplatesList();
}

async function deleteRxTemplate(id) {
  if (!confirm('Delete this template?')) return;
  rxTemplates = rxTemplates.filter(t => t.id !== id);
  await setStorage({ rxTemplates });
  renderRxTemplatesList();
}

// Init Rx tab when tab is clicked (lazy)
document.querySelector('[data-tab="rx"]').addEventListener('click', () => {
  if (rxTemplates.length === 0 && document.getElementById('tab-rx').innerHTML === '') initRxTemplatesTab();
});
```

- [ ] **Step 2: Reload extension, open popup, click Rx Templates tab**

Expected: empty state with New button. Click New → form appears with name field and medicine search. Type a medicine name (e.g. "Paracetamol") — results appear from the API. Add a medicine, set qty and instructions, save. Template appears in the list.

> **Note on API access from popup:** The popup fetches `api.aasandha.mv` directly using browser cookies. If this returns 401/403, the API base URL may differ — check the Network tab in a Vinavi session to find the correct API host and update the `url` in `searchMedicines`.

- [ ] **Step 3: Commit**

```bash
git add popup.js
git commit -m "feat: popup — Rx Templates tab with manual medicine builder"
```

---

## Task 12: Polish + Final Verification

**Files:**
- Modify: `manifest.json` — bump version, verify all files listed
- Smoke-test all features end-to-end

- [ ] **Step 1: Verify defaults.json seeds correctly**

Clear storage, reload extension, open a Vinavi tab, open popup. Expected: 10 default lab sets appear (LFT, Renal, Lipid, Thyroid, Diabetes, Electrolytes, Inflammatory, Coagulation, Iron Studies, Cardiac Markers).

- [ ] **Step 2: Test Labs flow end-to-end**

1. Navigate to an episode page
2. Click SERVICE button to open Add Services dialog
3. Click FAB → Labs panel appears
4. Click Apply on Lipid Profile
5. Expected: 5 services injected into the dialog list. Status shows count.

- [ ] **Step 3: Test Rx Reorder flow end-to-end**

1. Navigate to a chronic patient's episode page
2. Click PRESCRIPTION button
3. Click FAB → Rx panel → Reorder Past tab
4. Click Reorder on a past prescription
5. Expected: medicines injected into prescription dialog. Panel closes after 1.5s.

- [ ] **Step 4: Test Rx Templates flow end-to-end**

1. Create a template in the popup (2 medicines with instructions)
2. Navigate to an episode, open Prescription dialog
3. Click FAB → Rx → Templates
4. Click Apply
5. Expected: both medicines appear in prescription dialog with correct instructions.

- [ ] **Step 5: Test History flow end-to-end**

1. Navigate to any episode page
2. Click FAB → click History button in footer
3. Expected: overlay opens, episode list loads on left
4. Click any episode row
5. Expected: right pane shows Diagnosis → Complaints → Examination → Advice → Prescriptions
6. Type doctor name in filter — list narrows
7. Click X — overlay closes

- [ ] **Step 6: Test SPA navigation**

1. Navigate from an episode page to the dashboard (click ≡ → Dashboard)
2. Expected: FAB disappears
3. Navigate back to any episode page
4. Expected: FAB reappears

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat: Vinavi Unified Extension v1.0.0 — lab sets, Rx templates, Rx reorder, patient history"
```
