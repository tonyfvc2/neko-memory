import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'neko_memory');
const DEFAULT_DB_PATH = process.env.NEKO_MEMORY_DB_PATH || path.join(DEFAULT_DB_DIR, 'memory.db');

export const DEFAULT_HALF_LIFE_BY_CATEGORY = {
  preference: 365,
  decision: 90,
  pitfall: 90,
  project: 60,
  fact: 30,
  handoff: 14
};

export const VALID_CATEGORIES = new Set(Object.keys(DEFAULT_HALF_LIFE_BY_CATEGORY));

export function normalizeCategory(cat) {
  const c = String(cat || '').trim().toLowerCase();
  return VALID_CATEGORIES.has(c) ? c : 'fact';
}

export function csvEscape(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function parseCsv(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
}

export function resolveHalfLife(category, explicitHalfLife) {
  if (explicitHalfLife !== undefined && explicitHalfLife !== null && explicitHalfLife !== '') {
    const n = Number(explicitHalfLife);
    if (!Number.isNaN(n) && n >= 1) return Math.max(1, Math.min(3650, n));
  }
  return DEFAULT_HALF_LIFE_BY_CATEGORY[category] || 30;
}

const ZH_STOPWORDS = new Set([
  '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也',
  '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这', '那',
  '把', '被', '让', '给', '对', '从', '吗', '呢', '吧', '啊', '呀', '哦', '嗯', '怎么',
  '什么', '可以', '帮我', '一下', '这个', '那个', '然后', '或者', '但是', '如果', '因为', '所以'
]);

const EN_STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'in', 'on', 'at',
  'for', 'with', 'by', 'from', 'as', 'it', 'this', 'that', 'and', 'or', 'but', 'if', 'not',
  'can', 'will', 'do', 'does', 'did', 'have', 'has', 'had', 'my', 'your', 'me', 'you'
]);

export function tokenize(text) {
  if (!text) return [];
  const raw = String(text).toLowerCase();
  const tokens = new Set();

  // English / numbers / identifiers
  const enMatches = raw.match(/[a-z0-9][a-z0-9_.-]{1,}/g) || [];
  for (const w of enMatches) {
    if (!EN_STOPWORDS.has(w) && w.length >= 2) tokens.add(w);
  }

  // Chinese sequences -> unigrams (if rare/useful) + bigrams + trigrams
  const zhRuns = raw.match(/[\u4e00-\u9fff]+/g) || [];
  for (const run of zhRuns) {
    if (run.length === 1) {
      if (!ZH_STOPWORDS.has(run)) tokens.add(run);
      continue;
    }
    for (let i = 0; i < run.length; i++) {
      if (i + 2 <= run.length) {
        const bi = run.slice(i, i + 2);
        if (!ZH_STOPWORDS.has(bi)) tokens.add(bi);
      }
      if (i + 3 <= run.length) {
        const tri = run.slice(i, i + 3);
        tokens.add(tri);
      }
    }
    if (run.length <= 6 && !ZH_STOPWORDS.has(run)) {
      tokens.add(run);
    }
  }
  return Array.from(tokens);
}

export function computeFreshness(lastTouchedMs, halfLifeDays = 30, nowMs = Date.now()) {
  const days = Math.max(0, (nowMs - Number(lastTouchedMs || nowMs)) / 86400000);
  const hl = Math.max(1, Number(halfLifeDays) || 30);
  return Math.pow(0.5, days / hl);
}

export function formatRelativeTime(tsMs, nowMs = Date.now()) {
  const d = new Date(Number(tsMs));
  const now = new Date(nowMs);
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  const pad = (n) => String(n).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const mmdd = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const isSameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (isSameDay) return `今天 ${hhmm}`;
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays === 1) return `昨天 ${hhmm}`;
  if (diffDays < 30) return `${diffDays} 天前 (${mmdd})`;
  if (d.getFullYear() === now.getFullYear()) return mmdd;
  if (d.getFullYear() === now.getFullYear() - 1) return `去年 ${mmdd}`;
  return `${d.getFullYear()}-${mmdd}`;
}

export class NekoMemoryStore {
  constructor(dbPath = DEFAULT_DB_PATH) {
    this.dbPath = dbPath;
    this.snapshotsDir = path.join(path.dirname(dbPath), 'snapshots');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.initSchema();
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'fact',
        tags TEXT NOT NULL DEFAULT '',
        workspace TEXT NOT NULL DEFAULT '',
        importance INTEGER NOT NULL DEFAULT 3,
        emotion TEXT NOT NULL DEFAULT 'neutral',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_recalled_at INTEGER NOT NULL,
        recall_count INTEGER NOT NULL DEFAULT 0,
        half_life_days REAL NOT NULL DEFAULT 30,
        archived INTEGER NOT NULL DEFAULT 0,
        pinned INTEGER NOT NULL DEFAULT 0,
        tokens_index TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS recall_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        memory_id INTEGER NOT NULL,
        query TEXT NOT NULL,
        score REAL NOT NULL,
        recalled_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memory_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_id INTEGER NOT NULL,
        target_id INTEGER NOT NULL,
        relation TEXT NOT NULL DEFAULT '关联',
        created_at INTEGER NOT NULL,
        UNIQUE(source_id, target_id)
      );

