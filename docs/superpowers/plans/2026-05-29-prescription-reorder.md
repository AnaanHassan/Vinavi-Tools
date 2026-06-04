# Prescription Reorder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone Chrome extension that fetches a chronic patient's past prescriptions from the Vinavi portal API, lets the doctor select individual medicines from a past prescription (with instructions and quantities pre-filled), and injects the selected medicines into the current episode's PRESCRIPTION dialog.

**Architecture:** Two-world MV3 content script pattern identical to Vinavi Rx Templates. `content_main.js` runs in `world: "MAIN"` for AngularJS access; `content_storage.js` runs in isolated world as a chrome.storage bridge (minimal — no persistent storage needed). All UI and logic is in `content_main.js`. A floating blue button (`↺ Reorder Rx`) appears on episode pages; clicking it opens a 340px side panel. Panel has two states: history view (list of past prescriptions) and selection view (medicine checklist).

**Tech Stack:** Chrome Extension MV3, vanilla JS, AngularJS interop via `window.angular`, JSON:API (Vinavi portal `/api/prescriptions`)

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `/Users/anaan/Downloads/vinavi-rx-reorder/manifest.json` | Create | MV3 config, two content scripts, vinavi.aasandha.mv match |
| `/Users/anaan/Downloads/vinavi-rx-reorder/content_storage.js` | Create | Isolated world chrome.storage bridge (minimal) |
| `/Users/anaan/Downloads/vinavi-rx-reorder/content_main.js` | Create | All UI, API fetch, AngularJS injection logic |
| `/Users/anaan/Downloads/vinavi-rx-reorder/icons/` | Create | Copy icons from vinavi-rx-templates |

---

## Task 1: Discover the Prescriptions API

**This is a manual step — no code to write.** The prescriptions API endpoint and response shape must be confirmed before building the fetch logic.

**Files:** None

- [ ] **Step 1: Open Chrome DevTools on a patient episode page**

  Navigate to a patient episode page on `https://vinavi.aasandha.mv` — ideally a patient with at least 2–3 past prescriptions. Open DevTools → Network tab → filter by "prescriptions".

- [ ] **Step 2: Trigger a page load or navigate to the patient view**

  Reload the episode page or navigate to `/#/patients/:id`. Watch for any network calls that contain "prescriptions" in the URL.

