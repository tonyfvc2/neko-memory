import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NekoMemoryStore, computeFreshness, tokenize, resolveHalfLife } from '../lib/memory-store.mjs';

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neko-memory-test-'));
  const dbPath = path.join(dir, 'memory.db');
  return { store: new NekoMemoryStore(dbPath), dir };
}

test('category default half-lives', () => {
  assert.equal(resolveHalfLife('preference'), 365);
  assert.equal(resolveHalfLife('decision'), 90);
  assert.equal(resolveHalfLife('pitfall'), 90);
  assert.equal(resolveHalfLife('project'), 60);
  assert.equal(resolveHalfLife('fact'), 30);
  assert.equal(resolveHalfLife('handoff'), 14);
  assert.equal(resolveHalfLife('preference', 180), 180);
});

test('freshness decay math', () => {
  const now = 1_700_000_000_000;
  assert.equal(computeFreshness(now, 30, now), 1);
  assert.ok(Math.abs(computeFreshness(now - 30 * 86400000, 30, now) - 0.5) < 1e-6);
  assert.ok(Math.abs(computeFreshness(now - 365 * 86400000, 365, now) - 0.5) < 1e-6);
});

test('Chinese and English tokenization', () => {
  const toks = tokenize('Antigravity 长期记忆星图配置');
  assert.ok(toks.includes('antigravity'));
  assert.ok(toks.includes('长期'));
  assert.ok(toks.includes('记忆'));
  assert.ok(toks.includes('星图'));
});

