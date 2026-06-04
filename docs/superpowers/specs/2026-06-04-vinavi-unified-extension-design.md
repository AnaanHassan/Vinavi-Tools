# Vinavi Unified Extension — Design Spec
**Date:** 2026-06-04  
**Project:** `/Users/anaan/Downloads/mfda-extension/`

---

## Overview

A single Chrome extension (MV3) that replaces the three separate Vinavi extensions (vinavi-labsets, vinavi-rx-templates, vinavi-rx-reorder) and adds a new patient consultation history viewer. Built for `vinavi.aasandha.mv`.

---

## Features

| Feature | Description |
|---|---|
| Lab Order Sets | Save named sets of lab/investigation codes; apply to the Add Services dialog in one click |
| Rx Templates | Manually build named prescription templates (medicines + instructions + qty); apply to the Prescription dialog |
| Rx Reorder | Browse a patient's past prescriptions and re-inject any one into the open Prescription dialog |
| Consultation History | Two-pane overlay showing all past episodes for the current patient — filterable by doctor or hospital |

---

## Entry Points (Hybrid UI)

### Toolbar Popup
Accessed via the Chrome extension icon. Contains:
- **Lab Sets tab** — create, edit, delete, search, star/favourite lab sets; import/export JSON
- **Rx Templates tab** — create, edit, delete, search, star/favourite prescription templates built manually
- **Settings tab** — (reserved for future preferences)

### Floating Action Button (on episode pages)
A single `✦` floating button in the bottom-right corner of every episode page (`#/patients/*/episodes/*`). Opens the contextual side panel.

---

## Contextual Side Panel

One panel, two modes. The active mode is auto-detected when the panel opens:

| Condition | Mode |
|---|---|
| Add Services `md-dialog` is open | **Labs mode** — lists lab sets with Apply buttons |
| Create Prescription `md-dialog` is open | **Rx mode** — Templates sub-tab + Reorder sub-tab |
| No dialog open | Panel opens in Labs mode by default |

A **📋 History** icon button sits at the bottom of the side panel. Clicking it opens the history overlay explicitly. History never opens automatically — it always requires a deliberate click.

### Labs Mode
- Search/filter bar
- Favourited sets appear first
- Each set shows name + test count + Apply button
- Apply fetches all service objects in parallel (Promise.all), deduplicates against existing `ctrl.episodeServices`, injects and calls `scope.$apply()`

### Rx Mode
Two sub-tabs:

**Templates sub-tab**
- Lists saved templates (name + medicine summary)
- Apply button injects all medicines into the open Prescription dialog using the established injection flow (`selectedMedicineChange` → set `data.attributes.instructions` → `addItem()`)

**Reorder sub-tab**
- Fetches past prescriptions via `GET /api/prescriptions?filter[episode_patient_id]=<patientId>&include=prescription-items,prescription-items.medicine`
- Lists prescriptions (number, date, medicine count)
- Reorder button injects all medicines from that prescription

### History Overlay (explicit trigger only)
Opened by clicking the **📋** icon button at the bottom of the side panel. Never opens automatically. Opens as a full-width centred overlay with two panes:

**Left pane — episode list**
- Loads all past episodes for the patient (paginated, infinite scroll)
- Each row: date/time, doctor name, hospital
- Filter input (real-time, filters by doctor name or hospital name)
- Selected episode highlighted

**Right pane — episode detail**
Shown when an episode is selected. Sections in order:
1. **Meta strip**: Professional (doctor), Hospital, Visited On — compact single row
2. **Diagnosis**: ICD chips (code + description inline, blue background)
3. **Complaints**: free text note block
4. **Examination**: clinical details free text note block
5. **Advice**: free text note block
6. **Prescriptions**: compact table — medicine name + strength | qty | instructions

Labs/services are not shown in the history detail view.

---

## Architecture

### File Structure
```
mfda-extension/
├── manifest.json           — MV3, two content scripts + popup
├── content_bridge.js       — ISOLATED world; chrome.storage bridge via postMessage
├── content_main.js         — MAIN world; all page logic (FAB, panel, overlays, AngularJS injection)
├── popup.html              — Toolbar popup shell
├── popup.js                — Popup logic (Lab Sets + Rx Templates tabs)
├── popup.css               — Popup styles
├── content.css             — Side panel + history overlay styles (injected)
├── defaults.json           — Default lab sets (carried over from vinavi-labsets)
├── services.json           — 1,675 L/LR lab codes
└── icons/                  — icon16/48/128.png
```