- [ ] **Step 3: Also check the patient cases/consultations page**

  Navigate to `/#/patients/:id` (the patient's main page). Check the Network tab for prescription-related calls when switching between tabs (CONSULTATIONS, CASES, etc.).

- [ ] **Step 4: Try fetching the endpoint manually in the DevTools console**

  Paste this in the DevTools console on the Vinavi page to test the most likely endpoint:
  ```javascript
  // Replace 12345 with a real patient ID (visible in the URL)
  const $http = angular.element(document.body).injector().get('$http');
  $http.get('/api/prescriptions', {
    params: {
      'filter[patient_id]': '12345',
      'include': 'prescription-items,prescription-items.medicine',
      'page[size]': 10,
      'sort': '-created_at',
    }
  }).then(r => console.log(JSON.stringify(r.data, null, 2)));
  ```

  If `data` is an empty array, try these alternatives until one returns results:
  ```javascript
  // Alternative 1: no include
  $http.get('/api/prescriptions', { params: { 'filter[patient_id]': '12345', 'page[size]': 10 } })
    .then(r => console.log(JSON.stringify(r.data, null, 2)));

  // Alternative 2: episode-scoped
  $http.get('/api/episodes/EPISODE_ID/prescriptions', { params: { 'include': 'prescription-items' } })
    .then(r => console.log(JSON.stringify(r.data, null, 2)));

  // Alternative 3: top-level with episode include
  $http.get('/api/prescriptions', {
    params: { 'filter[patient_id]': '12345', 'include': 'episode,prescription-items', 'page[size]': 10 }
  }).then(r => console.log(JSON.stringify(r.data, null, 2)));
  ```

- [ ] **Step 5: Record the confirmed shape**

  Note down:
  1. The working endpoint URL and params
  2. The attribute name for prescription code (e.g. `attributes.code` → `"PR/0331008/2026/0002"`)
  3. The attribute name for the date (e.g. `attributes.created_at`)
  4. How the episode ID is accessible (e.g. `relationships.episode.data.id`)
  5. How prescription items are included (inline in `relationships` + `included`, or nested in `attributes`)
  6. In each prescription item: the attribute name for instructions, quantity, and the medicine relationship

  **Expected shape (adapt `parsePrescriptionHistory()` in Task 4 if your API differs):**
  ```json
  {
    "data": [
      {
        "type": "prescriptions",
        "id": "42",
        "attributes": { "code": "PR/0331008/2026/0002", "created_at": "2026-03-15T10:30:00Z" },
        "relationships": {
          "episode": { "data": { "type": "episodes", "id": "789" } },
          "prescription-items": { "data": [{ "type": "prescription-items", "id": "101" }] }
        }
      }
    ],
    "included": [
      {
        "type": "prescription-items",
        "id": "101",
        "attributes": { "instructions": "Take 1 tablet twice daily", "quantity": 30 },
        "relationships": {
          "medicine": { "data": { "type": "medicines", "id": "6585" } }
        }
      },
      {
        "type": "medicines",
        "id": "6585",
        "attributes": { "name": "Paracetamol", "strength": "500mg", "preparation": "Tablet" }
      }
    ]
  }
  ```

---

## Task 2: Scaffold the Extension

**Files:**
- Create: `/Users/anaan/Downloads/vinavi-rx-reorder/manifest.json`
- Create: `/Users/anaan/Downloads/vinavi-rx-reorder/content_storage.js`
- Create: `/Users/anaan/Downloads/vinavi-rx-reorder/icons/` (copy from templates)

- [ ] **Step 1: Create the extension directory and copy icons**

  ```bash
  mkdir -p /Users/anaan/Downloads/vinavi-rx-reorder/icons
  cp /Users/anaan/Downloads/vinavi-rx-templates/icons/*.png /Users/anaan/Downloads/vinavi-rx-reorder/icons/
  ```

- [ ] **Step 2: Create `manifest.json`**

  Create `/Users/anaan/Downloads/vinavi-rx-reorder/manifest.json`:
  ```json
  {
    "manifest_version": 3,
    "name": "Vinavi Rx Reorder",
    "version": "1.0.0",
    "description": "Reorder past prescriptions for chronic patients on vinavi.aasandha.mv",
    "permissions": ["storage"],
    "action": {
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
        "js": ["content_storage.js"],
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

- [ ] **Step 3: Create `content_storage.js`**

  Create `/Users/anaan/Downloads/vinavi-rx-reorder/content_storage.js`:
  ```javascript
  // Isolated world — chrome.storage bridge (reserved for future use)
  // No persistent storage is needed for this extension currently.
  ```

- [ ] **Step 4: Load the extension in Chrome**

  1. Open `chrome://extensions`
  2. Enable "Developer mode" (top right)
  3. Click "Load unpacked" → select `/Users/anaan/Downloads/vinavi-rx-reorder/`
  4. Confirm the extension appears with no errors

---

## Task 3: Floating Button + Navigation Detection

**Files:**
- Create: `/Users/anaan/Downloads/vinavi-rx-reorder/content_main.js`

- [ ] **Step 1: Create `content_main.js` with button + navigation detection**

  Create `/Users/anaan/Downloads/vinavi-rx-reorder/content_main.js` with the full content below. This is the complete file — subsequent tasks will add to it.

  ```javascript
  (function () {
    'use strict';

    // ── State ────────────────────────────────────────────────────────────────
    let panelVisible = false;
    let panelState = 'history'; // 'history' | 'selection'
    let rxHistory = [];
    let selectedRx = null;

    // ── URL helpers ──────────────────────────────────────────────────────────
    function isEpisodePage() {
      return /\/#\/patients\/\d+\/episodes\/\d+/.test(location.href);
    }

    function getPatientId() {
      const m = location.href.match(/\/#\/patients\/(\d+)\/episodes\/\d+/);
      return m ? m[1] : null;
    }

    // ── AngularJS helpers ────────────────────────────────────────────────────
    function getDialog() {
      return document.querySelector('md-dialog');
    }

    function getDialogScope() {
      const d = getDialog();
      if (!d) return null;
      try { return angular.element(d).scope(); } catch (e) { return null; }
    }

    function isPrescriptionDialog() {
      const scope = getDialogScope();
      return !!(scope && scope.ctrl && Array.isArray(scope.ctrl.prescriptionItems));
    }

    function getAngularHttp() {
      try { return angular.element(document.body).injector().get('$http'); } catch (e) { return null; }
    }

    function escHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ── Floating button ──────────────────────────────────────────────────────
    function injectButton() {
      if (document.getElementById('vrr-fab')) return;
      const btn = document.createElement('button');
      btn.id = 'vrr-fab';
      btn.title = 'Reorder Rx';
      btn.textContent = '↺ Reorder Rx';
      btn.style.cssText = `
        position: fixed; bottom: 136px; right: 24px; z-index: 9999;
        background: #1565c0; color: #fff; border: none; border-radius: 24px;
        padding: 10px 18px; font-size: 14px; font-weight: 600; cursor: pointer;
        box-shadow: 0 4px 12px rgba(21,101,192,0.4);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        transition: background 0.15s, box-shadow 0.15s;
      `;
      btn.addEventListener('mouseenter', () => {
        btn.style.background = '#0d47a1';
        btn.style.boxShadow = '0 6px 16px rgba(21,101,192,0.5)';
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.background = '#1565c0';
        btn.style.boxShadow = '0 4px 12px rgba(21,101,192,0.4)';
      });
      btn.addEventListener('click', togglePanel);
      document.body.appendChild(btn);
    }

    function removeButton() {
      const btn = document.getElementById('vrr-fab');
      if (btn) btn.remove();
      closePanel();
    }

    // ── Panel toggle ─────────────────────────────────────────────────────────
    function togglePanel() {
      panelVisible = !panelVisible;
      if (panelVisible) {
        panelState = 'history';
        selectedRx = null;
        renderPanel();
      } else {
        closePanel();
      }
    }

    function closePanel() {
      panelVisible = false;
      const panel = document.getElementById('vrr-panel');
      if (panel) panel.remove();
    }

    // ── Panel scaffold (stub — filled in Task 4) ─────────────────────────────
    function renderPanel() {
      let panel = document.getElementById('vrr-panel');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'vrr-panel';
        panel.style.cssText = `
          position: fixed; bottom: 192px; right: 24px; z-index: 9999;
          background: #fff; border-radius: 8px;
          box-shadow: 0 8px 28px rgba(0,0,0,0.18);
          width: 340px; max-height: 500px; overflow-y: auto;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
        `;
        document.body.appendChild(panel);
      }
      panel.innerHTML = '<div style="padding:16px;color:#999;font-size:12px;">Panel — coming in Task 4</div>';
    }

    // ── Navigation detection ─────────────────────────────────────────────────
    let lastHref = location.href;

    function onNavigate() {
      const href = location.href;
      if (href === lastHref) return;
      lastHref = href;
      if (isEpisodePage()) {
        setTimeout(injectButton, 600);
      } else {
        removeButton();
      }
    }

    const observer = new MutationObserver(onNavigate);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', onNavigate);

    if (isEpisodePage()) setTimeout(injectButton, 800);

    document.addEventListener('click', e => {
      if (!panelVisible) return;
      const panel = document.getElementById('vrr-panel');
      const fab = document.getElementById('vrr-fab');
      if (panel && !panel.contains(e.target) && fab && !fab.contains(e.target)) {
        closePanel();
      }
    });
  })();
  ```

- [ ] **Step 2: Reload the extension and verify**

  1. Go to `chrome://extensions` → click the reload icon on Vinavi Rx Reorder
  2. Navigate to any episode page on `vinavi.aasandha.mv` (`/#/patients/:id/episodes/:id`)
  3. Confirm the blue `↺ Reorder Rx` button appears bottom-right
  4. Click it — a stub panel appears saying "Panel — coming in Task 4"
  5. Navigate to a non-episode page (e.g. `/#/dashboard`) — button disappears
  6. Navigate back to an episode page — button reappears

---

## Task 4: History View — API Fetch + Prescription List

**Files:**
- Modify: `/Users/anaan/Downloads/vinavi-rx-reorder/content_main.js`

Replace the entire `content_main.js` with the version below. This adds: `fetchPrescriptionHistory()`, `parsePrescriptionHistory()`, and full history view rendering (loading / error / list states).

**Important:** In `fetchPrescriptionHistory()`, update the endpoint and params to match what you confirmed in Task 1. The parse function is written for the expected JSON:API shape — adapt field names if your API differs.

- [ ] **Step 1: Replace `content_main.js` with the full version including history view**

  ```javascript
  (function () {
    'use strict';

    // ── State ────────────────────────────────────────────────────────────────
    let panelVisible = false;
    let panelState = 'history'; // 'history' | 'selection'
    let rxHistory = [];
    let selectedRx = null;

    // ── URL helpers ──────────────────────────────────────────────────────────
    function isEpisodePage() {
      return /\/#\/patients\/\d+\/episodes\/\d+/.test(location.href);
    }

    function getPatientId() {
      const m = location.href.match(/\/#\/patients\/(\d+)\/episodes\/\d+/);
      return m ? m[1] : null;
    }

    // ── AngularJS helpers ────────────────────────────────────────────────────
    function getDialog() {
      return document.querySelector('md-dialog');
    }

    function getDialogScope() {
      const d = getDialog();
      if (!d) return null;
      try { return angular.element(d).scope(); } catch (e) { return null; }
    }

    function isPrescriptionDialog() {
      const scope = getDialogScope();
      return !!(scope && scope.ctrl && Array.isArray(scope.ctrl.prescriptionItems));
    }

    function getAngularHttp() {
      try { return angular.element(document.body).injector().get('$http'); } catch (e) { return null; }
    }

    function escHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ── UI helpers ───────────────────────────────────────────────────────────
    function makeHeader(title, onClose, onBack) {
      const header = document.createElement('div');
      header.style.cssText = `
        background: #1565c0; color: #fff; padding: 10px 14px;
        border-radius: 8px 8px 0 0; font-weight: 600; font-size: 13px;
        display: flex; align-items: center; gap: 6px;
        position: sticky; top: 0;
      `;
      if (onBack) {
        const backBtn = document.createElement('button');
        backBtn.textContent = '←';
        backBtn.style.cssText = 'background:none;border:none;color:#fff;font-size:16px;cursor:pointer;padding:0;line-height:1;flex-shrink:0;';
        backBtn.addEventListener('click', onBack);
        header.appendChild(backBtn);
      }
      const titleEl = document.createElement('span');
      titleEl.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      titleEl.textContent = title;
      header.appendChild(titleEl);
      if (onClose) {
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '×';
        closeBtn.style.cssText = 'background:none;border:none;color:#fff;font-size:20px;cursor:pointer;line-height:1;padding:0;flex-shrink:0;';
        closeBtn.addEventListener('click', onClose);
        header.appendChild(closeBtn);
      }
      return header;
    }

    function makeBanner(type, text) {
      const c = type === 'warn'
        ? { bg: '#fff8e1', border: '#ffe0b2', color: '#bf360c' }
        : { bg: '#ffebee', border: '#ffcdd2', color: '#c62828' };
      const banner = document.createElement('div');
      banner.style.cssText = `padding:8px 14px;background:${c.bg};border-bottom:1px solid ${c.border};font-size:12px;color:${c.color};line-height:1.5;`;
      banner.textContent = text;
      return banner;
    }

    // ── API ──────────────────────────────────────────────────────────────────
    async function fetchPrescriptionHistory(patientId) {
      const $http = getAngularHttp();
      if (!$http) throw new Error('AngularJS $http not available.');

      // UPDATE this endpoint + params based on Task 1 discovery if different
      const resp = await $http.get('/api/prescriptions', {
        params: {
          'filter[patient_id]': patientId,
          'include': 'prescription-items,prescription-items.medicine',
          'page[size]': 50,
          'sort': '-created_at',
        },
      });
      return parsePrescriptionHistory(resp.data);
    }

    function parsePrescriptionHistory(payload) {
      const data = (payload && payload.data) || [];
      const included = (payload && payload.included) || [];

      // Index included resources for O(1) lookup
      const includedMap = {};
      included.forEach(r => { includedMap[`${r.type}:${r.id}`] = r; });

      return data.map(rx => {
        const attrs = rx.attributes || {};
        const episodeRel = rx.relationships && rx.relationships.episode;
        const episodeId = episodeRel && episodeRel.data && episodeRel.data.id;

        const itemsRel = rx.relationships && rx.relationships['prescription-items'];
        const itemRefs = (itemsRel && itemsRel.data) || [];

        const medicines = itemRefs.map(ref => {
          const item = includedMap[`prescription-items:${ref.id}`];
          if (!item) return null;
          const itemAttrs = item.attributes || {};

          const medRel = item.relationships && item.relationships.medicine;
          const medId = medRel && medRel.data && medRel.data.id;
          const med = medId ? includedMap[`medicines:${medId}`] : null;
          const medAttrs = med ? (med.attributes || {}) : {};

          return {
            name: medAttrs.name || itemAttrs.medicine_name || itemAttrs.name || '?',
            strength: medAttrs.strength || null,
            preparation: medAttrs.preparation || null,
            instructions: itemAttrs.instructions || '',
            quantity: typeof itemAttrs.quantity === 'number' ? itemAttrs.quantity : 1,
            medicineId: medId ? String(medId) : null,
          };
        }).filter(Boolean);

        return {
          id: rx.id,
          code: attrs.code || `Rx ${rx.id}`,
          date: attrs.created_at || null,
          episodeId: episodeId ? String(episodeId) : null,
          medicines,
        };
      });
    }

    // ── History view ─────────────────────────────────────────────────────────
    function renderHistoryView(panel) {
      panel.appendChild(makeHeader('↺ Reorder Rx', closePanel));
      const content = document.createElement('div');
      panel.appendChild(content);

      content.innerHTML = '<div style="padding:24px;text-align:center;color:#999;font-size:12px;">Loading prescription history…</div>';

      const patientId = getPatientId();
      if (!patientId) {
        content.innerHTML = '<div style="padding:16px;color:#c62828;font-size:12px;">Could not read patient ID from URL.</div>';
        return;
      }

      fetchPrescriptionHistory(patientId)
        .then(history => {
          rxHistory = history;
          renderHistoryList(content, history, patientId);
        })
        .catch(err => renderHistoryError(content, err.message || 'Failed to load prescription history.'));
    }

    function renderHistoryError(content, message) {
      content.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.style.cssText = 'padding:16px;';
      const msg = document.createElement('div');
      msg.style.cssText = 'color:#c62828;font-size:12px;margin-bottom:10px;line-height:1.5;';
      msg.textContent = message;
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.style.cssText = 'border:none;border-radius:4px;padding:5px 14px;background:#1565c0;color:#fff;font-size:12px;cursor:pointer;font-weight:600;';
      retry.addEventListener('click', () => {
        content.innerHTML = '<div style="padding:24px;text-align:center;color:#999;font-size:12px;">Loading…</div>';
        const pid = getPatientId();
        fetchPrescriptionHistory(pid)
          .then(history => { rxHistory = history; renderHistoryList(content, history, pid); })
          .catch(err2 => renderHistoryError(content, err2.message || 'Failed to load.'));
      });
      wrap.appendChild(msg);
      wrap.appendChild(retry);
      content.appendChild(wrap);
    }

    function renderHistoryList(content, history, patientId) {
      content.innerHTML = '';
      if (history.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:24px 16px;text-align:center;color:#999;font-size:12px;line-height:1.7;';
        empty.textContent = 'No past prescriptions found for this patient.';
        content.appendChild(empty);
        return;
      }

      history.forEach(rx => {
        const row = document.createElement('div');
        row.style.cssText = 'padding:10px 14px;border-bottom:1px solid #f0f0f0;';

        const dateStr = rx.date ? new Date(rx.date).toLocaleDateString() : '—';
        const preview = rx.medicines.slice(0, 3).map(m => escHtml(m.name)).join(', ')
          + (rx.medicines.length > 3 ? ` +${rx.medicines.length - 3} more` : '');

        const info = document.createElement('div');
        info.innerHTML = `
          <div style="font-weight:600;color:#0d47a1;">${escHtml(rx.code)}</div>
          <div style="font-size:11px;color:#888;margin-top:2px;">${escHtml(dateStr)} · ${rx.medicines.length} medicine${rx.medicines.length !== 1 ? 's' : ''}</div>
          <div style="font-size:11px;color:#666;margin-top:3px;">${preview || '<em style="color:#bbb">No medicines recorded</em>'}</div>
        `;
        row.appendChild(info);

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;align-items:center;margin-top:8px;gap:8px;';

        if (rx.episodeId) {
          const navLink = document.createElement('a');
          navLink.textContent = '→ View episode';
          navLink.href = `/#/patients/${patientId}/episodes/${rx.episodeId}`;
          navLink.style.cssText = 'font-size:11px;color:#1565c0;text-decoration:none;';
          navLink.addEventListener('mouseenter', () => { navLink.style.textDecoration = 'underline'; });
          navLink.addEventListener('mouseleave', () => { navLink.style.textDecoration = 'none'; });
          actions.appendChild(navLink);
        }

        const spacer = document.createElement('div');
        spacer.style.flex = '1';
        actions.appendChild(spacer);

        const reorderBtn = document.createElement('button');
        reorderBtn.textContent = 'Reorder';
        reorderBtn.disabled = rx.medicines.length === 0;
        reorderBtn.style.cssText = `
          border:none;border-radius:4px;padding:4px 12px;
          background:${rx.medicines.length > 0 ? '#1565c0' : '#ccc'};
          color:#fff;font-size:11px;font-weight:600;
          cursor:${rx.medicines.length > 0 ? 'pointer' : 'default'};
        `;
        reorderBtn.addEventListener('click', () => {
          selectedRx = rx;
          panelState = 'selection';
          renderPanel();
        });
        actions.appendChild(reorderBtn);
        row.appendChild(actions);
        content.appendChild(row);
      });
    }

    // ── Selection view (stub — filled in Task 5) ─────────────────────────────
    function renderSelectionView(panel) {
      const rx = selectedRx;
      const dateStr = rx.date ? new Date(rx.date).toLocaleDateString() : '—';
      panel.appendChild(makeHeader(`${rx.code} · ${dateStr}`, null, () => {
        panelState = 'history';
        renderPanel();
      }));
      const stub = document.createElement('div');
      stub.style.cssText = 'padding:16px;color:#999;font-size:12px;';
      stub.textContent = `Selection view — coming in Task 5. ${rx.medicines.length} medicine(s).`;
      panel.appendChild(stub);
    }

    // ── Panel ────────────────────────────────────────────────────────────────
    function renderPanel() {
      let panel = document.getElementById('vrr-panel');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'vrr-panel';
        panel.style.cssText = `
          position: fixed; bottom: 192px; right: 24px; z-index: 9999;
          background: #fff; border-radius: 8px;
          box-shadow: 0 8px 28px rgba(0,0,0,0.18);
          width: 340px; max-height: 500px; overflow-y: auto;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
        `;
        document.body.appendChild(panel);
      }
      panel.innerHTML = '';
      if (panelState === 'selection') {
        renderSelectionView(panel);
      } else {
        renderHistoryView(panel);
      }
    }

    // ── Floating button ──────────────────────────────────────────────────────
    function injectButton() {
      if (document.getElementById('vrr-fab')) return;
      const btn = document.createElement('button');
      btn.id = 'vrr-fab';
      btn.title = 'Reorder Rx';
      btn.textContent = '↺ Reorder Rx';
      btn.style.cssText = `
        position: fixed; bottom: 136px; right: 24px; z-index: 9999;
        background: #1565c0; color: #fff; border: none; border-radius: 24px;
        padding: 10px 18px; font-size: 14px; font-weight: 600; cursor: pointer;
        box-shadow: 0 4px 12px rgba(21,101,192,0.4);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        transition: background 0.15s, box-shadow 0.15s;
      `;
      btn.addEventListener('mouseenter', () => {
        btn.style.background = '#0d47a1';
        btn.style.boxShadow = '0 6px 16px rgba(21,101,192,0.5)';
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.background = '#1565c0';
        btn.style.boxShadow = '0 4px 12px rgba(21,101,192,0.4)';
      });
      btn.addEventListener('click', togglePanel);
      document.body.appendChild(btn);
    }

    function removeButton() {
      const btn = document.getElementById('vrr-fab');
      if (btn) btn.remove();
      closePanel();
    }

    // ── Panel toggle ─────────────────────────────────────────────────────────
    function togglePanel() {
      panelVisible = !panelVisible;
      if (panelVisible) {
        panelState = 'history';
        selectedRx = null;
        renderPanel();
      } else {
        closePanel();
      }
    }

    function closePanel() {
      panelVisible = false;
      const panel = document.getElementById('vrr-panel');
      if (panel) panel.remove();
    }

    // ── Navigation detection ─────────────────────────────────────────────────
    let lastHref = location.href;

    function onNavigate() {
      const href = location.href;
      if (href === lastHref) return;
      lastHref = href;
      if (isEpisodePage()) {
        setTimeout(injectButton, 600);
      } else {
        removeButton();
      }
    }

    const observer = new MutationObserver(onNavigate);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', onNavigate);

    if (isEpisodePage()) setTimeout(injectButton, 800);

    document.addEventListener('click', e => {
      if (!panelVisible) return;
      const panel = document.getElementById('vrr-panel');
      const fab = document.getElementById('vrr-fab');
      if (panel && !panel.contains(e.target) && fab && !fab.contains(e.target)) {
        closePanel();
      }
    });
  })();
  ```

- [ ] **Step 2: Reload extension and verify history view**

  1. Reload extension at `chrome://extensions`
  2. Navigate to an episode page for a patient with existing prescriptions
  3. Click `↺ Reorder Rx` — panel opens, "Loading prescription history…" spinner appears
  4. After load: prescription list appears with code, date, medicine count, preview, `→ View episode` link, `Reorder` button
  5. Clicking `→ View episode` navigates to that old episode in the same tab; the button persists
  6. Navigate back to the new episode — button still appears

  **If the panel shows an error:** open DevTools console, re-run the manual API call from Task 1 Step 4 and compare the shape. Update `fetchPrescriptionHistory()` params and `parsePrescriptionHistory()` field names accordingly, reload and retry.