test('remember, deduplicate, recall, archive, and star map graph', () => {
  const { store, dir } = makeTempStore();
  try {
    const r1 = store.remember({ content: '用户喜欢用中文交流并称呼助手为猫猫', category: 'preference', tags: '偏好,称呼' });
    assert.equal(r1.action, 'created');
    assert.equal(r1.memory.half_life_days, 365);
    assert.equal(r1.memory.importance, 5);

    // Exact duplicate updates instead of creating a second row
    const r1Dup = store.remember({ content: '用户喜欢用中文交流并称呼助手为猫猫', category: 'preference', tags: '偏好,称呼' });
    assert.equal(r1Dup.action, 'updated');
    assert.equal(r1Dup.memory.id, r1.memory.id);

    const r2 = store.remember({ content: '前端项目使用 Vite 和 TypeScript，代码放在 src 目录', category: 'project', tags: '前端,配置' });
    const r3 = store.remember({ content: '踩坑记录：Windows 下前端构建需要配置 UTF-8 编码', category: 'pitfall', tags: '前端,Windows' });
    assert.equal(r2.memory.half_life_days, 60);
    assert.equal(r3.memory.half_life_days, 90);

    // Recall by Chinese query
    const hits = store.recall({ query: '用户喜欢什么称呼？' });
    assert.ok(hits.length >= 1);
    assert.equal(hits[0].id, r1.memory.id);

    // Star map graph links r2 and r3 via shared tag "前端"
    const graph = store.getGraph();
    assert.equal(graph.nodes.length, 3);
    assert.ok(graph.edges.some((e) => (e.source === r2.memory.id && e.target === r3.memory.id) || (e.source === r3.memory.id && e.target === r2.memory.id)));
    assert.ok(Array.isArray(graph.topics) && graph.topics.some((t) => t.label === '前端'));
    assert.equal(graph.nodes.find((n) => n.id === r1.memory.id).is_hub, true);

    // Archive hides from active recall
    store.archive(r1.memory.id, true);
    const hitsAfter = store.recall({ query: '用户喜欢什么称呼？' });
    assert.ok(!hitsAfter.some((h) => h.id === r1.memory.id));
  } finally {
    store.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('export and import round-trip for JSON, CSV, and Markdown with duplicate strategies', () => {
  const src = makeTempStore();
  const dst = makeTempStore();
  try {
    src.store.remember({
      content: '用户喜欢把项目放在 D:\\Projects\\my-app，含逗号,与"引号"测试',
      category: 'preference',
      tags: '偏好,路径',
      workspace: 'neko-memory'
    });
    const m2 = src.store.remember({
      content: '星图升级 v1.1 支持导出 JSON 和 CSV 备份',
      category: 'project',
      tags: '星图,导入导出',
      workspace: 'neko-memory'
    });
    src.store.archive(m2.memory.id, true);

    // 1. JSON export includes archived by default
    const jsonExp = src.store.exportMemories({ format: 'json', include_archived: true });
    assert.equal(jsonExp.count, 2);
    assert.equal(jsonExp.format, 'json');

    // Preview on empty destination
    const pre1 = dst.store.previewImport({ content: jsonExp.content, filename: jsonExp.filename, duplicate_strategy: 'skip' });
    assert.equal(pre1.total, 2);
    assert.equal(pre1.new_count, 2);
    assert.equal(pre1.duplicate_count, 0);
    assert.equal(pre1.planned.create, 2);

    // Commit JSON import
    const imp1 = dst.store.importMemories({ content: jsonExp.content, filename: jsonExp.filename, duplicate_strategy: 'skip' });
    assert.equal(imp1.created, 2);
    assert.equal(imp1.skipped, 0);

    // Re-import same JSON with 'skip' -> 0 created, 2 skipped
    const impSkip = dst.store.importMemories({ content: jsonExp.content, filename: jsonExp.filename, duplicate_strategy: 'skip' });
    assert.equal(impSkip.created, 0);
    assert.equal(impSkip.skipped, 2);

    // Re-import with 'overwrite' -> 2 updated
    const impOver = dst.store.importMemories({ content: jsonExp.content, filename: jsonExp.filename, duplicate_strategy: 'overwrite' });
    assert.equal(impOver.created, 0);
    assert.equal(impOver.updated, 2);

    // 2. CSV export & parse with quotes/commas and UTF-8 BOM
    const csvExp = src.store.exportMemories({ format: 'csv', include_archived: true });
    assert.ok(csvExp.content.startsWith('\uFEFF'));
    const csvPre = dst.store.previewImport({ content: csvExp.content, filename: csvExp.filename, duplicate_strategy: 'allow_all' });
    assert.equal(csvPre.format, 'csv');
    assert.equal(csvPre.total, 2);
    assert.equal(csvPre.items[0].content, '用户喜欢把项目放在 D:\\Projects\\my-app，含逗号,与"引号"测试');
    assert.equal(csvPre.planned.create, 2);

    // 3. Markdown export & parse
    const mdExp = src.store.exportMemories({ format: 'markdown', include_archived: true });
    const mdPre = dst.store.previewImport({ content: mdExp.content, filename: mdExp.filename, duplicate_strategy: 'skip' });
    assert.equal(mdPre.format, 'markdown');
    assert.equal(mdPre.total, 2);
    assert.equal(mdPre.duplicate_count, 2);
  } finally {
    src.store.db.close();
    dst.store.db.close();
    fs.rmSync(src.dir, { recursive: true, force: true });
    fs.rmSync(dst.dir, { recursive: true, force: true });
  }
});

test('v2.0 features: pin core, diagnostics/merge, profile, manual links, batch actions, and snapshots', () => {
  const { store, dir } = makeTempStore();
  try {
    // 1. Pin eternal core -> never decays even when old
    const m1 = store.remember({ content: '永远用简洁友好的中文回复并称呼猫猫', category: 'preference', tags: '核心,称呼', pinned: true });
    assert.equal(m1.memory.pinned, true);
    assert.equal(m1.memory.freshness_pct, 100);
    // Simulate 400 days old last_recalled_at -> still 100% because pinned!
    store.db.prepare('UPDATE memories SET last_recalled_at = ? WHERE id = ?').run(Date.now() - 400 * 86400000, m1.memory.id);
    assert.equal(store.getById(m1.memory.id).freshness_pct, 100);

    // 2. Fading memory detection + wake
    const mFade = store.remember({ content: '临时调试日志路径位于 logs/debug.log', category: 'fact', tags: '临时' });
    store.db.prepare('UPDATE memories SET last_recalled_at = ? WHERE id = ?').run(Date.now() - 90 * 86400000, mFade.memory.id);
    const diag1 = store.getDiagnostics({ fade_threshold: 30 });
    assert.ok(diag1.fading.some((x) => x.id === mFade.memory.id));
    store.wakeMemories([mFade.memory.id]);
    assert.equal(store.getById(mFade.memory.id).freshness_pct, 100);

    // 3. Duplicate pair detection + merge
    const mDupA = store.remember({ content: '构建前端项目时必须使用 Node 24 并启用 TypeScript 严格模式检查', category: 'project', tags: '构建,TS' });
    const mDupB = store.remember({ content: '前端项目构建需要使用 Node 24 与 TypeScript 严格模式检查配置', category: 'project', tags: '前端' });
    const diag2 = store.getDiagnostics({ similarity_threshold: 0.35 });
    assert.ok(diag2.duplicates.length >= 1);
    const merged = store.mergeDuplicates(mDupA.memory.id, mDupB.memory.id);
    assert.equal(merged.ok, true);
    assert.ok(merged.memory.tags.includes('前端'));
    assert.equal(store.getById(mDupB.memory.id).archived, 1);

    // 4. Manual link in star map graph
    const linkRes = store.addLink(m1.memory.id, mDupA.memory.id, '前置规范');
    assert.equal(linkRes.ok, true);
    const g = store.getGraph();
    assert.ok(g.edges.some((e) => e.manual === true && e.relation === '前置规范'));

    // 5. User profile card & AGENTS.md export
    const profile = store.getUserProfile();
    assert.equal(profile.ok, true);
    assert.equal(profile.sections.pinned.length, 1);
    assert.ok(profile.agents_md_zh.includes('永驻星核'));
    assert.ok(profile.agents_md_en.includes('Pinned Rules'));

    // 6. Batch actions + selected-only export + safety snapshot time machine
    const snap = store.createSnapshot({ label: 'v2 test checkpoint' });
    assert.ok(snap.id.startsWith('snap-'));
    const batchTag = store.batchAction({ ids: [m1.memory.id, mFade.memory.id], action: 'add_tags', tags: '批量标签' });
    assert.equal(batchTag.affected, 2);
    assert.ok(store.getById(mFade.memory.id).tags.includes('批量标签'));

    const selExp = store.exportMemories({ format: 'json', ids: [m1.memory.id] });
    assert.equal(selExp.count, 1);

    // Batch delete + rollback via snapshot!
    const beforeCount = store.getStats().active_count;
    store.batchAction({ ids: [mFade.memory.id], action: 'delete' });
    assert.equal(store.getById(mFade.memory.id), null);
    const restored = store.restoreSnapshot(snap.id);
    assert.equal(restored.ok, true);
    assert.ok(store.getById(mFade.memory.id) !== null);
    assert.equal(store.getStats().active_count, beforeCount);
  } finally {
    store.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v2.0 semantic positive persona engine (In Gemini\'s Eyes)', () => {
  const { dir, store } = makeTempStore();
  try {
    // Empty DB should still return warm, positive starter traits
    const emptyProfile = store.getUserProfile();
    assert.equal(emptyProfile.ok, true);
    assert.ok(emptyProfile.persona);
    assert.ok(emptyProfile.persona.traits.length >= 3);
    assert.equal(emptyProfile.persona.dimensions.length, 5);

    // Photography + Loves-Life memories
    store.remember({
      content: '经常让 Gemini 帮忙润色和调色周末拍摄的夕阳人像与胶片质感照片，偏好自然清透的构图与光影。',
      category: 'preference',
      tags: ['摄影', '修图', '调色'],
      importance: 5,
      pinned: true
    });
    store.remember({
      content: '非常热爱生活，喜欢周末去公园散步、打卡手冲咖啡店，记录下四季变换和旅途里的温暖日常小确幸。',
      category: 'preference',
      tags: ['生活', '咖啡', '旅行'],
      importance: 5
    });
    store.remember({
      content: '每次做完作品都很重视审美和交互细节，希望界面质感高级、动画顺滑。',
      category: 'decision',
      tags: ['审美', '设计'],
      importance: 4
    });

    const p = store.getUserProfile();
    assert.equal(p.ok, true);
    const ids = p.persona.traits.map((t) => t.id);
    assert.ok(ids.includes('photography'), `Expected photography trait, got: ${ids.join(', ')}`);
    assert.ok(ids.includes('life_lover'), `Expected life_lover trait, got: ${ids.join(', ')}`);

    const photoTrait = p.persona.traits.find((t) => t.id === 'photography');
    assert.equal(photoTrait.title_zh, '喜爱摄影');
    assert.ok(photoTrait.evidence.length >= 1);

    const lifeTrait = p.persona.traits.find((t) => t.id === 'life_lover');
    assert.equal(lifeTrait.title_zh, '热爱生活');
    assert.ok(lifeTrait.evidence.length >= 1);

    assert.ok(p.persona.letter_zh.includes('Gemini'));
    assert.ok(p.persona.letter_en.includes('Gemini'));
    assert.ok(p.persona.dimensions.every((d) => d.value >= 68 && d.value <= 99));
  } finally {
    store.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sets SQLite busy_timeout for concurrent WAL access', () => {
  const { store, dir } = makeTempStore();
  try {
    const row = store.db.prepare('PRAGMA busy_timeout;').get();
    assert.equal(row.timeout, 5000);
  } finally {
    store.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
