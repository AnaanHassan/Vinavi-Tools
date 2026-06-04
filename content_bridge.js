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
  if (e.source !== window) return; // reject cross-frame messages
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