---

## Task 5: Selection View + Injection Logic

**Files:**
- Modify: `/Users/anaan/Downloads/vinavi-rx-reorder/content_main.js`

Replace **only** the `renderSelectionView` function and add `injectMedicines` and `fetchMedicineObject` functions. Everything else stays the same.

- [ ] **Step 1: Replace `renderSelectionView` with the full implementation**

  Find and replace the stub `renderSelectionView` function (the one that says "coming in Task 5"):

  ```javascript
  function renderSelectionView(panel) {
    const rx = selectedRx;
    const dateStr = rx.date ? new Date(rx.date).toLocaleDateString() : '—';

    panel.appendChild(makeHeader(`${escHtml(rx.code)} · ${dateStr}`, null, () => {
      panelState = 'history';
      renderPanel();
    }));

    // Warnings (non-blocking)
    const isRxOpen = isPrescriptionDialog();
    const scope = isRxOpen ? getDialogScope() : null;
    const hasDiagnosis = !!(scope && scope.ctrl && scope.ctrl.diagnosis && scope.ctrl.diagnosis.length > 0);

    if (!isRxOpen) {
      panel.appendChild(makeBanner('warn', 'Open the PRESCRIPTION dialog first, then click Confirm.'));
    } else if (!hasDiagnosis) {
      panel.appendChild(makeBanner('warn', 'No diagnosis on this episode — add one before confirming.'));
    }

    // Medicine checklist
    const list = document.createElement('div');
    list.style.cssText = 'padding:4px 0;';

    const checkboxes = [];
    rx.medicines.forEach((med, i) => {
      const row = document.createElement('div');
      row.id = `vrr-med-row-${i}`;
      row.style.cssText = 'padding:8px 14px;border-bottom:1px solid #f5f5f5;display:flex;gap:10px;align-items:flex-start;';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.id = `vrr-cb-${i}`;
      cb.style.cssText = 'margin-top:3px;flex-shrink:0;cursor:pointer;accent-color:#1565c0;';
      checkboxes.push(cb);

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;min-width:0;';
      const detail = [med.strength, med.preparation].filter(Boolean).join(' · ');
      info.innerHTML = `
        <label for="vrr-cb-${i}" style="font-weight:500;cursor:pointer;display:block;">${escHtml(med.name)}</label>
        ${detail ? `<div style="font-size:11px;color:#888;">${escHtml(detail)}</div>` : ''}
        <div style="font-size:11px;color:#555;margin-top:2px;">${escHtml(med.instructions || '—')} · Qty: ${med.quantity || 1}</div>
        <div class="vrr-med-status" style="font-size:11px;margin-top:3px;min-height:14px;"></div>
      `;
      row.appendChild(cb);
      row.appendChild(info);
      list.appendChild(row);
    });
    panel.appendChild(list);

    // Footer with Confirm button
    const footer = document.createElement('div');
    footer.style.cssText = 'padding:12px 14px;border-top:1px solid #eee;display:flex;justify-content:flex-end;position:sticky;bottom:0;background:#fff;';

    const confirmBtn = document.createElement('button');
    confirmBtn.textContent = 'Confirm Reorder';
    confirmBtn.style.cssText = `
      border:none;border-radius:4px;padding:7px 18px;
      background:#1565c0;color:#fff;font-size:13px;font-weight:600;cursor:pointer;
    `;

    function updateConfirmState() {
      const anyChecked = checkboxes.some(cb => cb.checked);
      confirmBtn.disabled = !anyChecked;
      confirmBtn.style.opacity = anyChecked ? '1' : '0.45';
      confirmBtn.style.cursor = anyChecked ? 'pointer' : 'default';
    }
    checkboxes.forEach(cb => cb.addEventListener('change', updateConfirmState));
    updateConfirmState();

    confirmBtn.addEventListener('click', async () => {
      const selected = rx.medicines.filter((_, i) => checkboxes[i].checked);
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Injecting…';
      await injectMedicines(selected, panel);
      confirmBtn.textContent = 'Confirm Reorder';
      updateConfirmState();
    });

    footer.appendChild(confirmBtn);
    panel.appendChild(footer);
  }
  ```

