# Prescription Reorder — Design Spec
_Date: 2026-05-29_

## Overview

A standalone Chrome extension for `vinavi.aasandha.mv` that lets a doctor pull up a chronic patient's past prescriptions and reorder selected medicines into the current episode's PRESCRIPTION dialog, with instructions and quantities pre-filled.

---

## Architecture

Two-world content script pattern (identical to Vinavi Rx Templates and Lab Sets):

| File | World | Purpose |
|---|---|---|
| `content_storage.js` | Isolated | `chrome.storage` bridge via `window.postMessage` (may not be needed — no persistent storage — but kept for future use) |
| `content_main.js` | MAIN | AngularJS access, UI rendering, prescription API fetch, medicine injection |
| `manifest.json` | — | MV3, `permissions: ["storage"]`, matches `https://vinavi.aasandha.mv/*` |

No popup. No persistent storage. Prescriptions are fetched fresh from the API each time the panel opens.

---

## UI & States

### Trigger
- Floating button, bottom-right of episode pages only (`/#/patients/:id/episodes/:id`)
- Position: `bottom: 136px, right: 24px` — stacks above the Rx Templates button (`bottom: 80px`)
- Label: `↺ Reorder Rx`

### Panel (340px wide, max-height 500px, positioned at `bottom: 192px, right: 24px`)

**State 1 — History view (default)**
- Spinner while fetching
- Each prescription row:
  - Date + prescription number (e.g. `PR/0331008/2026/0002`)
  - Medicine count + name preview (first 3, truncated)
  - `→ View episode` link (navigates to that episode in the same tab)
  - `Reorder` button
- Sorted: newest first
- Empty state: "No past prescriptions found for this patient"
- Error state: error message + Retry button

**State 2 — Selection view**
- Back button → returns to history view
- Header: date + prescription number being reordered
- Medicine checklist:
  - Each row: checkbox (pre-checked), medicine name + strength, instructions, quantity
  - All pre-checked by default
- Warning banner (non-blocking) if PRESCRIPTION dialog is not open
- Warning banner (non-blocking) if no diagnosis on episode
- `Confirm Reorder` button — disabled if no medicines checked

**State 3 — Injecting**
- Inline status per medicine: loading → ✓ added / already present / not found
- Panel closes automatically after ~1.5s if all medicines injected successfully
- Stays open with status summary if any not found or already present

---

## Data Flow

### 1. Extract IDs from URL
```
/#/patients/:patientId/episodes/:episodeId
```
Both IDs parsed from `location.href` when the panel opens.

### 2. Fetch prescription history
Endpoint to be confirmed via network inspection during implementation. Expected pattern:
```
GET /api/prescriptions?filter[patient_id]=<id>&include=prescription-items
```
Response (JSON:API): list of prescriptions, each with:
- `id`, `attributes.code` (prescription number), `attributes.created_at`
- Related episode ID (for navigate link)
- Prescription items: medicine name, instructions, quantity, medicine ID

### 3. Navigate link
Each row links to `/#/patients/:patientId/episodes/:episodeEpisodeId` — same tab navigation. The floating button persists across navigation so the doctor can switch back.

### 4. Inject selected medicines
For each checked medicine:
1. `GET /api/medicines/prescribable?filter[query]=<name>&filter[is_active]=true&page[size]=30`
2. Match by medicine ID first, then exact name, then first result
3. Inject:
```javascript
ctrl.formItem = { item: medObj };
ctrl.selectedMedicineChange(medObj);        // populates genericData
await new Promise(r => setTimeout(r, 60));
ctrl.formItem.instructions = oldInstructions;
ctrl.formItem.quantity = oldQuantity;
ctrl.formItem.diagnosis = ctrl.diagnosis[0];
ctrl.addItem();
```
4. After all medicines: `ctrl.formItem = { item: null }; try { scope.$apply(); } catch(e) {}`

---

## Error Handling

| Situation | Behaviour |
|---|---|
| Not on an episode page | Button not shown |
| Prescription API returns empty | "No past prescriptions found for this patient" |
| Prescription API fails | Error message + Retry button |
| PRESCRIPTION dialog not open at inject time | Non-blocking warning; Confirm stays available |
| No diagnosis on episode | Non-blocking warning before inject |
| Medicine not found via API | Inline "Not found: [name]" — others still inject |
| Medicine already in dialog | Skipped, shown as "Already present" |
| No medicines checked | Confirm button disabled |

SAVE is always manual — the doctor clicks SAVE in the PRESCRIPTION dialog.

---

## Key Constraints

- `world: "MAIN"` required in manifest for AngularJS access
- `scope.$apply()` must be wrapped in try/catch (throws inside existing digest)
- Diagnosis ID is a string, not a number
- `/api/medicines/prescribable` requires a `filter[query]` param — returns empty without it
- NDR/Referral forms open on `my.aasandha.mv` — cannot be scripted (not relevant here)
- SAVE is never automated — patient data safety

---

## Out of Scope

- Popup UI
- Persistent storage / favourites
- Editing instructions/quantity before inject (doctor edits in the dialog after)
- Reordering across hospitals