### Two-World Pattern
Same pattern proven across all three prior extensions:

- `content_bridge.js` (`world: "ISOLATED"`) — has access to `chrome.storage`; relays storage read/write requests from the MAIN world via `window.postMessage`
- `content_main.js` (`world: "MAIN"`) — has access to `window.angular`; all UI and injection logic lives here; sends postMessage to request/save data

Message protocol prefix: `vuf` (Vinavi Unified Feature) to avoid collisions with prior extensions if they are still loaded.

### Storage Schema (chrome.storage.local)
```json
{
  "labSets": [ { "id": "uuid", "name": "Lipid Profile", "codes": ["L0120","L0121"], "starred": true } ],
  "rxTemplates": [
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
}
```

### AngularJS Injection (established, unchanged)

**Lab injection** — push full service API object into `ctrl.episodeServices`, call `scope.$apply()`.

**Rx injection** — for each medicine:
```javascript
ctrl.formItem = { item: medicineObj };
ctrl.selectedMedicineChange(medicineObj);          // synchronous
if (!ctrl.formItem.data) ctrl.formItem.data = {};
if (!ctrl.formItem.data.attributes) ctrl.formItem.data.attributes = {};
ctrl.formItem.data.attributes.instructions = '...';
ctrl.formItem.quantity = qty;
ctrl.formItem.diagnosis = ctrl.diagnosis[0];
ctrl.addItem();
```

### History API
Episodes are fetched via the patient's consultation list. The patient ID is extracted from `window.location.hash` (`#/patients/:patientId/episodes/:episodeId`). Paginated requests load all episodes; each episode's detail (diagnoses, prescriptions, services, notes) is fetched on click using the existing `$http` service.

**Relevant endpoints** (exact filter params to be confirmed during implementation via network inspection):
- Episodes list: `GET /api/episodes?filter[patient_id]=<patientId>&page[number]=<n>&page[size]=20&include=professional,service-provider`
- Episode diagnoses: `GET /api/diagnoses?filter[episode_id]=<episodeId>`
- Episode prescriptions: `GET /api/prescriptions?filter[episode_id]=<episodeId>&include=prescription-items,prescription-items.medicine`
- Episode services: `GET /api/episode-services?filter[episode_id]=<episodeId>&include=service`
- Episode notes (complains, advice, clinical): `GET /api/episode-notes?filter[episode_id]=<episodeId>`

> Note: The prescriptions endpoint with `filter[episode_patient_id]` is confirmed (used in vinavi-rx-reorder). The per-episode variants above follow the same JSON:API convention but must be verified against actual network traffic during implementation.

All requests use `angular.element(document.body).injector().get('$http')` — no token extraction needed.

---

## Key Constraints

- **SAVE is never automated** — for both prescriptions and services, the extension always stops after injection. The doctor reviews and saves manually.
- `scope.$apply()` is always wrapped in try/catch to avoid double-digest errors.
- Diagnosis ID is a string. `addItem()` auto-sets `formItem.diagnosis = diagnosis[0]` but we set it explicitly as well.
- After reloading the extension, the Vinavi tab must be refreshed (chrome.storage context invalidation).
- NDR FORM and REFERRAL FORM open on `my.aasandha.mv` — not scriptable from content scripts.

---

## UI Style

- **Font**: Inter (Google Fonts)
- **Icons**: Material Icons Round (no emoji anywhere)
- **Colour palette** (matches Vinavi site):
  - Primary blue: `#1565C0`
  - Blue hover: `#1976D2`
  - Blue tint background: `#E3F2FD`
  - Page background: `#F5F7FA`
  - Border: `#E2E8F0`
  - Text: `#1a2332`
  - Muted text: `#64748b` / `#94a3b8`
- **Panel headers**: solid `#1565C0` background, white text
- **Cards/rows**: `#F5F7FA` background, `border-radius: 6–7px`
- **Apply/action buttons**: `#1565C0` fill, white text, `border-radius: 5px`
- **Active/selected state**: `#E3F2FD` background + `#1565C0` left border

---

## Out of Scope

- Editing or creating diagnoses
- Automating the SAVE button
- Global search across all patients
- Cross-hospital prescription lookup beyond what the API already returns