- [ ] **Step 2: Add `injectMedicines` function**

  Add this after `renderSelectionView`:

  ```javascript
  async function injectMedicines(medicines, panel) {
    const scope = getDialogScope();
    if (!scope || !scope.ctrl) {
      showPanelError(panel, 'PRESCRIPTION dialog not accessible — open it first.');
      return;
    }
    const ctrl = scope.ctrl;
    const $http = getAngularHttp();
    if (!$http) { showPanelError(panel, 'AngularJS $http not available.'); return; }

    const diagnosisId = ctrl.diagnosis && ctrl.diagnosis[0];
    if (!diagnosisId) {
      showPanelError(panel, 'No diagnosis found — add a diagnosis to this episode first.');
      return;
    }

    const existingIds = new Set(
      (ctrl.prescriptionItems || []).map(i => i.item && String(i.item.id)).filter(Boolean)
    );

    let added = 0;
    let skipped = 0;
    const notFound = [];

    for (let i = 0; i < medicines.length; i++) {
      const med = medicines[i];
      // Find the status div for this medicine's row in the panel
      const globalIdx = selectedRx.medicines.indexOf(med);
      const statusEl = panel.querySelector(`#vrr-med-row-${globalIdx} .vrr-med-status`);

      function setStatus(color, text) {
        if (statusEl) { statusEl.style.color = color; statusEl.textContent = text; }
      }

      setStatus('#777', 'Fetching…');

      if (med.medicineId && existingIds.has(med.medicineId)) {
        setStatus('#888', 'Already present — skipped.');
        skipped++;
        continue;
      }

      const medObj = await fetchMedicineObject($http, med);
      if (!medObj) {
        setStatus('#c62828', 'Not found in medicines catalogue.');
        notFound.push(med.name);
        continue;
      }

      if (existingIds.has(String(medObj.id))) {
        setStatus('#888', 'Already present — skipped.');
        skipped++;
        continue;
      }

      ctrl.formItem = { item: medObj };
      if (typeof ctrl.selectedMedicineChange === 'function') {
        ctrl.selectedMedicineChange(medObj);
      }
      await new Promise(r => setTimeout(r, 60));
      ctrl.formItem.instructions = med.instructions || '';
      ctrl.formItem.quantity = typeof med.quantity === 'number' ? med.quantity : 1;
      ctrl.formItem.diagnosis = diagnosisId;
      if (typeof ctrl.addItem === 'function') {
        ctrl.addItem();
      }
      existingIds.add(String(medObj.id));
      added++;
      setStatus('#2e7d32', '✓ Added.');
    }

    ctrl.formItem = { item: null };
    try { scope.$apply(); } catch (e) {}

    if (notFound.length === 0 && skipped === 0 && added > 0) {
      setTimeout(closePanel, 1500);
    }
  }
  ```

- [ ] **Step 3: Add `fetchMedicineObject` function**

  Add this after `injectMedicines`:

  ```javascript
  async function fetchMedicineObject($http, med) {
    const query = med.name;

    try {
      const resp = await $http.get('/api/medicines/prescribable', {
        params: { 'filter[query]': query, 'filter[is_active]': 'true', 'page[size]': 30 },
      });
      const data = (resp.data && resp.data.data) || [];
      if (data.length > 0) {
        if (med.medicineId) {
          const byId = data.find(m => String(m.id) === med.medicineId);
          if (byId) return byId;
        }
        const byName = data.find(m => m.attributes.name.toLowerCase() === query.toLowerCase());
        return byName || data[0];
      }
    } catch (e) { /* try fallback */ }

    try {
      const resp = await $http.get('/api/medicines', {
        params: { 'filter[query]': query, 'filter[is_active]': 'true', 'page[size]': 30 },
      });
      const data = (resp.data && resp.data.data) || [];
      if (data.length > 0) {
        if (med.medicineId) {
          const byId = data.find(m => String(m.id) === med.medicineId);
          if (byId) return byId;
        }
        const byName = data.find(m => m.attributes.name.toLowerCase() === query.toLowerCase());
        return byName || data[0];
      }
    } catch (e) { /* ignore */ }

    return null;
  }
  ```

- [ ] **Step 4: Add `showPanelError` helper**

  Add this alongside the other UI helpers (`makeHeader`, `makeBanner`):

  ```javascript
  function showPanelError(panel, text) {
    const existing = panel.querySelector('.vrr-error-banner');
    if (existing) existing.remove();
    const err = makeBanner('error', text);
    err.classList.add('vrr-error-banner');
    panel.appendChild(err);
  }
  ```

- [ ] **Step 5: Reload and verify selection view**

  1. Reload extension at `chrome://extensions`
  2. Navigate to an episode page for a chronic patient
  3. Open the PRESCRIPTION dialog (click PRESCRIPTION button in episode)
  4. Click `↺ Reorder Rx`
  5. Click `Reorder` on a past prescription — selection view opens
  6. All medicines are pre-checked with instructions and quantity visible
  7. Uncheck one — Confirm button stays enabled
  8. Uncheck all — Confirm button goes grey and is disabled
  9. Click `←` — returns to history view

