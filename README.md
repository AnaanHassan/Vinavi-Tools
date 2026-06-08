# Vinavi Tools

A Chrome extension that adds productivity tools to the [Vinavi](https://vinavi.com) clinic portal.

## Features

### Lab Sets
Quickly order pre-defined groups of lab tests in one click.
- Create, edit, and star your own lab sets
- Search by code or name when building a set
- Import / export sets as JSON

### Rx Templates
Save and reuse prescription templates for common conditions.
- Capture the medicines from any open prescription dialog
- Apply a template to auto-fill a new prescription
- Import / export templates as JSON

### Rx Reorder
Reorder a patient's past prescriptions for chronic patients.
- Browse recent episodes with medicine previews
- Shows doctor name and date per prescription
- Load more pagination

### Episode History
View a patient's episode history with full prescription details in a side panel.

### Dark / Light Mode
Toggle between system, dark, and light themes via the popup header button.

---

## Installation

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the repository folder.
5. Navigate to a Vinavi patient page — the floating button will appear.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | Extension manifest (MV3) |
| `popup.html / popup.js / popup.css` | Extension popup UI |
| `content_bridge.js` | Isolated-world content script — bridges chrome.storage ↔ main world |
| `content_main.js` | Main-world content script — interacts with the AngularJS app |
| `content.css` | Injected styles for the in-page panel |
| `services.json` | Lab code → name database |
| `medicines.json` | Medicine search database |
| `drug-db.json` | Drug reference database |
| `defaults.json` | Default lab set definitions |
| `icons/` | Extension icons |

## Development

All source files are plain HTML / CSS / vanilla JS — no build step required. Edit files and click the reload button on `chrome://extensions` to apply changes.