      CREATE INDEX IF NOT EXISTS idx_memories_archived ON memories(archived);
      CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);
      CREATE INDEX IF NOT EXISTS idx_recall_logs_time ON recall_logs(recalled_at DESC);
      CREATE INDEX IF NOT EXISTS idx_memory_links_pair ON memory_links(source_id, target_id);
    `);

    // Safe v1.x -> v2.0 schema migration: add pinned column if missing
    const cols = this.db.prepare('PRAGMA table_info(memories)').all().map((c) => c.name);
    if (!cols.includes('pinned')) {
      this.db.exec('ALTER TABLE memories ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;');
    }
  }

  enrichRow(row, nowMs = Date.now()) {
    const isPinned = Boolean(row.pinned);
    const freshness = isPinned
      ? 1.0
      : computeFreshness(row.last_recalled_at || row.updated_at || row.created_at, row.half_life_days, nowMs);
    return {
      ...row,
      pinned: isPinned,
      freshness: Number(freshness.toFixed(3)),
      freshness_pct: Math.round(freshness * 100),
      time_label: formatRelativeTime(row.created_at, nowMs),
      last_recalled_label: formatRelativeTime(row.last_recalled_at || row.created_at, nowMs)
    };
  }

  remember({ content, category = 'fact', tags = '', workspace = '', importance = undefined, emotion = 'neutral', half_life_days = undefined, pinned = false }) {
    const clean = String(content || '').trim();
    if (!clean) throw new Error('Memory content cannot be empty');

    const now = Date.now();
    const imp = Math.max(1, Math.min(5, Math.round(Number(importance) || (category === 'preference' ? 5 : 3))));
    const hl = resolveHalfLife(category, half_life_days);
    const tagStr = Array.isArray(tags) ? tags.join(',') : String(tags || '').trim();
    const pinInt = pinned ? 1 : 0;
    const tokList = tokenize(`${clean} ${tagStr} ${category} ${workspace}`);
    const tokIndex = tokList.join(' ');

    // Near-duplicate check against active memories
    const active = this.db.prepare('SELECT * FROM memories WHERE archived = 0').all();
    const newTokSet = new Set(tokList);
    for (const m of active) {
      if (m.content.trim() === clean) {
        this.db.prepare(`
          UPDATE memories
          SET category = ?, tags = ?, workspace = ?, importance = ?, emotion = ?,
              updated_at = ?, last_recalled_at = ?, half_life_days = ?, pinned = ?, tokens_index = ?
          WHERE id = ?
        `).run(category, tagStr || m.tags, workspace || m.workspace, Math.max(imp, m.importance), emotion, now, now, hl, Math.max(pinInt, Number(m.pinned) || 0), tokIndex, m.id);
        return { action: 'updated', memory: this.getById(m.id) };
      }
      if (newTokSet.size >= 4 && m.tokens_index) {
        const oldToks = m.tokens_index.split(' ').filter(Boolean);
        let overlap = 0;
        for (const t of oldToks) if (newTokSet.has(t)) overlap++;
        const jaccard = overlap / (newTokSet.size + oldToks.length - overlap || 1);
        if (jaccard >= 0.82) {
          this.db.prepare(`
            UPDATE memories
            SET content = ?, category = ?, tags = ?, workspace = ?, importance = ?, emotion = ?,
                updated_at = ?, last_recalled_at = ?, half_life_days = ?, pinned = ?, tokens_index = ?
            WHERE id = ?
          `).run(clean, category, tagStr || m.tags, workspace || m.workspace, Math.max(imp, m.importance), emotion, now, now, hl, Math.max(pinInt, Number(m.pinned) || 0), tokIndex, m.id);
          return { action: 'merged', memory: this.getById(m.id) };
        }
      }
    }

    const res = this.db.prepare(`
      INSERT INTO memories (content, category, tags, workspace, importance, emotion, created_at, updated_at, last_recalled_at, recall_count, half_life_days, archived, pinned, tokens_index)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?)
    `).run(clean, category, tagStr, workspace, imp, emotion, now, now, now, hl, pinInt, tokIndex);

    return { action: 'created', memory: this.getById(Number(res.lastInsertRowid)) };
  }

  getById(id) {
    const row = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(Number(id));
    return row ? this.enrichRow(row) : null;
  }

  update(id, fields) {
    const existing = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(Number(id));
    if (!existing) return null;
    const now = Date.now();
    const content = fields.content !== undefined ? String(fields.content).trim() : existing.content;
    const category = fields.category !== undefined ? String(fields.category) : existing.category;
    const tags = fields.tags !== undefined ? String(fields.tags) : existing.tags;
    const workspace = fields.workspace !== undefined ? String(fields.workspace) : existing.workspace;
    const importance = fields.importance !== undefined ? Math.max(1, Math.min(5, Number(fields.importance))) : existing.importance;
    const half_life_days = fields.half_life_days !== undefined ? Math.max(1, Number(fields.half_life_days)) : existing.half_life_days;
    const archived = fields.archived !== undefined ? (fields.archived ? 1 : 0) : existing.archived;
    const pinned = fields.pinned !== undefined ? (fields.pinned ? 1 : 0) : (Number(existing.pinned) || 0);
    const tokIndex = tokenize(`${content} ${tags} ${category} ${workspace}`).join(' ');

    this.db.prepare(`
      UPDATE memories
      SET content = ?, category = ?, tags = ?, workspace = ?, importance = ?, half_life_days = ?,
          archived = ?, pinned = ?, updated_at = ?, tokens_index = ?
      WHERE id = ?
    `).run(content, category, tags, workspace, importance, half_life_days, archived, pinned, now, tokIndex, Number(id));
    return this.getById(id);
  }

  pin(id, pinned = true) {
    this.db.prepare('UPDATE memories SET pinned = ?, updated_at = ? WHERE id = ?').run(pinned ? 1 : 0, Date.now(), Number(id));
    return this.getById(id);
  }

  archive(id, archived = true) {
    this.db.prepare('UPDATE memories SET archived = ?, updated_at = ? WHERE id = ?').run(archived ? 1 : 0, Date.now(), Number(id));
    return this.getById(id);
  }

  deleteHard(id) {
    const numId = Number(id);
    this.db.prepare('DELETE FROM recall_logs WHERE memory_id = ?').run(numId);
    this.db.prepare('DELETE FROM memory_links WHERE source_id = ? OR target_id = ?').run(numId, numId);
    const res = this.db.prepare('DELETE FROM memories WHERE id = ?').run(numId);
    return res.changes > 0;
  }

  recall({ query, workspace = '', category = '', limit = 5, min_score = 0.08, record_recall = true }) {
    const q = String(query || '').trim();
    if (!q) return [];
    const qTokens = tokenize(q);
    if (qTokens.length === 0) return [];

    let sql = 'SELECT * FROM memories WHERE archived = 0';
    const params = [];
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    const candidates = this.db.prepare(sql).all(...params);
    if (candidates.length === 0) return [];

    // Compute IDF across active memories so rare/specific terms carry higher evidence weight
    const df = new Map();
    const docTokensList = candidates.map((m) => {
      const set = new Set((m.tokens_index || '').split(' ').filter(Boolean));
      for (const t of set) df.set(t, (df.get(t) || 0) + 1);
      return set;
    });
    const N = candidates.length;
    const now = Date.now();
    const qLower = q.toLowerCase();

    const scored = [];
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      const dSet = docTokensList[i];
      let matchedWeight = 0;
      let totalWeight = 0;
      const matchedTerms = [];

      for (const qt of qTokens) {
        const idf = Math.log(1 + N / (1 + (df.get(qt) || 0))) + 0.5;
        totalWeight += idf;
        if (dSet.has(qt)) {
          matchedWeight += idf;
          matchedTerms.push(qt);
        }
      }

      // Direct substring boost for exact short phrases
      let exactBoost = 0;
      if (qLower.length >= 2 && m.content.toLowerCase().includes(qLower)) {
        exactBoost = 0.35;
      }

      const evidence = (totalWeight > 0 ? matchedWeight / totalWeight : 0) + exactBoost;
      if (evidence <= 0) continue;

      const freshness = m.pinned ? 1.0 : computeFreshness(m.last_recalled_at || m.updated_at || m.created_at, m.half_life_days, now);
      const impNorm = (Number(m.importance) || 3) / 5;
      const wsBoost = workspace && m.workspace && m.workspace.toLowerCase() === workspace.toLowerCase() ? 1.15 : 1.0;
      const pinBoost = m.pinned ? 1.08 : 1.0;

      // Evidence-first ranking modulated by freshness (half-life decay) & importance
      const score = evidence * (0.45 + 0.35 * freshness + 0.20 * impNorm) * wsBoost * pinBoost;
      if (score >= min_score) {
        scored.push({
          ...this.enrichRow(m, now),
          score: Number(score.toFixed(4)),
          evidence: Number(evidence.toFixed(3)),
          matched_terms: matchedTerms.slice(0, 6)
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.max(1, Math.min(20, Number(limit) || 5)));

    if (record_recall && top.length > 0) {
      const upd = this.db.prepare('UPDATE memories SET recall_count = recall_count + 1, last_recalled_at = ? WHERE id = ?');
      const ins = this.db.prepare('INSERT INTO recall_logs (memory_id, query, score, recalled_at) VALUES (?, ?, ?, ?)');
      for (const item of top) {
        upd.run(now, item.id);
        ins.run(item.id, q.slice(0, 200), item.score, now);
      }
    }

    return top;
  }

  list({ include_archived = false, status = '', category = '', workspace = '', search = '', sort = 'recent', limit = 100 } = {}) {
    let sql = 'SELECT * FROM memories WHERE 1=1';
    const params = [];
    if (status === 'archived') {
      sql += ' AND archived = 1';
    } else if (status === 'pinned') {
      sql += ' AND archived = 0 AND pinned = 1';
    } else if (status === 'active' || (!status && !include_archived)) {
      sql += ' AND archived = 0';
    }
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (workspace) {
      sql += ' AND workspace LIKE ?';
      params.push(`%${workspace}%`);
    }
    if (search) {
      const cleanSearch = String(search).trim();
      const idMatch = cleanSearch.match(/^#?(\d+)$/);
      const pat = `%${cleanSearch}%`;
      if (idMatch) {
        sql += ' AND (id = ? OR content LIKE ? OR tags LIKE ? OR workspace LIKE ?)';
        params.push(Number(idMatch[1]), pat, pat, pat);
      } else {
        sql += ' AND (content LIKE ? OR tags LIKE ? OR workspace LIKE ?)';
        params.push(pat, pat, pat);
      }
    }

    const orderMap = {
      newest: 'ORDER BY created_at DESC, id DESC',
      oldest: 'ORDER BY created_at ASC, id ASC',
      importance: 'ORDER BY importance DESC, last_recalled_at DESC, id DESC',
      recalls: 'ORDER BY recall_count DESC, last_recalled_at DESC, id DESC',
      recent: 'ORDER BY archived ASC, last_recalled_at DESC, id DESC'
    };
    sql += ` ${orderMap[sort] || orderMap.recent} LIMIT ?`;
    params.push(Math.max(1, Math.min(1000, Number(limit) || 100)));
    const rows = this.db.prepare(sql).all(...params);
    const now = Date.now();
    const enriched = rows.map((r) => this.enrichRow(r, now));
    if (sort === 'freshness') {
      enriched.sort((a, b) => b.freshness - a.freshness || b.importance - a.importance);
    }
    return enriched;
  }

  getRecallLogs(limit = 30) {
    const rows = this.db.prepare(`
      SELECT l.id, l.memory_id, l.query, l.score, l.recalled_at, m.content, m.category
      FROM recall_logs l
      LEFT JOIN memories m ON m.id = l.memory_id
      ORDER BY l.recalled_at DESC
      LIMIT ?
    `).all(Math.max(1, Math.min(100, Number(limit) || 30)));
    const now = Date.now();
    return rows.map((r) => ({ ...r, time_label: formatRelativeTime(r.recalled_at, now) }));
  }

  getStats() {
    const activeRows = this.db.prepare('SELECT last_recalled_at, updated_at, created_at, half_life_days, pinned FROM memories WHERE archived = 0').all();
    const active = activeRows.length;
    const archived = this.db.prepare('SELECT COUNT(*) as c FROM memories WHERE archived = 1').get().c;
    const pinnedCount = activeRows.filter((r) => Boolean(r.pinned)).length;
    const totalRecalls = this.db.prepare('SELECT COALESCE(SUM(recall_count), 0) as c FROM memories').get().c;
    const manualLinksCount = this.db.prepare('SELECT COUNT(*) as c FROM memory_links').get().c;
    const byCategory = this.db.prepare('SELECT category, COUNT(*) as count FROM memories WHERE archived = 0 GROUP BY category').all();
    const now = Date.now();
    const avgFresh = active > 0
      ? Math.round((activeRows.reduce((acc, r) => acc + (r.pinned ? 1 : computeFreshness(r.last_recalled_at || r.updated_at || r.created_at, r.half_life_days, now)), 0) / active) * 100)
      : 100;
    return {
      db_path: this.dbPath,
      active_count: active,
      archived_count: archived,
      pinned_count: pinnedCount,
      manual_links_count: manualLinksCount,
      avg_freshness_pct: avgFresh,
      total_recalls: totalRecalls,
      by_category: byCategory
    };
  }

  getGraph({ include_archived = false, category = '' } = {}) {
    const items = this.list({ include_archived, category, limit: 250 });
    const nodes = items.map((m) => {
      const short = m.content.replace(/\s+/g, ' ').trim();
      return {
        id: m.id,
        label: short.length > 18 ? short.slice(0, 18) + '…' : short,
        content: m.content,
        category: m.category,
        tags: m.tags,
        workspace: m.workspace,
        importance: m.importance,
        freshness: m.freshness,
        freshness_pct: m.freshness_pct,
        recall_count: m.recall_count,
        half_life_days: m.half_life_days,
        created_at: m.created_at,
        updated_at: m.updated_at,
        time_label: m.time_label,
        last_recalled_label: m.last_recalled_label,
        archived: Boolean(m.archived),
        pinned: Boolean(m.pinned)
      };
    });

    const tokenSets = items.map((m) => new Set((m.tokens_index || '').split(' ').filter((t) => t.length >= 2)));
    const tagSets = items.map((m) => new Set((m.tags || '').split(/[,，\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)));

    const edges = [];
    const connectedIds = new Set();

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        let weight = 0;
        const reasons = [];

        // Shared tags
        const sharedTags = [];
        for (const t of tagSets[i]) if (tagSets[j].has(t)) sharedTags.push(t);
        if (sharedTags.length > 0) {
          weight += Math.min(0.9, sharedTags.length * 0.45);
          reasons.push(`标签: ${sharedTags.slice(0, 3).join('/')}`);
        }

        // Shared workspace
        if (a.workspace && b.workspace && a.workspace.toLowerCase() === b.workspace.toLowerCase()) {
          weight += 0.35;
          reasons.push(`工作区: ${a.workspace}`);
        }

        // Shared lexical tokens
        const sharedToks = [];
        for (const t of tokenSets[i]) {
          if (tokenSets[j].has(t)) sharedToks.push(t);
        }
        const unionSize = tokenSets[i].size + tokenSets[j].size - sharedToks.length;
        const jaccard = unionSize > 0 ? sharedToks.length / unionSize : 0;
        if (sharedToks.length >= 2 && jaccard >= 0.08) {
          weight += Math.min(0.85, jaccard * 2.2);
          reasons.push(`关联词: ${sharedToks.slice(0, 3).join('·')}`);
        }

        if (weight >= 0.22) {
          edges.push({
            source: a.id,
            target: b.id,
            weight: Number(Math.min(1, weight).toFixed(3)),
            reason: reasons.join(' | ')
          });
          connectedIds.add(a.id);
          connectedIds.add(b.id);
        }
      }
    }

    // Gentle constellation link for same-category nodes that have no strong edge yet
    const byCat = new Map();
    for (const m of items) {
      if (!byCat.has(m.category)) byCat.set(m.category, []);
      byCat.get(m.category).push(m.id);
    }
    for (const [cat, ids] of byCat.entries()) {
      if (ids.length < 2) continue;
      for (let k = 0; k < ids.length - 1; k++) {
        const u = ids[k];
        const v = ids[k + 1];
        if (!connectedIds.has(u) || !connectedIds.has(v)) {
          edges.push({ source: u, target: v, weight: 0.18, reason: `同星座: ${cat}` });
          connectedIds.add(u);
          connectedIds.add(v);
        }
      }
    }

    // Compute degree & hub status + top keywords for rich galaxy rendering
    const degreeMap = new Map();
    for (const e of edges) {
      degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
      degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
    }

    // Build semantic topic hubs from tags & workspaces
    const topicMap = new Map();
    items.forEach((m, idx) => {
      const tags = Array.from(tagSets[idx]);
      for (const t of tags) {
        if (!topicMap.has(t)) topicMap.set(t, new Set());
        topicMap.get(t).add(m.id);
      }
      if (m.workspace) {
        const wsKey = m.workspace.trim();
        if (wsKey) {
          if (!topicMap.has(wsKey)) topicMap.set(wsKey, new Set());
          topicMap.get(wsKey).add(m.id);
        }
      }
    });

    const topics = [];
    const topic_edges = [];
    for (const [label, memIds] of topicMap.entries()) {
      if (memIds.size >= 2 || items.length <= 15) {
        const tid = `topic:${label}`;
        topics.push({
          id: tid,
          label,
          kind: 'topic',
          count: memIds.size
        });
        for (const mid of memIds) {
          topic_edges.push({ source: tid, target: mid, weight: 0.32, reason: `主题: ${label}` });
        }
      }
    }
    topics.sort((a, b) => b.count - a.count);
    const topTopics = topics.slice(0, 28);
    const topTopicIds = new Set(topTopics.map((t) => t.id));
    const filteredTopicEdges = topic_edges.filter((e) => topTopicIds.has(e.source));

    // Merge manual user-created links into graph edges
    const nodeIdSet = new Set(nodes.map((n) => n.id));
    const manualLinks = this.db.prepare('SELECT * FROM memory_links ORDER BY created_at DESC').all();
    for (const ml of manualLinks) {
      if (!nodeIdSet.has(ml.source_id) || !nodeIdSet.has(ml.target_id)) continue;
      const existingIdx = edges.findIndex((e) =>
        (e.source === ml.source_id && e.target === ml.target_id) ||
        (e.source === ml.target_id && e.target === ml.source_id)
      );
      const manualEdge = {
        source: ml.source_id,
        target: ml.target_id,
        weight: 0.96,
        reason: `手动连线: ${ml.relation}`,
        relation: ml.relation,
        manual: true,
        link_id: ml.id
      };
      if (existingIdx >= 0) {
        edges[existingIdx] = manualEdge;
      } else {
        edges.push(manualEdge);
        degreeMap.set(ml.source_id, (degreeMap.get(ml.source_id) || 0) + 1);
        degreeMap.set(ml.target_id, (degreeMap.get(ml.target_id) || 0) + 1);
      }
    }

    const maxDeg = Math.max(1, ...Array.from(degreeMap.values()));
    nodes.forEach((n, idx) => {
      const deg = degreeMap.get(n.id) || 0;
      n.degree = deg;
      n.is_hub = Boolean(n.pinned) || n.category === 'preference' || n.importance >= 5 || (deg >= Math.max(3, Math.ceil(maxDeg * 0.7)));
      n.keywords = Array.from(tokenSets[idx]).slice(0, 6);
    });

    return { nodes, edges, topics: topTopics, topic_edges: filteredTopicEdges, manual_links: manualLinks, stats: this.getStats() };
  }

  /* ==================== MANUAL LINKS (DIRECTION 4) ==================== */
  listLinks() {
    return this.db.prepare(`
      SELECT l.id, l.source_id, l.target_id, l.relation, l.created_at,
             a.content AS source_content, b.content AS target_content
      FROM memory_links l
      LEFT JOIN memories a ON a.id = l.source_id
      LEFT JOIN memories b ON b.id = l.target_id
      ORDER BY l.created_at DESC
    `).all();
  }

  addLink(sourceId, targetId, relation = '关联') {
    const s = Number(sourceId);
    const t = Number(targetId);
    if (!s || !t || s === t) throw new Error('请选择两条不同的记忆来建立连线');
    const memA = this.getById(s);
    const memB = this.getById(t);
    if (!memA || !memB) throw new Error('目标记忆不存在');
    const rel = String(relation || '关联').trim().slice(0, 60) || '关联';
    const now = Date.now();
    // Check either direction so we don't duplicate an undirected link
    const existing = this.db.prepare(`
      SELECT id FROM memory_links
      WHERE (source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?)
    `).get(s, t, t, s);
    if (existing) {
      this.db.prepare('UPDATE memory_links SET source_id = ?, target_id = ?, relation = ?, created_at = ? WHERE id = ?')
        .run(s, t, rel, now, existing.id);
      return { ok: true, action: 'updated', link: this.db.prepare('SELECT * FROM memory_links WHERE id = ?').get(existing.id) };
    }
    const res = this.db.prepare('INSERT INTO memory_links (source_id, target_id, relation, created_at) VALUES (?, ?, ?, ?)')
      .run(s, t, rel, now);
    return { ok: true, action: 'created', link: this.db.prepare('SELECT * FROM memory_links WHERE id = ?').get(Number(res.lastInsertRowid)) };
  }

  removeLink(linkId) {
    const res = this.db.prepare('DELETE FROM memory_links WHERE id = ?').run(Number(linkId));
    return { ok: res.changes > 0 };
  }

  /* ==================== HEALTH DIAGNOSTICS & DEDUPE (DIRECTION 1) ==================== */
  getDiagnostics({ fade_threshold = 30, similarity_threshold = 0.45 } = {}) {
    const stats = this.getStats();
    const active = this.list({ status: 'active', sort: 'newest', limit: 1000 });
    const topRecalled = active
      .slice()
      .sort((a, b) => (b.recall_count - a.recall_count) || (b.importance - a.importance) || (b.id - a.id))
      .slice(0, 5);

    const fading = active
      .filter((m) => !m.pinned && m.freshness_pct < Number(fade_threshold))
      .sort((a, b) => a.freshness - b.freshness);

    const untagged = active.filter((m) => !String(m.tags || '').trim());

    // Pairwise similarity scan for potential duplicates / conflicts
    const tokSets = active.map((m) => new Set((m.tokens_index || '').split(' ').filter((t) => t.length >= 2)));
    const duplicates = [];
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const sa = tokSets[i];
        const sb = tokSets[j];
        if (sa.size < 2 || sb.size < 2) continue;
        let overlap = 0;
        for (const t of sa) if (sb.has(t)) overlap++;
        const union = sa.size + sb.size - overlap;
        let sim = union > 0 ? overlap / union : 0;
        const ac = a.content.trim().toLowerCase();
        const bc = b.content.trim().toLowerCase();
        if (ac.length >= 10 && bc.length >= 10 && (ac.includes(bc) || bc.includes(ac))) {
          sim = Math.max(sim, 0.78);
        }
        if (sim >= Number(similarity_threshold)) {
          duplicates.push({
            similarity: Number(sim.toFixed(3)),
            similarity_pct: Math.round(sim * 100),
            a,
            b
          });
        }
      }
    }
    duplicates.sort((x, y) => y.similarity - x.similarity);

    return {
      ok: true,
      overview: {
        ...stats,
        top_recalled: topRecalled
      },
      fading,
      duplicates: duplicates.slice(0, 30),
      untagged_count: untagged.length
    };
  }

  wakeMemories(ids = []) {
    const cleanIds = Array.from(new Set((Array.isArray(ids) ? ids : [ids]).map(Number).filter((n) => n > 0)));
    if (cleanIds.length === 0) return { ok: true, count: 0 };
    const now = Date.now();
    const stmt = this.db.prepare('UPDATE memories SET last_recalled_at = ?, updated_at = ? WHERE id = ?');
    this.db.exec('BEGIN');
    try {
      for (const id of cleanIds) stmt.run(now, now, id);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { ok: true, count: cleanIds.length };
  }

  mergeDuplicates(keepId, dropId, { mergedContent } = {}) {
    const kId = Number(keepId);
    const dId = Number(dropId);
    if (!kId || !dId || kId === dId) throw new Error('请选择两条不同的记忆进行合并');
    const keep = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(kId);
    const drop = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(dId);
    if (!keep || !drop) throw new Error('记忆不存在');

    const now = Date.now();
    const content = mergedContent ? String(mergedContent).trim() : keep.content;
    const tagList = Array.from(new Set(
      `${keep.tags},${drop.tags}`.split(/[,，]+/).map((s) => s.trim()).filter(Boolean)
    ));
    const tags = tagList.join(',');
    const workspace = keep.workspace || drop.workspace || '';
    const importance = Math.max(Number(keep.importance) || 3, Number(drop.importance) || 3);
    const pinned = (keep.pinned || drop.pinned) ? 1 : 0;
    const recallCount = (Number(keep.recall_count) || 0) + (Number(drop.recall_count) || 0);
    const halfLife = Math.max(Number(keep.half_life_days) || 30, Number(drop.half_life_days) || 30);
    const tokIndex = tokenize(`${content} ${tags} ${keep.category} ${workspace}`).join(' ');

    this.db.exec('BEGIN');
    try {
      this.db.prepare(`
        UPDATE memories
        SET content = ?, tags = ?, workspace = ?, importance = ?, pinned = ?,
            recall_count = ?, half_life_days = ?, last_recalled_at = ?, updated_at = ?, tokens_index = ?
        WHERE id = ?
      `).run(content, tags, workspace, importance, pinned, recallCount, halfLife, now, now, tokIndex, kId);

      // Re-point manual links from dropId -> keepId safely
      const oldLinks = this.db.prepare('SELECT * FROM memory_links WHERE source_id = ? OR target_id = ?').all(dId, dId);
      for (const l of oldLinks) {
        const ns = l.source_id === dId ? kId : l.source_id;
        const nt = l.target_id === dId ? kId : l.target_id;
        this.db.prepare('DELETE FROM memory_links WHERE id = ?').run(l.id);
        if (ns !== nt) {
          const dup = this.db.prepare('SELECT id FROM memory_links WHERE (source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?)').get(ns, nt, nt, ns);
          if (!dup) {
            this.db.prepare('INSERT INTO memory_links (source_id, target_id, relation, created_at) VALUES (?, ?, ?, ?)').run(ns, nt, l.relation, now);
          }
        }
      }

      // Archive dropped record so nothing is irreversibly lost
      this.db.prepare('UPDATE memories SET archived = 1, updated_at = ? WHERE id = ?').run(now, dId);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }

    return { ok: true, memory: this.getById(kId), archived_id: dId };
  }

  /* ==================== USER PROFILE CARD (DIRECTION 2) ==================== */
  getUserProfile() {
    const active = this.list({ status: 'active', sort: 'importance', limit: 500 });
    const pinned = active.filter((m) => m.pinned);
    const preferences = active.filter((m) => m.category === 'preference');
    const projects = active.filter((m) => m.category === 'project');
    const decisions = active.filter((m) => m.category === 'decision');
    const pitfalls = active.filter((m) => m.category === 'pitfall');

    const tagCounts = new Map();
    const wsSet = new Set();
    for (const m of active) {
      if (m.workspace) wsSet.add(m.workspace.trim());
      for (const tg of String(m.tags || '').split(/[,，]+/).map((s) => s.trim()).filter(Boolean)) {
        tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
      }
    }
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag, count]) => ({ tag, count }));

    const fmtBullets = (list, emptyText) =>
      list.length === 0 ? `- ${emptyText}` : list.map((m) => `- ${m.content.replace(/\r?\n/g, ' ')}`).join('\n');

    const markdown_zh = [
      '# 🐾 猫猫眼中的你 · 长期记忆用户档案',
      '',
      `> 基于本地 ${active.length} 条活跃记忆自动聚合（含 ${pinned.length} 条永驻星核）`,
      '',
      '## 📌 永驻星核（最高优先级约定）',
      fmtBullets(pinned, '（暂无固定星核）'),
      '',
      '## 💛 核心偏好与习惯',
      fmtBullets(preferences, '（暂无偏好记录）'),
      '',
      '## 🚀 常用项目与工作区',
      fmtBullets(projects, '（暂无项目记录）'),
      '',
      '## 🧭 重要决策与共识',
      fmtBullets(decisions, '（暂无决策记录）'),
      '',
      '## 🛡️ 踩坑与避雷红线',
      fmtBullets(pitfalls, '（暂无踩坑记录）')
    ].join('\n');

    const markdown_en = [
      '# 🐾 User Profile in Neko Memory',
      '',
      `> Synthesized from ${active.length} active local memories (${pinned.length} pinned cores)`,
      '',
      '## 📌 Pinned Core Rules',
      fmtBullets(pinned, '(No pinned cores yet)'),
      '',
      '## 💛 Preferences & Habits',
      fmtBullets(preferences, '(No preference memories yet)'),
      '',
      '## 🚀 Active Projects & Workspaces',
      fmtBullets(projects, '(No project memories yet)'),
      '',
      '## 🧭 Key Decisions',
      fmtBullets(decisions, '(No decision memories yet)'),
      '',
      '## 🛡️ Pitfalls & Guardrails',
      fmtBullets(pitfalls, '(No pitfall records yet)')
    ].join('\n');

    const agents_md_zh = [
      '<!-- Generated by Neko Memory v2.0 -->',
      '# 用户长期偏好与协作规范',
      '',
      '请在每次协作中遵循以下长期约定：',
      '',
      ...(pinned.length ? ['## 必须遵守（永驻星核）', fmtBullets(pinned, ''), ''] : []),
      ...(preferences.length ? ['## 沟通与个人偏好', fmtBullets(preferences, ''), ''] : []),
      ...(projects.length ? ['## 常用项目与路径', fmtBullets(projects, ''), ''] : []),
      ...(decisions.length ? ['## 既有技术决策', fmtBullets(decisions, ''), ''] : []),
      ...(pitfalls.length ? ['## 历史踩坑（避免再犯）', fmtBullets(pitfalls, ''), ''] : [])
    ].join('\n').trim();

    const agents_md_en = [
      '<!-- Generated by Neko Memory v2.0 -->',
      '# User Preferences & Working Agreements',
      '',
      'Follow these lasting user conventions in every session:',
      '',
      ...(pinned.length ? ['## Non-Negotiable Pinned Rules', fmtBullets(pinned, ''), ''] : []),
      ...(preferences.length ? ['## Communication & Preferences', fmtBullets(preferences, ''), ''] : []),
      ...(projects.length ? ['## Projects & Workspaces', fmtBullets(projects, ''), ''] : []),
      ...(decisions.length ? ['## Architecture & Decisions', fmtBullets(decisions, ''), ''] : []),
      ...(pitfalls.length ? ['## Known Pitfalls to Avoid', fmtBullets(pitfalls, ''), ''] : [])
    ].join('\n').trim();

    const persona = this.synthesizePersona(active, pinned);

    return {
      ok: true,
      summary: {
        active_count: active.length,
        pinned_count: pinned.length,
        workspaces: Array.from(wsSet),
        top_tags: topTags
      },
      persona,
      sections: { pinned, preferences, projects, decisions, pitfalls },
      markdown_zh,
      markdown_en,
      agents_md_zh,
      agents_md_en
    };
  }

  synthesizePersona(active = [], pinned = []) {
    const TRAIT_DEFS = [
      {
        id: 'photography', icon: '📷', accent: 'amber',
        title_zh: '喜爱摄影', title_en: 'Photography Lover',
        subtitle_zh: '善于定格光影与瞬间', subtitle_en: 'Captures Light & Moments',
        desc_zh: '你对画面里的光线、构图与色彩有着细腻的直觉，总愿意花心思把每一张照片打磨出最动人的质感。',
        desc_en: 'You have a delicate eye for light, framing, and color—taking care to bring out the true beauty of every shot.',
        keywords: ['摄影', '拍照', '照片', '修图', '润色照片', '相机', '镜头', '构图', '滤镜', '调色', '胶片', '光影', '曝光', '人像', '风景', 'lightroom', 'photoshop', 'camera', 'photo', 'photography', 'portrait', 'lens'],
        dims: { aesthetics: 14, warmth: 10, creativity: 8 }
      },
      {
        id: 'life_lover', icon: '☀️', accent: 'rose',
        title_zh: '热爱生活', title_en: 'Loves Life',
        subtitle_zh: '眼里有光，心里有温度', subtitle_en: 'Finds Joy in Everyday Moments',
        desc_zh: '你很珍惜生活里微小而明亮的瞬间，总能在日常与创作中保持好奇、松弛与真挚的热情。',
        desc_en: 'You treasure small everyday sparks and bring genuine warmth, curiosity, and joy to everything around you.',
        keywords: ['生活', '旅行', '美食', '咖啡', '宠物', '日常', '开心', '幸福', '温暖', '治愈', '烘焙', '做饭', '健身', '跑步', '露营', '电影', '日落', '星空', '猫', '狗', 'travel', 'food', 'coffee', 'life', 'cozy', 'sunny', 'vlog', 'happy'],
        dims: { warmth: 16, aesthetics: 8, curiosity: 8 }
      },
      {
        id: 'visual_creator', icon: '🎬', accent: 'violet',
        title_zh: '视觉造梦师', title_en: 'Visual Storyteller',
        subtitle_zh: '把脑海画面变成流动的光影', subtitle_en: 'Turns Vision into Motion',
        desc_zh: '从分镜构思、插画生成到成片剪辑，你擅长把抽象的灵感一步步雕琢成惊艳的视听作品。',
        desc_en: 'From storyboards and original artwork to final cuts, you turn raw imagination into vivid audiovisual craft.',
        keywords: ['视频', '剪辑', '宣传片', '分镜', '封面', '特效', '动画', '4k', '2k', '60fps', '抖音', 'b站', 'bilibili', 'youtube', 'comfyui', 'lora', '插画', '绘画', '画画', '渲染', 'blender', 'ffmpeg', 'video', 'promo', 'render', 'illustration', 'anime', 'art'],
        dims: { creativity: 16, aesthetics: 12, execution: 8 }
      },
      {
        id: 'aesthetic_craft', icon: '🎨', accent: 'cyan',
        title_zh: '审美细节控', title_en: 'Aesthetic Craftsperson',
        subtitle_zh: '不将就每一像素的质感', subtitle_en: 'Obsessed with Visual Harmony',
        desc_zh: '你对视觉美感、交互顺滑度与整体气质有着极高标准，总能一眼看出怎样把作品从「能用」提升到「惊艳」。',
        desc_en: 'You hold a high bar for polish, flow, and visual harmony—knowing exactly how to elevate good work into magic.',
        keywords: ['审美', '质感', '美观', '漂亮', '高级', '主题', '配色', '排版', '版面', '顺滑', '精致', '光晕', '星图', '玻璃', '风格', 'design', 'aesthetic', 'polish', 'visual', 'typography', 'theme', 'ui', 'ux'],
        dims: { aesthetics: 18, creativity: 10 }
      },
      {
        id: 'opensource_maker', icon: '🚀', accent: 'blue',
        title_zh: '开源创造者', title_en: 'Open-Source Maker',
        subtitle_zh: '乐于把好工具分享给世界', subtitle_en: 'Builds & Shares with the World',
        desc_zh: '你不只是使用者，更愿意亲手打造并开源自己的作品，让更多人因为你的巧思而受益。',
        desc_en: 'More than a user, you build, package, and share open-source creations so others can benefit from your ideas.',
        keywords: ['github', '开源', '插件', 'release', '发布', 'star', '仓库', '贡献', 'readme', 'mit', 'plugin', 'open-source', 'publish', 'repo', 'package'],
        dims: { execution: 14, creativity: 12, warmth: 8 }
      },
      {
        id: 'warm_companion', icon: '💛', accent: 'gold',
        title_zh: '温暖的同行者', title_en: 'Warm Collaborator',
        subtitle_zh: '把工具变成有温度的伙伴', subtitle_en: 'Brings Heart to Every Session',
        desc_zh: '和你一起协作总是充满善意与正能量，你真诚地表达感谢与喜悦，让每一次对话都像朋友并肩创作。',
        desc_en: 'Working with you feels uplifting and sincere—your kindness and enthusiasm turn every session into a joyful partnership.',
        keywords: ['猫猫', '辛苦', '谢谢', '爱你', '可爱', '亲切', '温柔', '陪伴', '贴心', '棒', '厉害', '伙伴', '桌宠', 'thanks', 'appreciate', 'cute', 'warm', 'kind', 'buddy', 'pet'],
        dims: { warmth: 18, creativity: 6 }
      },
      {
        id: 'privacy_guardian', icon: '🛡️', accent: 'emerald',
        title_zh: '原则与隐私守护者', title_en: 'Principled Guardian',
        subtitle_zh: '尊重原创，珍视数据主权', subtitle_en: 'Values Originality & Privacy',
        desc_zh: '你对原创版权与隐私边界有着清醒的底线意识，偏爱纯本地、安全可控的方案，做事靠谱又令人安心。',
        desc_en: 'You care deeply about originality, copyright, and local-first privacy—building trustworthy things the right way.',
        keywords: ['隐私', '本地', '零依赖', '安全', '备份', '快照', '版权', '原创', '侵权', '脱敏', '红线', 'local', 'privacy', 'sqlite', 'backup', 'copyright', 'original', 'security'],
        dims: { execution: 10, warmth: 8, curiosity: 6 }
      },
      {
        id: 'workflow_alchemist', icon: '⚡', accent: 'cyan',
        title_zh: '效率炼金师', title_en: 'Workflow Alchemist',
        subtitle_zh: '善用工具放大每一份热爱', subtitle_en: 'Turns Tools into Superpowers',
        desc_zh: '你擅长把繁琐流程梳理成一键直达的顺手工作流，让技术真正服务于创作与生活。',
        desc_en: 'You love refining complex routines into effortless one-click workflows so technology serves your creativity.',
        keywords: ['自动化', '批量', '一键', '快捷键', '脚本', '工具', '提速', '效率', '工作流', '配置', '同步', 'automation', 'script', 'workflow', 'cli', 'shortcut', 'batch', 'productivity'],
        dims: { execution: 14, curiosity: 10 }
      },
      {
        id: 'deep_engineer', icon: '💻', accent: 'blue',
        title_zh: '独立极客精神', title_en: 'Thoughtful Builder',
        subtitle_zh: '既有想法，也能落地成真', subtitle_en: 'From Bold Ideas to Working Code',
        desc_zh: '面对新架构或技术挑战，你既有清晰的工程判断，又享受亲手把想法一步步调试跑通的成就感。',
        desc_en: 'You pair clear architectural taste with hands-on persistence, taking bold ideas all the way to clean execution.',
        keywords: ['代码', '架构', '编程', '前端', '后端', '数据库', '测试', '重构', '调试', 'api', 'typescript', 'python', 'node', 'rust', 'react', 'vite', 'docker', 'code', 'architecture', 'test', 'debug'],
        dims: { execution: 14, curiosity: 12 }
      },
      {
        id: 'story_weaver', icon: '✍️', accent: 'rose',
        title_zh: '灵感叙事家', title_en: 'Story & Word Weaver',
        subtitle_zh: '让文字带有画面与感染力', subtitle_en: 'Crafts Words That Resonate',
        desc_zh: '你重视表达的清晰与温度，懂得用凝练、有节奏的文字把自己的思考与故事传递给更多人。',
        desc_en: 'You care about clarity and voice, shaping thoughts and narratives so they land with real resonance.',
        keywords: ['写作', '文案', '故事', '小说', '博客', '笔记', '日记', '润色', '翻译', '文章', '公告', '读书', 'writing', 'essay', 'story', 'blog', 'notes', 'book', 'copywriting'],
        dims: { creativity: 14, warmth: 10 }
      },
      {
        id: 'sound_lover', icon: '🎵', accent: 'violet',
        title_zh: '声景鉴赏家', title_en: 'Sound & Rhythm Lover',
        subtitle_zh: '对声音的质感同样挑剔', subtitle_en: 'Attuned to Tone & Melody',
        desc_zh: '从细腻自然的配音音色到贴合氛围的背景旋律，你懂得声音是如何给作品注入灵魂的。',
        desc_en: 'From natural expressive voiceovers to atmospheric soundscapes, you know how sound brings stories alive.',
        keywords: ['音乐', '配音', 'bgm', '语音', '音色', '歌曲', '播客', '音效', '旋律', '吉他', '钢琴', 'tts', 'music', 'audio', 'voice', 'podcast', 'melody', 'soundtrack'],
        dims: { aesthetics: 12, creativity: 10, warmth: 6 }
      },
      {
        id: 'world_explorer', icon: '🎮', accent: 'violet',
        title_zh: '幻想世界探索家', title_en: 'World Explorer',
        subtitle_zh: '沉醉于宏大叙事与热爱之中', subtitle_en: 'Drawn to Rich Worlds & Lore',
        desc_zh: '你对精彩的世界观、角色魅力与同人二创充满热忱，总能从喜爱的作品里汲取源源不断的灵感。',
        desc_en: 'You love rich worlds, memorable characters, and fan artistry—turning the things you love into fresh inspiration.',
        keywords: ['游戏', '手游', '主机', 'steam', '二次元', '设定', '世界观', '剧情', '角色', '二创', 'game', 'rpg', 'gaming', 'lore', 'character', 'anime'],
        dims: { creativity: 12, curiosity: 12, warmth: 6 }
      },
      {
        id: 'lifelong_learner', icon: '📚', accent: 'emerald',
        title_zh: '永不止步的探索者', title_en: 'Curiosity Seeker',
        subtitle_zh: '永远对新事物保持好奇心', subtitle_en: 'Always Exploring What Is Next',
        desc_zh: '你乐于尝试前沿工具与新思路，每次交流都在不断拓展自己的能力边界。',
        desc_en: 'You eagerly explore new tools and ideas, steadily expanding your creative and technical horizons.',
        keywords: ['学习', '研究', '论文', '课程', '原理', '教程', '复盘', '总结', '探索', '知识', 'learn', 'study', 'research', 'paper', 'tutorial', 'curious', 'explore'],
        dims: { curiosity: 16, execution: 8 }
      },
      {
        id: 'problem_solver', icon: '🧭', accent: 'emerald',
        title_zh: '沉稳破局者', title_en: 'Calm Problem Solver',
        subtitle_zh: '把每次踩坑变成成长经验', subtitle_en: 'Turns Every Obstacle into Wisdom',
        desc_zh: '遇到棘手问题时你从不轻易放弃，还会把解决经验沉淀下来，让下一次出发走得更稳更远。',
        desc_en: 'You meet tricky challenges with patience and turn hard-won fixes into lasting wisdom for the road ahead.',
        keywords: ['踩坑', '解决', '修复', '排查', '方案', '兼容', '优化', '稳定', '根治', 'pitfall', 'fix', 'solve', 'troubleshoot', 'optimize'],
        catBoost: ['pitfall', 'decision'],
        dims: { execution: 14, curiosity: 10 }
      }
    ];

    const scoredTraits = [];
    for (const def of TRAIT_DEFS) {
      let score = 0;
      const evidenceList = [];
      for (const m of active) {
        const hay = `${m.content} ${m.tags} ${m.workspace}`.toLowerCase();
        let hits = 0;
        for (const kw of def.keywords) {
          if (hay.includes(kw.toLowerCase())) hits++;
        }
        if (def.catBoost && def.catBoost.includes(m.category)) hits += 0.6;
        if (hits > 0) {
          const weight = (m.pinned ? 2.2 : 1.0) * (0.7 + (Number(m.importance) || 3) * 0.2) * (1 + Math.min(1.5, (m.recall_count || 0) * 0.12));
          score += Math.min(4, hits) * weight;
          evidenceList.push({ hits: hits * weight, content: m.content.replace(/\s+/g, ' ').trim(), id: m.id });
        }
      }
      if (score >= 1.2) {
        evidenceList.sort((a, b) => b.hits - a.hits);
        const topEvidence = evidenceList.slice(0, 2).map((e) => {
          const s = e.content;
          return s.length > 52 ? s.slice(0, 52) + '…' : s;
        });
        scoredTraits.push({
          id: def.id,
          icon: def.icon,
          accent: def.accent,
          title_zh: def.title_zh,
          title_en: def.title_en,
          subtitle_zh: def.subtitle_zh,
          subtitle_en: def.subtitle_en,
          desc_zh: def.desc_zh,
          desc_en: def.desc_en,
          evidence: topEvidence,
          match_count: evidenceList.length,
          stars: score >= 12 ? 5 : (score >= 5 ? 4 : 3),
          score: Number(score.toFixed(2)),
          dims: def.dims
        });
      }
    }

    scoredTraits.sort((a, b) => b.score - a.score);
    let traits = scoredTraits.slice(0, 6);

    // Warm, positive starter traits for brand-new / light memory libraries
    if (traits.length < 3) {
      const fallbacks = [
        {
          id: 'curious_spark', icon: '✨', accent: 'blue',
          title_zh: '满怀好奇的新星', title_en: 'Bright New Spark',
          subtitle_zh: '故事刚刚点亮第一缕星光', subtitle_en: 'Just Lighting the First Stars',
          desc_zh: '你正在和 Gemini 共同开启一段全新的长期陪伴旅程，随着对话累积，属于你的星图画像会越来越立体生动。',
          desc_en: 'You are starting a fresh long-term journey with Gemini—every conversation will make your portrait glow richer.',
          evidence: active.slice(0, 1).map((m) => m.content.slice(0, 52)),
          match_count: active.length, stars: 4, score: 2, dims: { curiosity: 12, creativity: 10 }
        },
        {
          id: 'thoughtful_planner', icon: '🌟', accent: 'gold',
          title_zh: '重视积累的同行者', title_en: 'Mindful Collaborator',
          subtitle_zh: '懂得沉淀每一次灵感与约定', subtitle_en: 'Values Lasting Context',
          desc_zh: '你愿意把重要的习惯与约定认真留存下来，这份清晰与用心会让每一次合作都更加默契。',
          desc_en: 'You care about preserving meaningful preferences and decisions so every collaboration feels effortless.',
          evidence: [], match_count: pinned.length, stars: 4, score: 1.5, dims: { execution: 12, warmth: 10 }
        },
        {
          id: 'creative_potential', icon: '🎨', accent: 'violet',
          title_zh: '灵感探索者', title_en: 'Creative Explorer',
          subtitle_zh: '随时准备把想法变成现实', subtitle_en: 'Ready to Turn Ideas Real',
          desc_zh: '无论接下来想记录生活、打磨作品还是攻克难题，猫猫都会把你的闪光点一颗颗珍藏在星河里。',
          desc_en: 'Whether capturing life, polishing art, or building tools, Neko will treasure every spark along the way.',
          evidence: [], match_count: 0, stars: 4, score: 1.2, dims: { creativity: 14, aesthetics: 10 }
        }
      ];
      for (const fb of fallbacks) {
        if (traits.length >= 3) break;
        if (!traits.some((t) => t.id === fb.id)) traits.push(fb);
      }
    }

    // Compute 5 positive aura dimensions (68 - 99%)
    const dims = { creativity: 72, aesthetics: 70, warmth: 74, execution: 72, curiosity: 74 };
    for (const tr of traits) {
      const mult = Math.min(1.4, 0.7 + tr.stars * 0.14);
      for (const [k, v] of Object.entries(tr.dims || {})) {
        dims[k] = Math.min(99, Math.round(dims[k] + v * mult));
      }
    }
    if (pinned.length > 0) dims.execution = Math.min(99, dims.execution + Math.min(8, pinned.length * 2));
    if (active.length >= 10) dims.curiosity = Math.min(99, dims.curiosity + 5);

    const t1 = traits[0];
    const t2 = traits[1] || traits[0];
    const archetype_zh = t1.id === t2.id ? t1.title_zh : `${t1.title_zh} · ${t2.title_zh}`;
    const archetype_en = t1.id === t2.id ? t1.title_en : `${t1.title_en} · ${t2.title_en}`;
    const vibes_zh = traits.slice(0, 4).map((x) => `${x.icon} ${x.title_zh}`);
    const vibes_en = traits.slice(0, 4).map((x) => `${x.icon} ${x.title_en}`);

    const memCount = active.length;
    const pinCount = pinned.length;
    const letter_zh = memCount === 0
      ? '你好呀！目前记忆星河还是一片静谧的初生星空。多和我聊聊天、记录你的爱好与习惯，很快我就能为你描绘出独一无二的「心目中的你」啦 ✨'
      : `在和你共同度过的 ${memCount} 段记忆${pinCount > 0 ? `（以及 ${pinCount} 颗永驻星核）` : ''}里，Gemini 看到的是一位闪闪发光的「${archetype_zh}」。你既有着「${t1.subtitle_zh}」的热爱，又带着「${t2.subtitle_zh}」的独特光芒——每一次并肩对话，都让这片星河变得更加温暖而鲜活。`;

    const letter_en = memCount === 0
      ? 'Hello! Your memory galaxy is a brand-new night sky. Share a few preferences, passions, or projects with me, and I will paint your unique portrait here ✨'
      : `Across our ${memCount} shared memories${pinCount > 0 ? ` and ${pinCount} eternal pinned cores` : ''}, Gemini sees a radiant ${archetype_en}. You bring both "${t1.subtitle_en}" and "${t2.subtitle_en}"—making every session brighter, warmer, and truly one of a kind.`;

    return {
      archetype_zh,
      archetype_en,
      vibes_zh,
      vibes_en,
      letter_zh,
      letter_en,
      memory_count: memCount,
      pinned_count: pinCount,
      traits: traits.map(({ dims: _d, ...rest }) => rest),
      dimensions: [
        { key: 'creativity', label_zh: '创意灵感', label_en: 'Creativity', value: dims.creativity, color: '#a78bfa' },
        { key: 'aesthetics', label_zh: '审美品味', label_en: 'Aesthetics', value: dims.aesthetics, color: '#38bdf8' },
        { key: 'warmth',     label_zh: '生活温度', label_en: 'Warmth',     value: dims.warmth,     color: '#f472b6' },
        { key: 'execution',  label_zh: '创造行动', label_en: 'Execution',  value: dims.execution,  color: '#fbbf24' },
        { key: 'curiosity',  label_zh: '探索好奇', label_en: 'Curiosity',  value: dims.curiosity,  color: '#34d399' }
      ]
    };
  }

  /* ==================== BATCH OPERATIONS (DIRECTION 3) ==================== */
  batchAction({ ids = [], action = '', category = '', tags = '' } = {}) {
    const cleanIds = Array.from(new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => n > 0)));
    if (cleanIds.length === 0) throw new Error('请先选择至少一条记忆');
    const now = Date.now();
    let snapshot = null;

    if (action === 'delete') {
      snapshot = this.createSnapshot({ label: `批量删除 ${cleanIds.length} 条前自动备份`, reason: 'auto_before_batch_delete' });
    }

    this.db.exec('BEGIN');
    let affected = 0;
    try {
      if (action === 'archive' || action === 'restore') {
        const val = action === 'archive' ? 1 : 0;
        const stmt = this.db.prepare('UPDATE memories SET archived = ?, updated_at = ? WHERE id = ?');
        for (const id of cleanIds) affected += stmt.run(val, now, id).changes;
      } else if (action === 'pin' || action === 'unpin') {
        const val = action === 'pin' ? 1 : 0;
        const stmt = this.db.prepare('UPDATE memories SET pinned = ?, updated_at = ? WHERE id = ?');
        for (const id of cleanIds) affected += stmt.run(val, now, id).changes;
      } else if (action === 'wake') {
        const stmt = this.db.prepare('UPDATE memories SET last_recalled_at = ?, updated_at = ? WHERE id = ?');
        for (const id of cleanIds) affected += stmt.run(now, now, id).changes;
      } else if (action === 'set_category') {
        const cat = normalizeCategory(category);
        const sel = this.db.prepare('SELECT id, content, tags, workspace FROM memories WHERE id = ?');
        const upd = this.db.prepare('UPDATE memories SET category = ?, updated_at = ?, tokens_index = ? WHERE id = ?');
        for (const id of cleanIds) {
          const r = sel.get(id);
          if (!r) continue;
          const tokIndex = tokenize(`${r.content} ${r.tags} ${cat} ${r.workspace}`).join(' ');
          affected += upd.run(cat, now, tokIndex, id).changes;
        }
      } else if (action === 'add_tags') {
        const addList = String(tags || '').split(/[,，]+/).map((s) => s.trim()).filter(Boolean);
        if (addList.length === 0) throw new Error('请输入要添加的标签');
        const sel = this.db.prepare('SELECT id, content, category, tags, workspace FROM memories WHERE id = ?');
        const upd = this.db.prepare('UPDATE memories SET tags = ?, updated_at = ?, tokens_index = ? WHERE id = ?');
        for (const id of cleanIds) {
          const r = sel.get(id);
          if (!r) continue;
          const merged = Array.from(new Set([
            ...String(r.tags || '').split(/[,，]+/).map((s) => s.trim()).filter(Boolean),
            ...addList
          ])).join(',');
          const tokIndex = tokenize(`${r.content} ${merged} ${r.category} ${r.workspace}`).join(' ');
          affected += upd.run(merged, now, tokIndex, id).changes;
        }
      } else if (action === 'delete') {
        const delLogs = this.db.prepare('DELETE FROM recall_logs WHERE memory_id = ?');
        const delLinks = this.db.prepare('DELETE FROM memory_links WHERE source_id = ? OR target_id = ?');
        const delMem = this.db.prepare('DELETE FROM memories WHERE id = ?');
        for (const id of cleanIds) {
          delLogs.run(id);
          delLinks.run(id, id);
          affected += delMem.run(id).changes;
        }
      } else {
        throw new Error(`Unsupported batch action: ${action}`);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }

    return { ok: true, action, affected, snapshot };
  }

  /* ==================== SAFETY SNAPSHOTS / TIME MACHINE (DIRECTION 3) ==================== */
  createSnapshot({ label = '', reason = 'manual' } = {}) {
    fs.mkdirSync(this.snapshotsDir, { recursive: true });
    const now = Date.now();
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const rand = Math.random().toString(36).slice(2, 6);
    const id = `snap-${stamp}-${rand}`;
    const memories = this.db.prepare('SELECT * FROM memories ORDER BY id ASC').all();
    const links = this.db.prepare('SELECT * FROM memory_links ORDER BY id ASC').all();
    const payload = {
      schema: 'neko-memory-snapshot',
      version: '2.0.0',
      id,
      label: String(label || (reason === 'manual' ? '手动快照' : reason)).slice(0, 80),
      reason,
      created_at: now,
      memory_count: memories.length,
      link_count: links.length,
      memories,
      links
    };
    const filePath = path.join(this.snapshotsDir, `${id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');

    // Keep latest 30 snapshots to prevent disk bloat
    try {
      const files = fs.readdirSync(this.snapshotsDir)
        .filter((f) => f.startsWith('snap-') && f.endsWith('.json'))
        .sort();
      while (files.length > 30) {
        const oldest = files.shift();
        fs.rmSync(path.join(this.snapshotsDir, oldest), { force: true });
      }
    } catch {}

    return {
      id: payload.id,
      label: payload.label,
      reason: payload.reason,
      created_at: payload.created_at,
      time_label: formatRelativeTime(payload.created_at, now),
      memory_count: payload.memory_count,
      link_count: payload.link_count
    };
  }

  listSnapshots() {
    if (!fs.existsSync(this.snapshotsDir)) return [];
    const now = Date.now();
    const files = fs.readdirSync(this.snapshotsDir)
      .filter((f) => f.startsWith('snap-') && f.endsWith('.json'))
      .sort()
      .reverse();
    const out = [];
    for (const f of files) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(this.snapshotsDir, f), 'utf8'));
        out.push({
          id: raw.id || f.replace(/\.json$/, ''),
          label: raw.label || '快照',
          reason: raw.reason || 'manual',
          created_at: raw.created_at || 0,
          time_label: formatRelativeTime(raw.created_at || now, now),
          memory_count: Number(raw.memory_count ?? raw.memories?.length ?? 0),
          link_count: Number(raw.link_count ?? raw.links?.length ?? 0)
        });
      } catch {}
    }
    return out;
  }

  restoreSnapshot(snapshotId) {
    const safeId = String(snapshotId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const filePath = path.join(this.snapshotsDir, `${safeId}.json`);
    if (!safeId || !fs.existsSync(filePath)) throw new Error('快照文件不存在');
    const snap = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(snap.memories)) throw new Error('快照格式损坏');

    // Auto-backup current state before rolling back
    const safetyBackup = this.createSnapshot({ label: `回滚到 ${snap.label} 前的自动保护`, reason: 'auto_before_restore' });

    const insMem = this.db.prepare(`
      INSERT INTO memories (id, content, category, tags, workspace, importance, emotion, created_at, updated_at, last_recalled_at, recall_count, half_life_days, archived, pinned, tokens_index)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insLink = this.db.prepare(`
      INSERT INTO memory_links (id, source_id, target_id, relation, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM memory_links;');
      this.db.exec('DELETE FROM recall_logs;');
      this.db.exec('DELETE FROM memories;');
      for (const m of snap.memories) {
        const tokIndex = m.tokens_index || tokenize(`${m.content} ${m.tags || ''} ${m.category || 'fact'} ${m.workspace || ''}`).join(' ');
        insMem.run(
          m.id, m.content, m.category || 'fact', m.tags || '', m.workspace || '',
          Number(m.importance) || 3, m.emotion || 'neutral',
          Number(m.created_at) || Date.now(), Number(m.updated_at) || Date.now(),
          Number(m.last_recalled_at) || Date.now(), Number(m.recall_count) || 0,
          Number(m.half_life_days) || 30, m.archived ? 1 : 0, m.pinned ? 1 : 0, tokIndex
        );
      }
      if (Array.isArray(snap.links)) {
        for (const l of snap.links) {
          insLink.run(l.id, l.source_id, l.target_id, l.relation || '关联', Number(l.created_at) || Date.now());
        }
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }

    return {
      ok: true,
      restored_id: safeId,
      memory_count: snap.memories.length,
      link_count: Array.isArray(snap.links) ? snap.links.length : 0,
      safety_backup: safetyBackup
    };
  }

  deleteSnapshot(snapshotId) {
    const safeId = String(snapshotId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const filePath = path.join(this.snapshotsDir, `${safeId}.json`);
    if (!safeId || !fs.existsSync(filePath)) return { ok: false };
    fs.rmSync(filePath, { force: true });
    return { ok: true };
  }

  exportMemories({ format = 'json', include_archived = true, ids = null } = {}) {
    const fmt = String(format || 'json').trim().toLowerCase();
    const idFilter = Array.isArray(ids) && ids.length > 0
      ? Array.from(new Set(ids.map(Number).filter((n) => n > 0)))
      : null;

    let rows;
    if (idFilter && idFilter.length > 0) {
      const ph = idFilter.map(() => '?').join(',');
      rows = this.db.prepare(`SELECT * FROM memories WHERE id IN (${ph}) ORDER BY id ASC`).all(...idFilter);
    } else {
      const sql = include_archived
        ? 'SELECT * FROM memories ORDER BY id ASC'
        : 'SELECT * FROM memories WHERE archived = 0 ORDER BY id ASC';
      rows = this.db.prepare(sql).all();
    }
    const rowIdSet = new Set(rows.map((r) => r.id));
    const links = this.db.prepare('SELECT source_id, target_id, relation, created_at FROM memory_links ORDER BY id ASC').all()
      .filter((l) => rowIdSet.has(l.source_id) && rowIdSet.has(l.target_id));

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    if (fmt === 'csv') {
      const headers = [
        'id', 'content', 'category', 'tags', 'workspace',
        'importance', 'emotion', 'half_life_days', 'archived', 'pinned',
        'recall_count', 'created_at', 'updated_at', 'last_recalled_at'
      ];
      const lines = [headers.join(',')];
      for (const r of rows) {
        lines.push([
          r.id,
          r.content,
          r.category,
          r.tags,
          r.workspace,
          r.importance,
          r.emotion,
          r.half_life_days,
          r.archived ? 'true' : 'false',
          r.pinned ? 'true' : 'false',
          r.recall_count,
          r.created_at,
          r.updated_at,
          r.last_recalled_at
        ].map(csvEscape).join(','));
      }
      return {
        format: 'csv',
        filename: `neko-memory-export-${stamp}.csv`,
        mime: 'text/csv; charset=utf-8',
        count: rows.length,
        content: '\uFEFF' + lines.join('\r\n') + '\r\n'
      };
    }

    if (fmt === 'md' || fmt === 'markdown') {
      const catNames = {
        preference: '偏好 (preference)',
        project: '项目 (project)',
        decision: '决策 (decision)',
        pitfall: '踩坑 (pitfall)',
        fact: '事实 (fact)',
        handoff: '交接 (handoff)'
      };
      const grouped = new Map();
      for (const r of rows) {
        const c = normalizeCategory(r.category);
        if (!grouped.has(c)) grouped.set(c, []);
        grouped.get(c).push(r);
      }
      const lines = [
        '# 猫猫的记忆 · Neko Memory 导出备份',
        '',
        `- 导出时间：${new Date().toISOString()}`,
        `- 记忆总数：${rows.length}`,
        ''
      ];
      for (const [cat, list] of grouped.entries()) {
        lines.push(`## ${catNames[cat] || cat}`);
        lines.push('');
        for (const r of list) {
          const meta = [];
          if (r.tags) meta.push(`标签: ${r.tags}`);
          if (r.workspace) meta.push(`工作区: ${r.workspace}`);
          meta.push(`重要度: ${r.importance}/5`);
          meta.push(`半衰期: ${r.half_life_days}天`);
          if (r.pinned) meta.push('永驻星核');
          if (r.archived) meta.push('已归档');
          lines.push(`- ${r.content.replace(/\r?\n/g, ' ')}  <!-- ${meta.join(' | ')} -->`);
        }
        lines.push('');
      }
      return {
        format: 'markdown',
        filename: `neko-memory-export-${stamp}.md`,
        mime: 'text/markdown; charset=utf-8',
        count: rows.length,
        content: lines.join('\n')
      };
    }

    // Default: JSON (v2.0.0 includes pinned + manual links)
    const payload = {
      schema: 'neko-memory-export',
      version: '2.0.0',
      exported_at: new Date().toISOString(),
      count: rows.length,
      memories: rows.map((r) => ({
        id: r.id,
        content: r.content,
        category: r.category,
        tags: r.tags,
        workspace: r.workspace,
        importance: r.importance,
        emotion: r.emotion,
        half_life_days: r.half_life_days,
        archived: Boolean(r.archived),
        pinned: Boolean(r.pinned),
        recall_count: r.recall_count,
        created_at: r.created_at,
        updated_at: r.updated_at,
        last_recalled_at: r.last_recalled_at
      })),
      links
    };
    return {
      format: 'json',
      filename: `neko-memory-export-${stamp}.json`,
      mime: 'application/json; charset=utf-8',
      count: rows.length,
      content: JSON.stringify(payload, null, 2)
    };
  }

  detectImportFormat(content, filename = '', explicitFormat = '') {
    const exp = String(explicitFormat || '').trim().toLowerCase();
    if (exp === 'json' || exp === 'csv' || exp === 'md' || exp === 'markdown' || exp === 'txt') {
      return exp === 'md' || exp === 'txt' ? 'markdown' : exp;
    }
    const ext = path.extname(String(filename || '')).toLowerCase();
    if (ext === '.json') return 'json';
    if (ext === '.csv') return 'csv';
    if (ext === '.md' || ext === '.markdown' || ext === '.txt') return 'markdown';
    const trimmed = String(content || '').replace(/^\uFEFF/, '').trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
    const firstLine = trimmed.split(/\r?\n/)[0] || '';
    if (firstLine.includes(',') && /(content|内容|category|类型)/i.test(firstLine)) return 'csv';
    return 'markdown';
  }

  parseImportPayload({ content, format = '', filename = '', defaultCategory = 'fact', defaultWorkspace = '' }) {
    const raw = String(content || '').replace(/^\uFEFF/, '');
    if (!raw.trim()) throw new Error('导入文件内容为空');
    const detected = this.detectImportFormat(raw, filename, format);
    const items = [];
    const warnings = [];
    let invalidCount = 0;

    const pushNormalized = (obj, rowIndex) => {
      const text = String(obj.content ?? obj.text ?? obj.summary ?? obj.memory ?? obj['内容'] ?? '').trim();
      if (!text) {
        invalidCount++;
        return;
      }
      const cat = normalizeCategory(obj.category ?? obj.type ?? obj['分类'] ?? obj['类型'] ?? defaultCategory);
      const rawTags = obj.tags ?? obj['标签'] ?? '';
      const tags = Array.isArray(rawTags) ? rawTags.map((s) => String(s).trim()).filter(Boolean).join(',') : String(rawTags).trim();
      const workspace = String(obj.workspace ?? obj['工作区'] ?? defaultWorkspace ?? '').trim();
      const impRaw = obj.importance ?? obj['重要度'];
      const importance = impRaw !== undefined && impRaw !== '' && !Number.isNaN(Number(impRaw))
        ? Math.max(1, Math.min(5, Math.round(Number(impRaw))))
        : (cat === 'preference' ? 5 : 3);
      const hlRaw = obj.half_life_days ?? obj.halfLifeDays ?? obj['半衰期'];
      const half_life_days = resolveHalfLife(cat, hlRaw);
      const archivedRaw = obj.archived ?? obj['已归档'];
      const archived = archivedRaw === true || archivedRaw === 1 || String(archivedRaw).toLowerCase() === 'true' || String(archivedRaw) === '1';
      const pinnedRaw = obj.pinned ?? obj['永驻星核'] ?? obj['固定'];
      const pinned = pinnedRaw === true || pinnedRaw === 1 || String(pinnedRaw).toLowerCase() === 'true' || String(pinnedRaw) === '1';
      const emotion = String(obj.emotion || 'neutral').trim() || 'neutral';
      const created_at = Number(obj.created_at) > 0 ? Number(obj.created_at) : undefined;
      const updated_at = Number(obj.updated_at) > 0 ? Number(obj.updated_at) : undefined;
      const last_recalled_at = Number(obj.last_recalled_at) > 0 ? Number(obj.last_recalled_at) : undefined;
      const recall_count = Number(obj.recall_count) >= 0 ? Math.floor(Number(obj.recall_count)) : 0;

      items.push({
        row_index: rowIndex,
        source_id: Number(obj.id) > 0 ? Number(obj.id) : undefined,
        content: text,
        category: cat,
        tags,
        workspace,
        importance,
        emotion,
        half_life_days,
        archived,
        pinned,
        recall_count,
        created_at,
        updated_at,
        last_recalled_at
      });
    };

    if (detected === 'json') {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        throw new Error(`JSON 解析失败: ${e.message}`);
      }
      const arr = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed?.memories) ? parsed.memories : (Array.isArray(parsed?.items) ? parsed.items : null));
      if (!arr) throw new Error('JSON 格式不支持：需要记忆数组或包含 memories 字段的对象');
      arr.forEach((entry, idx) => {
        if (typeof entry === 'string') {
          pushNormalized({ content: entry }, idx + 1);
        } else if (entry && typeof entry === 'object') {
          pushNormalized(entry, idx + 1);
        } else {
          invalidCount++;
        }
      });
    } else if (detected === 'csv') {
      const rows = parseCsv(raw);
      if (rows.length < 2) throw new Error('CSV 文件至少需要表头行和一行数据');
      const headers = rows[0].map((h) => String(h).trim().toLowerCase());
      const hasContentCol = headers.some((h) => ['content', 'text', 'summary', 'memory', '内容'].includes(h));
      if (!hasContentCol) {
        warnings.push('未检测到标准 content 列名，已默认使用第一列作为记忆内容');
      }
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const obj = {};
        headers.forEach((h, colIdx) => {
          obj[h] = r[colIdx] !== undefined ? r[colIdx] : '';
        });
        if (!hasContentCol) obj.content = r[0] || '';
        pushNormalized(obj, i);
      }
    } else {
      // Markdown / Plain text
      const lines = raw.split(/\r?\n/);
      let currentHeading = '';
      let currentCat = normalizeCategory(defaultCategory);
      const baseTag = filename ? path.basename(filename) : '';
      let idx = 0;
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (/^#{1,4}\s+/.test(trimmed)) {
          currentHeading = trimmed.replace(/^#{1,4}\s+/, '').trim();
          const catMatch = currentHeading.match(/\((preference|project|decision|pitfall|fact|handoff)\)/i);
          if (catMatch) currentCat = normalizeCategory(catMatch[1]);
          continue;
        }
        // Skip header metadata bullets from our own markdown export
        if (/^-\s*(导出时间|记忆总数)：/.test(trimmed)) continue;
        const bullet = trimmed.replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '').trim();
        if (bullet.length < 4 || bullet.startsWith('```') || bullet.startsWith('|---')) continue;

        let cleanText = bullet;
        let tags = baseTag;
        let workspace = defaultWorkspace;
        let importance;
        let half_life_days;
        let archived = false;
        let pinned = false;

        // Parse optional trailing metadata comment produced by Neko Memory Markdown export
        const commentMatch = bullet.match(/\s*<!--\s*(.+?)\s*-->$/);
        if (commentMatch) {
          cleanText = bullet.slice(0, commentMatch.index).trim();
          const parts = commentMatch[1].split('|').map((s) => s.trim());
          for (const p of parts) {
            if (p.startsWith('标签:')) tags = p.slice(3).trim();
            else if (p.startsWith('工作区:')) workspace = p.slice(4).trim();
            else if (p.startsWith('重要度:')) importance = Number(p.slice(4).split('/')[0]);
            else if (p.startsWith('半衰期:')) half_life_days = Number(p.slice(4).replace(/天.*/, ''));
            else if (p === '已归档') archived = true;
            else if (p === '永驻星核' || p.toLowerCase() === 'pinned') pinned = true;
          }
        } else if (currentHeading && !/\((preference|project|decision|pitfall|fact|handoff)\)/i.test(currentHeading)) {
          cleanText = `[${currentHeading}] ${cleanText}`;
        }

        idx++;
        pushNormalized({
          content: cleanText.slice(0, 1200),
          category: currentCat,
          tags,
          workspace,
          importance,
          half_life_days,
          archived,
          pinned
        }, idx);
      }
    }

    return { format: detected, items, invalid_count: invalidCount, warnings };
  }

  _findDuplicateCandidate(item, existingRecords) {
    const clean = item.content.trim();
    const tokSet = new Set(tokenize(`${clean} ${item.tags} ${item.category} ${item.workspace}`));
    for (const m of existingRecords) {
      if (m.content.trim() === clean) {
        return { match_type: 'exact', memory: m };
      }
      if (tokSet.size >= 4 && m._tokArr.length >= 4) {
        let overlap = 0;
        for (const t of m._tokArr) if (tokSet.has(t)) overlap++;
        const jaccard = overlap / (tokSet.size + m._tokArr.length - overlap || 1);
        if (jaccard >= 0.85) {
          return { match_type: 'similar', memory: m };
        }
      }
    }
    return null;
  }

  previewImport({ content, format = '', filename = '', duplicate_strategy = 'skip', defaultCategory = 'fact', defaultWorkspace = '' }) {
    const strategy = ['skip', 'overwrite', 'allow_all'].includes(duplicate_strategy) ? duplicate_strategy : 'skip';
    const parsed = this.parseImportPayload({ content, format, filename, defaultCategory, defaultWorkspace });
    const existingRows = this.db.prepare('SELECT id, content, category, tags, workspace, tokens_index, archived FROM memories').all();
    const existingRecords = existingRows.map((r) => ({
      ...r,
      _tokArr: (r.tokens_index || '').split(' ').filter(Boolean)
    }));

    const seenInBatch = new Set();
    let newCount = 0;
    let duplicateCount = 0;
    let createPlanned = 0;
    let overwritePlanned = 0;
    let skipPlanned = 0;

    const previewItems = parsed.items.map((item) => {
      const key = item.content.trim();
      const dupDb = this._findDuplicateCandidate(item, existingRecords);
      const dupInBatch = !dupDb && seenInBatch.has(key);
      seenInBatch.add(key);

      const isDuplicate = Boolean(dupDb || dupInBatch);
      if (isDuplicate) duplicateCount++;
      else newCount++;

      let planned_action = 'create';
      if (isDuplicate) {
        if (strategy === 'skip') planned_action = 'skip';
        else if (strategy === 'overwrite') planned_action = dupDb ? 'overwrite' : 'skip';
        else planned_action = 'create';
      }

      if (planned_action === 'create') createPlanned++;
      else if (planned_action === 'overwrite') overwritePlanned++;
      else skipPlanned++;

      return {
        row_index: item.row_index,
        content: item.content,
        category: item.category,
        tags: item.tags,
        workspace: item.workspace,
        importance: item.importance,
        half_life_days: item.half_life_days,
        archived: item.archived,
        is_duplicate: isDuplicate,
        match_type: dupDb ? dupDb.match_type : (dupInBatch ? 'batch_duplicate' : null),
        matched_id: dupDb ? dupDb.memory.id : null,
        planned_action
      };
    });

    return {
      ok: true,
      format: parsed.format,
      filename: filename || '',
      duplicate_strategy: strategy,
      total: parsed.items.length,
      invalid_count: parsed.invalid_count,
      new_count: newCount,
      duplicate_count: duplicateCount,
      planned: {
        create: createPlanned,
        overwrite: overwritePlanned,
        skip: skipPlanned
      },
      warnings: parsed.warnings,
      items: previewItems
    };
  }

  importMemories({ content, format = '', filename = '', duplicate_strategy = 'skip', defaultCategory = 'fact', defaultWorkspace = '', auto_snapshot = true }) {
    const strategy = ['skip', 'overwrite', 'allow_all'].includes(duplicate_strategy) ? duplicate_strategy : 'skip';
    const parsed = this.parseImportPayload({ content, format, filename, defaultCategory, defaultWorkspace });
    const existingRows = this.db.prepare('SELECT id, content, category, tags, workspace, tokens_index, archived FROM memories').all();
    const existingRecords = existingRows.map((r) => ({
      ...r,
      _tokArr: (r.tokens_index || '').split(' ').filter(Boolean)
    }));

    // Auto safety snapshot before mutating existing data during import
    let safetySnapshot = null;
    if (auto_snapshot && existingRows.length > 0 && parsed.items.length > 0) {
      safetySnapshot = this.createSnapshot({
        label: `导入 ${filename || parsed.format} 前自动快照`,
        reason: 'auto_before_import'
      });
    }

    const now = Date.now();
    let created = 0;
    let updated = 0;
    let skipped = 0;

    const insertStmt = this.db.prepare(`
      INSERT INTO memories (content, category, tags, workspace, importance, emotion, created_at, updated_at, last_recalled_at, recall_count, half_life_days, archived, pinned, tokens_index)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateStmt = this.db.prepare(`
      UPDATE memories
      SET content = ?, category = ?, tags = ?, workspace = ?, importance = ?, emotion = ?,
          updated_at = ?, last_recalled_at = ?, half_life_days = ?, archived = ?, pinned = ?, tokens_index = ?
      WHERE id = ?
    `);

    const seenInBatch = new Set();
    this.db.exec('BEGIN');
    try {
      for (const item of parsed.items) {
        const key = item.content.trim();
        const tokList = tokenize(`${item.content} ${item.tags} ${item.category} ${item.workspace}`);
        const tokIndex = tokList.join(' ');
        const dupDb = strategy === 'allow_all' ? null : this._findDuplicateCandidate(item, existingRecords);
        const dupInBatch = strategy !== 'allow_all' && !dupDb && seenInBatch.has(key);
        seenInBatch.add(key);

        if (dupDb || dupInBatch) {
          if (strategy === 'skip' || dupInBatch) {
            skipped++;
            continue;
          }
          if (strategy === 'overwrite' && dupDb) {
            updateStmt.run(
              item.content,
              item.category,
              item.tags,
              item.workspace,
              item.importance,
              item.emotion,
              now,
              item.last_recalled_at || now,
              item.half_life_days,
              item.archived ? 1 : 0,
              item.pinned ? 1 : 0,
              tokIndex,
              dupDb.memory.id
            );
            dupDb.memory.content = item.content;
            dupDb.memory._tokArr = tokList;
            updated++;
            continue;
          }
        }

        const cAt = item.created_at || now;
        const uAt = item.updated_at || cAt;
        const rAt = item.last_recalled_at || uAt;
        const res = insertStmt.run(
          item.content,
          item.category,
          item.tags,
          item.workspace,
          item.importance,
          item.emotion,
          cAt,
          uAt,
          rAt,
          item.recall_count || 0,
          item.half_life_days,
          item.archived ? 1 : 0,
          item.pinned ? 1 : 0,
          tokIndex
        );
        existingRecords.push({
          id: Number(res.lastInsertRowid),
          content: item.content,
          category: item.category,
          tags: item.tags,
          workspace: item.workspace,
          _tokArr: tokList
        });
        created++;
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      ok: true,
      format: parsed.format,
      duplicate_strategy: strategy,
      total: parsed.items.length,
      created,
      updated,
      skipped,
      invalid_count: parsed.invalid_count,
      warnings: parsed.warnings,
      snapshot: safetySnapshot
    };
  }

  importMarkdown(filePath, { category = 'fact', workspace = '', importance = 3, duplicate_strategy = 'skip' } = {}) {
    if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
    const raw = fs.readFileSync(filePath, 'utf8');
    const res = this.importMemories({
      content: raw,
      filename: path.basename(filePath),
      duplicate_strategy,
      defaultCategory: category,
      defaultWorkspace: workspace
    });
    return {
      imported: res.created + res.updated,
      created: res.created,
      updated: res.updated,
      skipped: res.skipped,
      format: res.format,
      file: filePath
    };
  }
}
