import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { NekoMemoryStore } from '../../lib/memory-store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_FILE = path.join(__dirname, 'index.html');
const store = new NekoMemoryStore();

function readHtml() {
  return fs.readFileSync(HTML_FILE, 'utf8');
}

function handleStats() {
  return store.getStats();
}

function handleList(data = {}) {
  const items = store.list({
    include_archived: data.include_archived === '1' || data.include_archived === true,
    status: data.status || '',
    category: data.category || '',
    workspace: data.workspace || '',
    search: data.search || '',
    sort: data.sort || 'newest',
    limit: Number(data.limit) || 300
  });
  return { ok: true, items };
}

function handleAdd(data = {}) {
  const res = store.remember({
    content: data.content,
    category: data.category || 'fact',
    tags: data.tags || '',
    workspace: data.workspace || '',
    importance: data.importance,
    half_life_days: data.half_life_days,
    pinned: Boolean(data.pinned)
  });
  return { ok: true, ...res };
}

function handleGraph(data = {}) {
  return {
    ok: true,
    ...store.getGraph({
      include_archived: data.include_archived === '1' || data.include_archived === true,
      category: data.category || ''
    })
  };
}

function handlePin(data = {}) {
  const m = store.pin(data.id, data.pinned !== false);
  return { ok: Boolean(m), memory: m };
}

function handleArchive(data = {}) {
  const m = store.archive(data.id, data.archived !== false);
  return { ok: Boolean(m), memory: m };
}

function handleUpdate(data = {}) {
  const m = store.update(data.id, data);
  return { ok: Boolean(m), memory: m };
}

function handleDelete(data = {}) {
  return { ok: store.deleteHard(data.id) };
}

function handleRecall(data = {}) {
  const items = store.recall({
    query: data.query || '',
    workspace: data.workspace || '',
    category: data.category || '',
    limit: Number(data.limit) || 8,
    record_recall: false
  });
  return { ok: true, items };
}

function handleLogs(data = {}) {
  return { ok: true, items: store.getRecallLogs(Number(data.limit) || 40) };
}

function handleExport(data = {}) {
  let ids = null;
  if (Array.isArray(data.ids) && data.ids.length > 0) {
    ids = data.ids;
  } else if (typeof data.ids === 'string' && data.ids.trim()) {
    ids = data.ids.split(',').map(Number).filter((n) => n > 0);
  }
  const res = store.exportMemories({
    format: data.format || 'json',
    include_archived: data.include_archived !== '0' && data.include_archived !== false,
    ids
  });
  return { ok: true, ...res };
}

function handleImportPreview(data = {}) {
  return store.previewImport({
    content: data.content || '',
    format: data.format || '',
    filename: data.filename || '',
    duplicate_strategy: data.duplicate_strategy || 'skip',
    defaultCategory: data.defaultCategory || 'fact',
    defaultWorkspace: data.defaultWorkspace || ''
  });
}

function handleImportCommit(data = {}) {
  return store.importMemories({
    content: data.content || '',
    format: data.format || '',
    filename: data.filename || '',
    duplicate_strategy: data.duplicate_strategy || 'skip',
    defaultCategory: data.defaultCategory || 'fact',
    defaultWorkspace: data.defaultWorkspace || ''
  });
}

function handleDiagnostics(data = {}) {
  return store.getDiagnostics({
    fade_threshold: Number(data.fade_threshold) || 30,
    similarity_threshold: Number(data.similarity_threshold) || 0.45
  });
}

function handleWake(data = {}) {
  return store.wakeMemories(data.ids || (data.id ? [data.id] : []));
}

function handleMerge(data = {}) {
  return store.mergeDuplicates(data.keep_id, data.drop_id, { mergedContent: data.merged_content });
}

function handleProfile() {
  return store.getUserProfile();
}

function handleBatch(data = {}) {
  return store.batchAction({
    ids: data.ids || [],
    action: data.action || '',
    category: data.category || '',
    tags: data.tags || ''
  });
}

function handleLinksList() {
  return { ok: true, items: store.listLinks() };
}

function handleLinksAdd(data = {}) {
  return store.addLink(data.source_id, data.target_id, data.relation || '关联');
}

function handleLinksRemove(data = {}) {
  return store.removeLink(data.id);
}

function handleSnapshotsList() {
  return { ok: true, items: store.listSnapshots() };
}

function handleSnapshotsCreate(data = {}) {
  return { ok: true, snapshot: store.createSnapshot({ label: data.label || '', reason: 'manual' }) };
}

function handleSnapshotsRestore(data = {}) {
  return store.restoreSnapshot(data.id);
}

function handleSnapshotsDelete(data = {}) {
  return store.deleteSnapshot(data.id);
}

let SidecarApp = null;
try {
  const sdk = await import('sidecar_sdk');
  SidecarApp = sdk.SidecarApp;
} catch {
  // Standalone fallback
}