---

## Task 6: End-to-End Injection Test

- [ ] **Step 1: Test the golden path**

  1. Navigate to a chronic patient's new episode
  2. Add a diagnosis to the episode (required — diagnosis must exist)
  3. Click PRESCRIPTION to open the prescription dialog
  4. Click `↺ Reorder Rx`
  5. Click `Reorder` on the most recent past prescription
  6. In the selection view: leave all medicines checked, click `Confirm Reorder`
  7. Watch each medicine row — it should show "Fetching…" then "✓ Added."
  8. Panel closes automatically after ~1.5 seconds
  9. Verify the PRESCRIPTION dialog now contains all the medicines with instructions and quantities pre-filled
  10. Click SAVE in the PRESCRIPTION dialog

- [ ] **Step 2: Test partial selection**

  1. Repeat the flow above on a fresh episode
  2. In the selection view, uncheck 1–2 medicines
  3. Click `Confirm Reorder`
  4. Only the checked medicines appear in the dialog

- [ ] **Step 3: Test error states**

  **No prescription dialog open:**
  1. Click `↺ Reorder Rx` (no PRESCRIPTION dialog open)
  2. Click `Reorder` on a prescription → selection view shows orange warning: "Open the PRESCRIPTION dialog first"
  3. Click Confirm — error banner appears at the bottom: "PRESCRIPTION dialog not accessible"

  **No diagnosis:**
  1. Open PRESCRIPTION dialog on an episode with no diagnosis
  2. Click `↺ Reorder Rx` → Reorder → selection view shows orange warning: "No diagnosis on this episode"
  3. Click Confirm — error banner: "No diagnosis found"

  **Already present:**
  1. Reorder the same prescription twice on the same dialog
  2. Second reorder shows "Already present — skipped." for each medicine
  3. Panel stays open (not auto-closed) with the skipped status

  **Navigate link:**
  1. Click `→ View episode` on any prescription row
  2. Navigates to that old episode in the same tab
  3. `↺ Reorder Rx` button still visible on old episode page
  4. Navigate back to new episode — button still there, panel state resets cleanly on open

- [ ] **Step 4: Verify button stacking with Rx Templates**

  If the Vinavi Rx Templates extension is also loaded:
  1. Navigate to an episode page
  2. Confirm both buttons are visible: `💊 Rx Templates` at bottom (80px) and `↺ Reorder Rx` above it (136px)
  3. Both buttons open their respective panels independently

---

## Done

The extension is complete when all Task 6 verifications pass. The doctor can now:
1. Open a chronic patient's new episode
2. Click `↺ Reorder Rx` to see their prescription history
3. Browse past prescriptions, optionally navigate to review an old episode
4. Click `Reorder` → pick medicines → `Confirm Reorder`
5. The selected medicines appear in the PRESCRIPTION dialog with instructions and quantities pre-filled
6. Click SAVE to complete the prescription
