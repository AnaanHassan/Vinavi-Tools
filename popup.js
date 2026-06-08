// popup.js

// ── Shared utilities ───────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

// ── Storage helpers ────────────────────────────────────────────────────────────
function getStorage(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}
function setStorage(obj) {
  return new Promise(resolve => chrome.storage.local.set(obj, resolve));
}

// ── Theme toggle ───────────────────────────────────────────────────────────────
// Three states: 'system' (follow OS), 'dark' (always dark), 'light' (always light)
const THEME_CYCLE  = ['system', 'dark', 'light'];
const THEME_ICONS  = { system: 'brightness_auto', dark: 'dark_mode', light: 'light_mode' };
const THEME_TITLES = {
  system: 'Theme: system — click for dark',
  dark:   'Theme: dark — click for light',
  light:  'Theme: light — click for system'
};

function applyTheme(theme) {
  const html = document.documentElement;
  html.classList.remove('theme-dark', 'theme-light');
  if (theme === 'dark')  html.classList.add('theme-dark');
  if (theme === 'light') html.classList.add('theme-light');
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.querySelector('.material-icons-round').textContent = THEME_ICONS[theme] || 'brightness_auto';
    btn.title = THEME_TITLES[theme] || 'Toggle theme';
  }
}

async function initTheme() {
  const { theme = 'system' } = await getStorage('theme');
  applyTheme(theme);
}

document.getElementById('theme-toggle').addEventListener('click', async () => {
  const { theme = 'system' } = await getStorage('theme');
  const next = THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
  await setStorage({ theme: next });
  applyTheme(next);
});

initTheme();

// ── Tab switching ──────────────────────────────────────────────────────────────
document.querySelectorAll('.popup-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.popup-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).style.display = '';
  });
});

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
          <div class="item-desc">${escHtml(set.codes.join(', '))}</div>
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

  // Search in services.json
  const searchInput = document.getElementById('ls-code-search');
  const resultsEl = document.getElementById('ls-search-results');

  if (!servicesDb) {
    const resp = await fetch(chrome.runtime.getURL('services.json'));
    servicesDb = await resp.json();
  }

  renderCodeChips();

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
    const svc = servicesDb ? servicesDb.find(s => s.code === code) : null;
    const label = svc ? `${escHtml(code)} · ${escHtml(svc.name)}` : escHtml(code);
    chip.innerHTML = `${label}<button data-code="${escHtml(code)}">×</button>`;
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
        if (!item.name || !Array.isArray(item.codes)) return;
        if (!item.id) item.id = uuid(); // generate ID if missing
        const idx = merged.findIndex(s => s.id === item.id);
        if (idx >= 0) merged[idx] = { starred: false, ...item };
        else merged.push({ starred: false, ...item });
      });
      labSets = merged;
      await setStorage({ labSets });
      renderLabSetsList();
    } catch (e) { alert('Invalid JSON file.'); }
  });
  input.click();
}

// ── Init ───────────────────────────────────────────────────────────────────────
initLabSetsTab();
// Rx Templates tab init added below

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
      listEl.appendChild(itemRow);
    });
  }

  render('');
  input.addEventListener('input', () => render(input.value.trim()));

  const footer = document.createElement('div');
  footer.className = 'footer-row';
  footer.innerHTML = `
    <button class="btn-text import-btn"><span class="material-icons-round">upload</span> Import</button>
    <button class="btn-text export-btn"><span class="material-icons-round">download</span> Export All</button>
  `;
  footer.querySelector('.import-btn').addEventListener('click', importRxTemplates);
  footer.querySelector('.export-btn').addEventListener('click', exportRxTemplates);
  container.appendChild(footer);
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
      <label>Medicines in template <span id="rx-med-count" style="font-weight:400;text-transform:none;letter-spacing:0"></span></label>
      <div id="rx-med-list"></div>
    </div>
    <div class="form-group">
      <label>Add medicine</label>
      <div style="display:flex;gap:6px;align-items:center">
        <input id="rx-med-search" placeholder="Search by name (e.g. Amlodipine)…" style="flex:1">
        <span class="material-icons-round" style="color:var(--muted2);font-size:18px;flex-shrink:0">search</span>
      </div>
      <div id="rx-med-results" class="service-search-results" style="display:none"></div>
      <div id="rx-add-hint" style="font-size:11px;color:var(--muted);margin-top:5px">
        Type to search · click a result to add · repeat for each medicine
      </div>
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
    const url = `https://vinavi.aasandha.mv/api/medicines/prescribable?filter[query]=${encodeURIComponent(query)}&filter[is_active]=true&page[size]=20`;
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
        const searchEl = document.getElementById('rx-med-search');
        searchEl.value = '';
        resultsEl.style.display = 'none';
        // Brief confirmation then re-focus for next medicine
        const hint = document.getElementById('rx-add-hint');
        if (hint) {
          hint.textContent = `✓ ${escHtml(label)} added — search for another`;
          hint.style.color = '#16a34a';
          setTimeout(() => {
            if (hint) { hint.textContent = 'Type to search · click a result to add · repeat for each medicine'; hint.style.color = ''; }
          }, 2000);
        }
        searchEl.focus();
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
  const countEl = document.getElementById('rx-med-count');
  if (countEl) countEl.textContent = pendingMeds.length ? `(${pendingMeds.length})` : '';
  if (pendingMeds.length === 0) {
    el.innerHTML = '<div style="font-size:11px;color:#94a3b8;padding:6px 0">None yet — use the search below to add medicines.</div>';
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

function exportRxTemplates() {
  const blob = new Blob([JSON.stringify(rxTemplates, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vuf-rx-templates.json';
  a.click();
}

function exportSingleRxTemplate(id) {
  const tpl = rxTemplates.find(t => t.id === id);
  if (!tpl) return;
  const blob = new Blob([JSON.stringify([tpl], null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vuf-rx-${tpl.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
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
        if (idx >= 0) merged[idx] = item;
        else merged.push(item);
      });
      rxTemplates = merged;
      await setStorage({ rxTemplates });
      renderRxTemplatesList();
    } catch (e) { alert('Invalid JSON file.'); }
  });
  input.click();
}

// Init Rx tab when tab is clicked (lazy)
document.querySelector('[data-tab="rx"]').addEventListener('click', () => {
  if (rxTemplates.length === 0 && document.getElementById('tab-rx').innerHTML === '') initRxTemplatesTab();
});