const isSidecarEnv = Boolean(
  process.env.ANTIGRAVITY_LS_ADDRESS &&
  process.env.ANTIGRAVITY_CSRF_TOKEN &&
  process.env.ANTIGRAVITY_SIDECAR_WEB_PORT &&
  SidecarApp
);

if (isSidecarEnv) {
  const app = new SidecarApp();
  app.page('/', () => readHtml());
  app.api('/api/stats', handleStats, 'GET');
  app.api('/api/memories', handleList, 'GET');
  app.api('/api/memories', handleAdd, 'POST');
  app.api('/api/pin', handlePin, 'POST');
  app.api('/api/archive', handleArchive, 'POST');
  app.api('/api/update', handleUpdate, 'POST');
  app.api('/api/delete', handleDelete, 'POST');
  app.api('/api/recall', handleRecall, 'POST');
  app.api('/api/logs', handleLogs, 'GET');
  app.api('/api/graph', handleGraph, 'GET');
  app.api('/api/export', handleExport, 'GET');
  app.api('/api/export', handleExport, 'POST');
  app.api('/api/import/preview', handleImportPreview, 'POST');
  app.api('/api/import/commit', handleImportCommit, 'POST');
  app.api('/api/diagnostics', handleDiagnostics, 'GET');
  app.api('/api/wake', handleWake, 'POST');
  app.api('/api/merge', handleMerge, 'POST');
  app.api('/api/profile', handleProfile, 'GET');
  app.api('/api/batch', handleBatch, 'POST');
  app.api('/api/links', handleLinksList, 'GET');
  app.api('/api/links/add', handleLinksAdd, 'POST');
  app.api('/api/links/remove', handleLinksRemove, 'POST');
  app.api('/api/snapshots', handleSnapshotsList, 'GET');
  app.api('/api/snapshots/create', handleSnapshotsCreate, 'POST');
  app.api('/api/snapshots/restore', handleSnapshotsRestore, 'POST');
  app.api('/api/snapshots/delete', handleSnapshotsDelete, 'POST');
  await app.run();
  console.log('[neko-memory sidecar v2.0] registered and running');
} else {
  const port = Number(process.env.PORT) || 8789;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const sendJson = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    };
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(readHtml());
      return;
    }
    const q = Object.fromEntries(url.searchParams);
    if (req.method === 'GET') {
      if (url.pathname === '/api/stats') return sendJson(200, handleStats());
      if (url.pathname === '/api/memories') return sendJson(200, handleList(q));
      if (url.pathname === '/api/logs') return sendJson(200, handleLogs(q));
      if (url.pathname === '/api/graph') return sendJson(200, handleGraph(q));
      if (url.pathname === '/api/export') return sendJson(200, handleExport(q));
      if (url.pathname === '/api/diagnostics') return sendJson(200, handleDiagnostics(q));
      if (url.pathname === '/api/profile') return sendJson(200, handleProfile());
      if (url.pathname === '/api/links') return sendJson(200, handleLinksList());
      if (url.pathname === '/api/snapshots') return sendJson(200, handleSnapshotsList());
      return sendJson(404, { error: 'Not found' });
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => {
        body += c;
        if (body.length > 15 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}');
          if (url.pathname === '/api/memories') return sendJson(200, handleAdd(data));
          if (url.pathname === '/api/pin') return sendJson(200, handlePin(data));
          if (url.pathname === '/api/archive') return sendJson(200, handleArchive(data));
          if (url.pathname === '/api/update') return sendJson(200, handleUpdate(data));
          if (url.pathname === '/api/delete') return sendJson(200, handleDelete(data));
          if (url.pathname === '/api/recall') return sendJson(200, handleRecall(data));
          if (url.pathname === '/api/export') return sendJson(200, handleExport(data));
          if (url.pathname === '/api/import/preview') return sendJson(200, handleImportPreview(data));
          if (url.pathname === '/api/import/commit') return sendJson(200, handleImportCommit(data));
          if (url.pathname === '/api/wake') return sendJson(200, handleWake(data));
          if (url.pathname === '/api/merge') return sendJson(200, handleMerge(data));
          if (url.pathname === '/api/batch') return sendJson(200, handleBatch(data));
          if (url.pathname === '/api/links/add') return sendJson(200, handleLinksAdd(data));
          if (url.pathname === '/api/links/remove') return sendJson(200, handleLinksRemove(data));
          if (url.pathname === '/api/snapshots/create') return sendJson(200, handleSnapshotsCreate(data));
          if (url.pathname === '/api/snapshots/restore') return sendJson(200, handleSnapshotsRestore(data));
          if (url.pathname === '/api/snapshots/delete') return sendJson(200, handleSnapshotsDelete(data));
          sendJson(404, { error: 'Not found' });
        } catch (e) {
          sendJson(400, { error: e.message });
        }
      });
      return;
    }
    sendJson(404, { error: 'Not found' });
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`[neko-memory sidecar v2.0] standalone listening at http://127.0.0.1:${port}`);
  });
}
