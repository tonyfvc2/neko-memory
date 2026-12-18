<div align="center">

<img src="assets/logo.png" width="112" alt="Neko Memory Logo" />

# 🐾 Neko Memory v2.0

**Zero-dependency local long-term memory plugin with a 2D/3D Galaxy Star Map, Eternal Pin Cores, Health Diagnostics, User Profile Card, Time Machine Snapshots, and Bilingual UI for Google Antigravity.**

[简体中文](README.md) · **English**

![Version](https://img.shields.io/badge/version-2.0.0-blueviolet)
![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![SQLite Built-in](https://img.shields.io/badge/storage-local%20SQLite-6366f1)
![Bilingual UI](https://img.shields.io/badge/UI-中文%20%2F%20English-38bdf8)
![License: MIT](https://img.shields.io/badge/License-MIT-blue)

</div>

---

## ✨ What's New in v2.0

- **🌌 Next-Gen 2D / 3D Galaxy Star Map & Knowledge Graph**
  - **📌 Eternal Pin Cores**: Pin mission-critical rules so they stay **100% fresh forever** with a glowing golden-cyan orbital ring in the Star Map.
  - **🔗 Manual Constellation Links**: Connect any two memory stars with custom relationship labels (*Prerequisite*, *Replaces*, *Causes*, *Follow-up*), rendered as radiant aurora arcs.
  - **🎞️ Galaxy Evolution Timeline Replay**: Scrub or play through your memories chronologically with supernova birth pulses.
  - Includes 3 themes (*Cosmos / Liquid Glass / Warm Paper*), live search highlighting, and a slide-out Node Directory.
- **🩺 Memory Health Diagnostics & Overview**
  - Live KPI dashboard, category distribution bars, and Top 5 most-recalled memories.
  - One-click scan for **fading memories (< 30% freshness)** with instant *Wake All* or batch archive.
  - Automatic detection of **similar / potentially conflicting memory pairs** with side-by-side one-click merge & deduplication.
- **✨ "In Gemini's Eyes" Personal Portrait + 🌐 Bilingual UI (`中 / EN`)**
  - Dedicated **✨ Persona** tab with an ethereal Invitation Capsule (never always-on): click **"See Yourself in Gemini's Eyes"** to play a 60fps **Starlight Convergence reveal animation**;
  - Synthesizes warm, positive persona trait cards semantically from your memory stories (e.g., **📷 Photography Lover**, **☀️ Lover of Life**, **🎨 Aesthetic Perfectionist**, **🎬 Visual Storyteller**) complete with real memory sparks, a personal letter from Gemini, and a 5-dimension Starlight Aura Spectrum;
  - One-click **🖼️ Save Portrait Poster (PNG)** keepsake export, plus a collapsible drawer for structured memory archives and **`AGENTS.md` / Markdown** copy;
  - Instant one-click **Chinese / English UI switch** right in the header bar.
- **⚡ Batch Productivity & 🕰️ Time Machine Safety Snapshots**
  - Multi-select memories to batch-change category, add tags, pin, archive, **export selected only**, or delete.
  - Automatic local safety snapshots before imports and batch deletes, plus manual checkpoints and one-click rollback.
- **📦 Active Export & Preview-Verified Import**
  - Export all (or selected) memories as **JSON / CSV (UTF-8 BOM) / Markdown**; drag-and-drop import with interactive duplicate preview (`Skip` / `Overwrite` / `Import All`).
- **🔒 100% Local & Zero Dependencies**
  - Powered purely by Node.js built-in `node:sqlite` (`~/.gemini/antigravity/neko_memory/memory.db`). No external servers, no API keys, no `npm install`.

## 🚀 Installation & Upgrade

### Option 1: Antigravity CLI (Recommended)
```bash
agy plugin install https://github.com/tonyfvc2/neko-memory
```

### Option 2: Windows One-Click Installer (No system Node.js required)
1. Download and extract `neko-memory-v2.0.0.zip`.
2. Double-click **`install.bat`** (automatically falls back to Antigravity's built-in `agy-node.cmd` if Node.js 22.5+ is not installed globally). Existing v1.x databases migrate automatically without data loss.
3. Restart Antigravity or click `🔄` in the sidecar panel.

### Option 3: macOS / Linux
```bash
git clone https://github.com/tonyfvc2/neko-memory.git
cd neko-memory
chmod +x install.sh && ./install.sh
```

## 🛠️ MCP Tools

- `neko_memory_recall` — Evidence-weighted cross-session search with relative timestamps & freshness scores.
- `neko_memory_remember` — Save a memory with smart category half-life defaults, near-duplicate merging, and optional `pinned` core mode.
- `neko_memory_pin` — Pin or unpin a memory as an eternal 100%-fresh core.
- `neko_memory_forget` — Soft-archive a memory (recoverable anytime in the panel).
- `neko_memory_list` — List memories and database statistics.
- `neko_memory_import_file` — Batch import memories from local `.json`, `.csv`, `.md`, or `.txt` files.
- `neko_memory_export_file` — Export all local memories to a `.json`, `.csv`, or `.md` backup file.

## 🧪 Testing

```bash
npm test
```

## 📄 License

[MIT](LICENSE)
