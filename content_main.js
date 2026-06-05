// content_main.js — MAIN world
// Vinavi Unified Extension — FAB, contextual panel, history overlay

(function () {
  'use strict';

  // ─── Fonts ────────────────────────────────────────────────────────────────────
  (function injectFonts() {
    const ids = ['vuf-font-inter', 'vuf-font-icons'];
    const hrefs = [
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap',
      'https://fonts.googleapis.com/icon?family=Material+Icons+Round'
    ];
    ids.forEach((id, i) => {
      if (document.getElementById(id)) return;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = hrefs[i];
      document.head.appendChild(link);
    });
  })();

  // ─── State ────────────────────────────────────────────────────────────────────
  let panelOpen = false;
  let currentMode = 'labs'; // 'labs' | 'rx'
  let rxSubTab = 'templates'; // 'templates' | 'reorder'
  let store = { labSets: [], rxTemplates: [] };
  let currentTheme = 'system'; // 'system' | 'dark' | 'light'

  // ─── Utilities ────────────────────────────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function isEpisodePage() {
    return /\/#\/patients\/\d+\/episodes\/\d+/.test(location.href);
  }

  function isPatientPage() {
    return /\/#\/patients\/\d+/.test(location.href);
  }

  function getPatientId() {
    const m = location.href.match(/\/patients\/(\d+)/);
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

  // ─── Theme helpers ────────────────────────────────────────────────────────────
  function applyContentTheme(theme) {
    currentTheme = theme || 'system';
    ['vuf-fab', 'vuf-panel', 'vuf-history'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('dark-mode', 'theme-light');
      if (currentTheme === 'dark')  el.classList.add('dark-mode');
      if (currentTheme === 'light') el.classList.add('theme-light');
    });
  }

  // Listen for live theme changes from popup (bridge broadcasts THEME_CHANGED)
  window.addEventListener('message', e => {
    if (!e.data || e.data.vufFrom !== 'storage' || e.data.type !== 'THEME_CHANGED') return;
    applyContentTheme(e.data.theme);
  });

  // ─── Storage bridge ───────────────────────────────────────────────────────────
  function loadStore() {
    return new Promise(resolve => {
      function onMsg(e) {
        if (!e.data || e.data.vufFrom !== 'storage' || e.data.type !== 'GET_ALL_RESULT') return;
        window.removeEventListener('message', onMsg);
        store.labSets = e.data.labSets || [];
        store.rxTemplates = e.data.rxTemplates || [];
        currentTheme = e.data.theme || 'system';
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
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (isEpisodePage()) togglePanel();
      else openHistory(); // patient page — go straight to history
    });
    document.body.appendChild(btn);
    applyContentTheme(currentTheme);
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
      applyContentTheme(currentTheme);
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

  // ─── Labs Panel ───────────────────────────────────────────────────────────────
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

    let currentPage = 1;
    const PAGE_SIZE = 10;
    let loadMoreBtn = null;

    async function loadPage(page) {
      if (page === 1) {
        list.innerHTML = '<div class="vuf-loading">Loading past prescriptions…</div>';
      } else {
        if (loadMoreBtn) { loadMoreBtn.disabled = true; loadMoreBtn.textContent = 'Loading…'; }
      }

      try {
        const episodesResp = await $http.get(`/api/patients/${patientId}/episodes`, {
          params: { 'page[size]': PAGE_SIZE, 'page[number]': page, 'sort': '-visited_on' }
        });
        const episodes = episodesResp.data?.data || [];
        const hasMore = episodes.length === PAGE_SIZE;

        if (episodes.length === 0 && page === 1) {
          list.innerHTML = '<div class="vuf-empty">No past prescriptions found.</div>';
          return;
        }

        // Fetch each episode with prescriptions included
        const epResponses = await Promise.all(
          episodes.map(ep =>
            $http.get(`/api/episodes/${ep.id}`, { params: {
              include: 'doctor,prescriptions.medicines.preferred-medicine'
            }}).then(r => ({ epId: ep.id, date: ep.attributes?.visited_on || '', data: r.data }))
              .catch(() => null)
          )
        );

        const prescriptions = parsePrescriptions(epResponses.filter(Boolean))
          .sort((a, b) => b.date.localeCompare(a.date));

        // Clear spinner on first load; remove old load-more btn on subsequent loads
        if (page === 1) {
          list.innerHTML = '';
        } else {
          loadMoreBtn?.remove();
          loadMoreBtn = null;
        }

        if (prescriptions.length === 0 && page === 1) {
          list.innerHTML = '<div class="vuf-empty">No past prescriptions found.</div>';
          return;
        }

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
          const medPreview = rx.medicines.map(m => {
            const name = m.medicineObj?.attributes?.name || '';
            const strength = m.medicineObj?.attributes?.strength || '';
            return (name + (strength ? ' ' + strength : '')).trim();
          }).filter(Boolean).join(', ');
          info.innerHTML = `
            <div class="vuf-item-name">${escHtml(rx.date)}${rx.doctor ? ' · ' + escHtml(rx.doctor) : ''}</div>
            <div class="vuf-item-sub" style="white-space:normal;line-height:1.4">${escHtml(medPreview)}</div>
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

        // Add Load More button if there may be more pages
        if (hasMore) {
          loadMoreBtn = document.createElement('button');
          loadMoreBtn.className = 'vuf-btn-apply';
          loadMoreBtn.style.cssText = 'width:100%;margin:6px 0;background:#6b7280;font-size:11px';
          loadMoreBtn.textContent = 'Load more…';
          loadMoreBtn.addEventListener('click', () => {
            currentPage++;
            loadPage(currentPage);
          });
          list.appendChild(loadMoreBtn);
        }

      } catch (e) {
        if (page === 1) list.innerHTML = '<div class="vuf-empty">Failed to load prescriptions.</div>';
        else if (loadMoreBtn) { loadMoreBtn.disabled = false; loadMoreBtn.textContent = 'Load more…'; }
      }
    }

    loadPage(1);
  }

  // epResponses: array of { epId, date, data: { data: episodeObj, included: [...] } }
  function parsePrescriptions(epResponses) {
    const results = [];

    epResponses.forEach(({ epId, date, data }) => {
      const inc = data.included || [];
      const medicines = inc.filter(i => i.type === 'medicines');
      const medMap = Object.fromEntries(medicines.map(m => [m.id, m]));

      // prescription-medicines are the line items
      const rxMeds = inc.filter(i => i.type === 'prescription-medicines');
      if (rxMeds.length === 0) return;

      const meds = rxMeds.map(m => {
        const a = m.attributes || {};
        const medId = m.relationships?.['preferred-medicine']?.data?.id;
        const medicineObj = medMap[medId] || null;
        return {
          medicineObj,
          instructions: a.instructions || '',
          quantity: a.quantity || 1,
        };
      }).filter(m => m.medicineObj);

      if (meds.length === 0) return;

      const visitDate = (data.data?.attributes?.visited_on || date || '').substring(0, 10);
      const docId = data.data?.relationships?.doctor?.data?.id;
      const doc = inc.find(i => i.type === 'professionals' && i.id === docId);
      const doctorName = doc?.attributes?.fullname || doc?.attributes?.name || '';

      results.push({
        date: visitDate,
        doctor: doctorName,
        medicines: meds,
      });
    });

    return results;
  }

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
    applyContentTheme(currentTheme);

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
        const resp = await $http.get(`/api/patients/${patientId}/episodes`, { params: {
          'page[number]': page,
          'page[size]': 25,
          'sort': '-created_at'
        }});

        const episodes = resp.data?.data || [];
        const included = resp.data?.included || [];

        episodes.forEach(ep => {
          // Inline professional/service-provider from included
          const profId = ep.relationships?.professional?.data?.id;
          const spId = ep.relationships?.['service-provider']?.data?.id;
          const prof = included.find(i => i.id === profId);
          const sp = included.find(i => i.id === spId);
          const a = ep.attributes || {};
          allEpisodes.push({
            id: ep.id,
            date: (a.created_at || a.start_time || '').substring(0, 16).replace('T', ' '),
            doctor: prof?.attributes?.name || a.professional_name || a.doctor_name || a.professional || '',
            hospital: sp?.attributes?.name || a.service_provider_name || a.hospital_name || a.service_provider || '',
          });
        });

        if (episodes.length < 25) exhausted = true;
        else page++;

        // Update header count
        header.querySelector('.patient-name').textContent = 'Consultation History';
        header.querySelector('.patient-meta').textContent = `Patient ${patientId} · ${allEpisodes.length}${exhausted ? '' : '+'} consultations`;

        renderEpisodeList(allEpisodes, filterInput.value);

        // Batch-fetch doctor/hospital for this page in parallel (progressive)
        const newEps = allEpisodes.slice(-episodes.length);
        newEps.forEach(ep => {
          $http.get(`/api/episodes/${ep.id}`, { params: { include: 'doctor,service-provider' } })
            .then(r => {
              const inc = r.data.included || [];
              const d   = r.data.data;
              const docId = d.relationships?.doctor?.data?.id;
              const spId  = d.relationships?.['service-provider']?.data?.id;
              const doc = inc.find(i => i.type === 'professionals'     && i.id === docId);
              const sp  = inc.find(i => i.type === 'service-providers' && i.id === spId);
              ep.doctor   = doc?.attributes?.fullname || doc?.attributes?.name || ep.doctor;
              ep.hospital = sp?.attributes?.name || ep.hospital;
              const row = epList.querySelector(`[data-ep-id="${ep.id}"]`);
              if (row) {
                row.querySelector('.ep-doctor').textContent = ep.doctor;
                row.querySelector('.ep-hosp').textContent   = ep.hospital;
              }
            }).catch(() => {});
        });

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
          loadEpisodeDetail(ep, detailPane, $http, epList);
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

  async function loadEpisodeDetail(ep, pane, $http, epList) {
    pane.innerHTML = '<div class="vuf-loading">Loading…</div>';

    try {
      // Single call — same include set the Vinavi app uses
      const resp = await $http.get(`/api/episodes/${ep.id}`, { params: {
        include: 'doctor,service-provider,diagnoses.icd-code,notes.professional,prescriptions.medicines.preferred-medicine'
      }});

      const data = resp.data.data;
      const inc  = resp.data.included || [];

      // Doctor & hospital
      const docId = data.relationships?.doctor?.data?.id;
      const spId  = data.relationships?.['service-provider']?.data?.id;
      const doc   = inc.find(i => i.type === 'professionals'     && i.id === docId);
      const sp    = inc.find(i => i.type === 'service-providers' && i.id === spId);
      const doctorName   = doc?.attributes?.fullname || doc?.attributes?.name || '';
      const hospitalName = sp?.attributes?.name || '';

      // Update the list row with real names (progressive enhancement)
      ep.doctor   = doctorName;
      ep.hospital = hospitalName;
      if (epList) {
        const row = epList.querySelector(`[data-ep-id="${ep.id}"]`);
        if (row) {
          if (doctorName)   row.querySelector('.ep-doctor').textContent = doctorName;
          if (hospitalName) row.querySelector('.ep-hosp').textContent   = hospitalName;
        }
      }

      // Diagnoses — icd-code is embedded inline in attributes['icd-code']
      const diagnoses = inc.filter(i => i.type === 'diagnoses');
      // Examination from first diagnosis on_examination field
      const examinationText = diagnoses.map(d => d.attributes?.on_examination || '').filter(Boolean).join('\n').trim();

      // Notes by type
      const notes       = inc.filter(i => i.type === 'episode-notes');
      const complaints  = notes.filter(n => n.attributes?.note_type === 'complains').map(n => n.attributes?.notes || '').join('\n').trim();
      const advice      = notes.filter(n => n.attributes?.note_type === 'advice').map(n => n.attributes?.notes || '').join('\n').trim();
      const clinical    = notes.filter(n => n.attributes?.note_type === 'clinical' || n.attributes?.note_type === 'on_examination').map(n => n.attributes?.notes || '').join('\n').trim();
      const examinationFinal = clinical || examinationText;

      // Prescriptions — from separate included types
      const rxMeds = inc.filter(i => i.type === 'prescription-medicines');

      pane.innerHTML = '';

      // Meta strip
      const meta = document.createElement('div');
      meta.className = 'vuf-detail-meta';
      meta.innerHTML = `
        <div><div class="field-label">Professional</div><div class="field-value">${escHtml(doctorName || '—')}</div></div>
        <div><div class="field-label">Hospital</div><div class="field-value">${escHtml(hospitalName || '—')}</div></div>
        <div><div class="field-label">Visited</div><div class="field-value">${escHtml((data.attributes?.visited_on || ep.date).substring(0, 10))}</div></div>
      `;
      pane.appendChild(meta);

      // 1. Diagnoses
      appendDetailSection(pane, 'diagnosis', 'Diagnosis',
        diagnoses.length === 0
          ? '<div class="vuf-detail-empty">None recorded</div>'
          : '<div class="vuf-dx-chips">' +
            diagnoses.map(d => {
              const icd = d.attributes?.['icd-code'] || {};
              return `<div class="vuf-dx-chip">
                <span class="code">${escHtml(icd.code || '')}</span>
                <span>${escHtml(icd.title || '')}</span>
              </div>`;
            }).join('') + '</div>'
      );

      // 2. Complaints
      appendDetailSection(pane, 'chat_bubble_outline', 'Complaints',
        complaints ? `<div class="vuf-note-block">${escHtml(complaints)}</div>`
                   : '<div class="vuf-detail-empty">None recorded</div>'
      );

      // 3. Examination
      appendDetailSection(pane, 'content_paste_search', 'Examination',
        examinationFinal ? `<div class="vuf-note-block">${escHtml(examinationFinal)}</div>`
                         : '<div class="vuf-detail-empty">None recorded</div>'
      );

      // 4. Advice
      appendDetailSection(pane, 'tips_and_updates', 'Advice',
        advice ? `<div class="vuf-note-block">${escHtml(advice)}</div>`
               : '<div class="vuf-detail-empty">None recorded</div>'
      );

      // 5. Prescriptions
      appendDetailSection(pane, 'medication', 'Prescriptions',
        rxMeds.length === 0
          ? '<div class="vuf-detail-empty">None recorded</div>'
          : `<div class="vuf-rx-table-wrap"><table class="vuf-rx-table">
              ${rxMeds.map(m => {
                const a = m.attributes || {};
                const med = inc.find(i => i.type === 'medicines' && i.id === m.relationships?.['preferred-medicine']?.data?.id);
                const medName = med?.attributes?.name || a.medicine_name || '?';
                const strength = med?.attributes?.strength || '';
                return `<tr>
                  <td class="med">${escHtml(medName + (strength ? ' ' + strength : ''))}</td>
                  <td class="qty">Qty ${escHtml(String(a.quantity || ''))}</td>
                  <td class="instr">${escHtml(a.instructions || '')}</td>
                </tr>`;
              }).join('')}
            </table></div>`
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
    if (isPatientPage()) setTimeout(injectFab, 600);
    else removeFab();
  }

  new MutationObserver(onNavigate).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', onNavigate);

  if (isPatientPage()) setTimeout(injectFab, 800);

})();
