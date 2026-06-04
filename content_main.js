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
