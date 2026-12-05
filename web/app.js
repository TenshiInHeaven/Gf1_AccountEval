'use strict';

/* ------------------------------------------------------------------ */
/* Constants / state                                                   */
/* ------------------------------------------------------------------ */
const STORAGE_KEY = 'gf-account-forge-snapshot-v1';
const FAVORITES_KEY = 'gf-account-forge-favorites-v1';
const TIERS_KEY = 'gf-account-forge-tiers-v1';
const ANDROID_MODE = new URLSearchParams(location.search).get('mode') === 'android'
  || location.hostname === 'appassets.androidplatform.net';
const KIND_LABEL = { doll: '人形', fairy: '妖精', sangvis: '融合势力', component: '组件' };
const CODEX_KINDS = ['doll', 'fairy', 'sangvis', 'component'];
const TYPE_LABEL = { 1: 'HG', 2: 'SMG', 3: 'RF', 4: 'AR', 5: 'MG', 6: 'SG' };
const UNIT_TABS = new Set(['doll', 'fairy', 'sangvis']);
const TITLES = {
  dashboard: ['总览', '四维评分与下一步建议'],
  doll: ['人形', '仓库人形 / 三体人与常用好手'],
  fairy: ['妖精', '空降与战略妖精储备'],
  sangvis: ['融合势力', '铁血捕获单位'],
  equipment: ['装备', '目标个数 vs 当前个数'],
  components: ['组件', '机动装甲组件库 · 归海 / 秋水'],
  schemes: ['方案', '归海一图流 / 秋水各积分关卡'],
  settings: ['设置', '数据源 / 评分 / 快照'],
  json: ['JSON', '导入的账号 JSON'],
  current: ['当前', '当前账号概览'],
  codex: ['图鉴', '全量单位与拥有状态'],
};

const DATA = {
  codex: {}, tiers: {}, baseTiers: {}, equipmentItems: [], equipmentTargets: null, sample: null,
  equipmentActivities: null, components: null, vehicleCatalog: null,
  guihai: null, qiushui: null, componentCodex: null, buildInfo: null,
};
const state = {
  tab: 'dashboard',
  codexKind: 'doll',
  account: null,
  evaluation: null,
  codexByKind: { doll: [], fairy: [], sangvis: [] },
  codexByCode: { doll: new Map(), fairy: new Map(), sangvis: new Map() },
  alias: new Map(),
  tierLookup: {},
  equipment: null,
  equipmentActivity: '',
  rendered: false,
  favoriteOnly: false,
  favorites: new Set(),
  grid: {
    doll: makeGrid(true),
    fairy: makeGrid(true),
    sangvis: makeGrid(true),
    codex_doll: makeGrid(false),
    codex_fairy: makeGrid(false),
    codex_sangvis: makeGrid(false),
  },
};

function makeGrid(ownedOnly) {
  return { query: '', tiers: new Set(), ownedOnly, favoritesOnly: false, limit: 120, type: 0, sort: 'default' };
}

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[ⅠⅡⅢⅣⅤⅥ]/g, (char) => ({ 'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI' }[char]))
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function pct(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function groupBy(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

function tierClass(tierId) {
  return tierId === 'A-' ? 'Aminus' : tierId;
}

function tierBadge(tierId) {
  const cls = tierClass(tierId || 'C');
  return `<span class="tier-badge tier-${esc(cls)}">${esc(tierId || 'C')}</span>`;
}

function typeLabel(type) {
  return TYPE_LABEL[type] || '其他';
}

function avatarMarkup(item, name, className = 'unit-avatar') {
  const src = item && item.avatar ? item.avatar : '';
  const letter = esc((name || '?').slice(0, 2));
  if (!src) return `<div class="${className}"><span>${letter}</span></div>`;
  return `<div class="${className}"><span>${letter}</span><img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()"></div>`;
}

function toast(message) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { node.hidden = true; }, 2200);
}

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    state.favorites = new Set(raw ? JSON.parse(raw) : []);
  } catch (_error) {
    state.favorites = new Set();
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...state.favorites]));
  } catch (_error) { /* private mode */ }
}

function toggleFavorite(kind, code) {
  const key = `${kind}:${code}`;
  if (state.favorites.has(key)) state.favorites.delete(key);
  else state.favorites.add(key);
  saveFavorites();
}

/* ------------------------------------------------------------------ */
/* Data loading / indexes                                              */
/* ------------------------------------------------------------------ */
async function fetchJSON(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

async function loadData() {
  const [
    dolls, fairies, sangvis,
    dollTiers, fairyTiers, sangvisTiers,
    equipmentItems, equipmentTargets, equipmentActivities, sample,
    components, vehicleCatalog, guihai, qiushui, componentCodex, buildInfo,
  ] = await Promise.all([
    fetchJSON('data/codex/dolls.json'),
    fetchJSON('data/codex/fairies.json'),
    fetchJSON('data/codex/sangvis.json'),
    fetchJSON('data/tierlists/dolls.json'),
    fetchJSON('data/tierlists/fairies.json'),
    fetchJSON('data/tierlists/sangvis.json'),
    fetchJSON('data/equipment_items.json'),
    fetchJSON('data/equipment_targets.json'),
    fetchJSON('data/equipment_activities.json'),
    fetchJSON('data/sample_account.json'),
    fetchJSON('data/components.json'),
    fetchJSON('data/vehicle_components.json'),
    fetchJSON('data/guihai_weapons.json'),
    fetchJSON('data/qiushui_components.json'),
    fetchJSON('data/component_codex.json'),
    fetchJSON('data/build_info.json'),
  ]);
  DATA.codex = { doll: dolls, fairy: fairies, sangvis: sangvis };
  DATA.tiers = { doll: dollTiers, fairy: fairyTiers, sangvis: sangvisTiers };
  DATA.equipmentItems = equipmentItems;
  DATA.equipmentTargets = equipmentTargets;
  DATA.equipmentActivities = equipmentActivities;
  DATA.sample = sample;
  DATA.components = components;
  DATA.vehicleCatalog = vehicleCatalog;
  DATA.guihai = guihai;
  DATA.qiushui = qiushui;
  DATA.componentCodex = componentCodex;
  DATA.buildInfo = buildInfo;
  DATA.baseTiers = JSON.parse(JSON.stringify({ doll: dollTiers, fairy: fairyTiers, sangvis: sangvisTiers }));
  buildCodexIndexes();
  buildTierLookup();
  buildEquipmentIndex();
  buildComponentIndexes();
}

function buildCodexIndexes() {
  for (const kind of ['doll', 'fairy', 'sangvis']) {
    const items = (DATA.codex[kind] || []).map((row) => ({ ...row, kind }));
    const byCode = new Map();
    for (const item of items) {
      byCode.set(item.code, item);
      const keys = new Set([item.code, item.name, item.en_name, ...(item.aliases || [])].filter(Boolean));
      for (const key of keys) {
        const norm = normalize(key);
        if (!norm) continue;
        if (!state.alias.has(norm)) state.alias.set(norm, []);
        const bucket = state.alias.get(norm);
        if (!bucket.some((entry) => entry.kind === kind && entry.code === item.code)) bucket.push(item);
      }
    }
    state.codexByCode[kind] = byCode;
    if (kind === 'doll') {
      const baseByNorm = new Map(items.map((item) => [normalize(item.code), item]));
      state.codexByKind[kind] = items.filter((item) => {
        const norm = normalize(item.code);
        if (!norm.endsWith('mod')) return true;
        return !baseByNorm.has(norm.slice(0, -3));
      });
    } else {
      state.codexByKind[kind] = items;
    }
  }
}

function buildTierLookup() {
  for (const kind of ['doll', 'fairy', 'sangvis']) {
    const raw = DATA.tiers[kind];
    const tierById = new Map();
    for (const tier of raw.tiers || []) tierById.set(tier.id, tier);
    const codeTier = new Map();
    const nameTier = new Map();
    const codeRecommend = new Map();
    const nameRecommend = new Map();
    const codeFrame = new Map();
    const nameFrame = new Map();
    for (const entry of raw.entries || []) {
      const tierId = entry.tier || raw.default_tier || 'C';
      if (!tierById.has(tierId)) continue;
      const names = [entry.name, ...(entry.aliases || [])].filter(Boolean);
      const recommend = entry.recommend ? String(entry.recommend).toLowerCase() : '';
      const frame = entry.frame ? String(entry.frame) : '';
      for (const name of names) {
        const norm = normalize(name);
        if (norm) nameTier.set(norm, tierId);
        if (recommend) nameRecommend.set(norm, recommend);
        if (frame) nameFrame.set(norm, frame);
        for (const item of (state.alias.get(norm) || [])) {
          if (item.kind === kind) {
            codeTier.set(item.code, tierId);
            if (recommend) codeRecommend.set(item.code, recommend);
            if (frame) codeFrame.set(item.code, frame);
          }
        }
      }
      if (entry.code) {
        codeTier.set(entry.code, tierId);
        if (recommend) codeRecommend.set(entry.code, recommend);
        if (frame) codeFrame.set(entry.code, frame);
      }
    }
    const fallback = tierById.get(raw.default_tier || 'C') || tierById.values().next().value;
    state.tierLookup[kind] = {
      tierById, codeTier, nameTier, fallback, list: raw,
      codeRecommend, nameRecommend, codeFrame, nameFrame,
    };
  }
}

const RECOMMEND_RANK = { gold: 5, green: 4, blue: 3, white: 2, gray: 1 };

function recommendLevel(kind, code, name = '') {
  const lookup = state.tierLookup[kind];
  if (!lookup) return 'gray';
  const explicit = lookup.codeRecommend.get(code) || lookup.nameRecommend.get(normalize(name));
  if (explicit) return explicit;
  const tier = tierFor(kind, code, name);
  if (!tier) return 'gray';
  if (tier.id === 'SS') return 'gold';
  if (tier.id === 'S') {
    const frame = lookup.codeFrame.get(code) || lookup.nameFrame.get(normalize(name));
    return frame === 'A-' ? 'blue' : 'green';
  }
  if (tier.id === 'A-' || tier.id === 'A') return 'blue';
  if (tier.id === 'B') return 'white';
  return 'gray';
}

function recommendFor(kind, code, name = '') {
  return RECOMMEND_RANK[recommendLevel(kind, code, name)] || 0;
}

function findCodex(kind, code, name = '') {
  const byCode = state.codexByCode[kind];
  if (code && byCode.has(code)) return byCode.get(code);
  for (const key of [code, name]) {
    const norm = normalize(key);
    if (!norm) continue;
    const hits = state.alias.get(norm) || [];
    const found = hits.find((item) => item.kind === kind);
    if (found) return found;
  }
  return null;
}

function tierFor(kind, code, name = '') {
  const lookup = state.tierLookup[kind];
  if (!lookup) return { id: 'C', label: 'C', score: 40, color: '#6f8299', name: '未上榜' };
  const id = lookup.codeTier.get(code) || lookup.nameTier.get(normalize(name)) || (lookup.fallback && lookup.fallback.id) || 'C';
  return lookup.tierById.get(id) || lookup.fallback;
}

/* ------------------------------------------------------------------ */
/* Equipment                                                           */
/* ------------------------------------------------------------------ */
function itemMatches(item, rule) {
  if (!rule) return false;
  if (rule.category !== undefined && Number(item.category) !== Number(rule.category)) return false;
  if (rule.type !== undefined && Number(item.type) !== Number(rule.type)) return false;
  const code = String(item.code || '').toLowerCase();
  const name = String(item.name || '').toLowerCase();
  for (const key of ['code_contains', 'name_contains']) {
    const value = String(rule[key] || '').toLowerCase();
    if (value && !(key === 'code_contains' ? code : name).includes(value)) return false;
  }
  for (const key of ['code_not_contains', 'name_not_contains']) {
    const value = String(rule[key] || '').toLowerCase();
    if (value && (key === 'code_not_contains' ? code : name).includes(value)) return false;
  }
  for (const value of rule.name_not_contains_any || []) {
    if (name.includes(String(value).toLowerCase())) return false;
  }
  return true;
}

function buildEquipmentIndex() {
  const payload = DATA.equipmentTargets;
  const hits = new Map();
  for (const category of payload.categories || []) {
    for (const target of category.items || []) {
      for (const item of DATA.equipmentItems) {
        if (!itemMatches(item, target.match)) continue;
        if (!hits.has(item.id)) hits.set(item.id, []);
        hits.get(item.id).push([category.id, target.id]);
      }
    }
  }
  state.equipment = { payload, hits };
}

function evaluateEquipment(rows, targetCounts = null) {
  const payload = state.equipment.payload;
  const hits = state.equipment.hits;
  const categories = (payload.categories || []).map((cat) => ({
    id: cat.id,
    name: cat.name,
    weight: Number(cat.weight || 0),
    targets: (cat.items || []).map((target) => ({
      id: target.id,
      name: target.name,
      target: targetCounts ? Number(targetCounts[target.id] || 0) : Number(target.target || 0),
      current: 0,
    })),
  }));
  const byKey = new Map();
  for (const category of categories) {
    for (const target of category.targets) byKey.set(`${category.id}::${target.id}`, target);
  }
  for (const row of rows) {
    const infoId = num(row.info_id ?? row.infoId);
    for (const [categoryId, targetId] of hits.get(infoId) || []) {
      const target = byKey.get(`${categoryId}::${targetId}`);
      if (target) target.current += 1;
    }
  }
  let targetTotal = 0;
  let currentTotal = 0;
  let score = 0;
  let weightSum = 0;
  for (const category of categories) {
    const targetSum = category.targets.reduce((sum, item) => sum + item.target, 0);
    const currentSum = category.targets.reduce((sum, item) => sum + Math.min(item.current, item.target), 0);
    category.targetTotal = targetSum;
    category.currentTotal = currentSum;
    category.completion = targetSum ? (100 * currentSum / targetSum) : 0;
    targetTotal += targetSum;
    currentTotal += currentSum;
    if (targetSum) {
      score += category.weight * category.completion;
      weightSum += category.weight;
    }
  }
  score = weightSum ? score / weightSum : 0;
  return {
    title: payload.title || '装备需求',
    source: payload.source || '',
    categories,
    score,
    targetTotal,
    currentTotal,
    completion: targetTotal ? (100 * currentTotal / targetTotal) : 0,
    allTargets: categories.flatMap((category) => category.targets),
    gaps(limit = 8) {
      return [...this.allTargets]
        .filter((item) => item.current < item.target)
        .sort((a, b) => ((b.target - b.current) / Math.max(1, b.target)) - ((a.target - a.current) / Math.max(1, a.target)))
        .slice(0, limit);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Account aggregation                                                 */
/* ------------------------------------------------------------------ */
function makeUnit(kind, code, name = '') {
  const item = findCodex(kind, code, name);
  const finalCode = item ? item.code : code;
  const finalName = item ? item.name : (name || code);
  return {
    kind,
    code: finalCode,
    name: finalName,
    type: item ? Number(item.type || 0) : 0,
    rank: item ? Number(item.rank || 0) : 0,
    item,
    tier: tierFor(kind, finalCode, finalName),
    level: 0,
    mod: 0,
    favor: 0,
    quality: 0,
    skill_level: 0,
    advance: 0,
    resolution_level: 0,
    team_id: 0,
    count: 1,
    copies: [],
  };
}

function baseDollCode(code) {
  const raw = String(code || '');
  const item = findCodex('doll', raw);
  const canonical = item ? item.code : raw;
  if (canonical.toLowerCase().endsWith('mod')) {
    const base = findCodex('doll', canonical.slice(0, -3));
    if (base) return base.code;
  }
  return canonical;
}

function aggregateDolls(rows) {
  const grouped = groupBy(rows.filter((row) => row && row.code), (row) => baseDollCode(row.code));
  const units = [];
  for (const [code, items] of grouped) {
    const ordered = [...items].sort((a, b) => num(b.level) - num(a.level) || num(b.mod) - num(a.mod));
    const best = ordered[0];
    const unit = makeUnit('doll', code, code);
    unit.level = num(best.level);
    unit.mod = num(best.mod);
    unit.count = items.length;
    unit.favor = Math.max(...items.map((row) => num(row.favor)), 0);
    unit.team_id = Math.max(...items.map((row) => num(row.team_id ?? row.teamId)), 0);
    unit.copies = ordered.map((row) => ({
      uid: num(row.uid),
      level: num(row.level),
      mod: num(row.mod),
      favor: num(row.favor),
      team_id: num(row.team_id ?? row.teamId),
      skin_id: num(row.skin_id ?? row.skinId),
      location: num(row.location),
    }));
    units.push(unit);
  }
  return sortUnits(units);
}

function aggregateFairies(rows) {
  const grouped = groupBy(rows.filter((row) => row && row.code), (row) => String(row.code).replace(/_\d+$/, ''));
  const units = [];
  for (const [base, items] of grouped) {
    const ordered = [...items].sort((a, b) =>
      num(b.quality ?? b.qualityLevel) - num(a.quality ?? a.qualityLevel)
      || num(b.level) - num(a.level)
      || num(b.skill_level ?? b.mainSkillLevel) - num(a.skill_level ?? a.mainSkillLevel));
    const best = ordered[0];
    const unit = makeUnit('fairy', base, base);
    unit.level = num(best.level);
    unit.quality = num(best.quality ?? best.qualityLevel);
    unit.skill_level = num(best.skill_level ?? best.mainSkillLevel);
    unit.mod = num(best.mod);
    unit.count = items.length;
    unit.team_id = Math.max(...items.map((row) => num(row.team_id ?? row.teamId)), 0);
    unit.copies = ordered.map((row) => ({
      id: num(row.id),
      level: num(row.level),
      quality: num(row.quality ?? row.qualityLevel),
      skill_level: num(row.skill_level ?? row.mainSkillLevel),
      mod: num(row.mod),
      team_id: num(row.team_id ?? row.teamId),
      equip_id: num(row.equip_id ?? row.equipId),
    }));
    units.push(unit);
  }
  return sortUnits(units);
}

function aggregateSangvis(rows) {
  const grouped = groupBy(rows.filter((row) => row && row.code), (row) => String(row.code));
  const units = [];
  for (const [code, items] of grouped) {
    const ordered = [...items].sort((a, b) => num(b.level) - num(a.level) || num(b.advance) - num(a.advance));
    const best = ordered[0];
    const unit = makeUnit('sangvis', code, code);
    unit.level = num(best.level);
    unit.advance = num(best.advance);
    unit.resolution_level = num(best.resolution_level ?? best.resolutionLevel);
    unit.count = items.length;
    unit.team_id = num(best.team_id ?? best.teamId);
    unit.copies = ordered.map((row) => ({
      info_id: num(row.info_id ?? row.infoId),
      level: num(row.level),
      advance: num(row.advance),
      resolution_level: num(row.resolution_level ?? row.resolutionLevel),
      team_id: num(row.team_id ?? row.teamId),
    }));
    units.push(unit);
  }
  return sortUnits(units);
}

function sortUnits(units) {
  return units.sort((a, b) =>
    (b.tier?.score || 0) - (a.tier?.score || 0)
    || b.level - a.level
    || a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

function buildAccount(payload) {
  const meta = payload.meta || {};
  const dolls = aggregateDolls(payload.dolls || []);
  const fairies = aggregateFairies(payload.fairies || []);
  const sangvis = aggregateSangvis(payload.sangvis || []);
  return {
    meta,
    dolls,
    fairies,
    sangvis,
    units: { doll: dolls, fairy: fairies, sangvis },
    equipment: evaluateEquipment(payload.equipment || []),
    equipmentRows: payload.equipment || [],
    components: buildComponentInventory(payload),
    teams: payload.teams || [],
    squads: payload.squads || [],
    vehicles: payload.vehicles || [],
  };
}

/* ------------------------------------------------------------------ */
/* Evaluation                                                          */
/* ------------------------------------------------------------------ */
function gradeFor(score) {
  if (score >= 90) return 'SS';
  if (score >= 80) return 'S';
  if (score >= 70) return 'A';
  if (score >= 60) return 'B';
  return 'C';
}

function unitRating(kind, units, options) {
  const lookup = state.tierLookup[kind];
  const counts = Object.fromEntries((lookup.list.tiers || []).map((tier) => [tier.id, 0]));
  for (const unit of units) counts[unit.tier.id] = (counts[unit.tier.id] || 0) + 1;
  const ranked = [...units].sort((a, b) => (b.tier?.score || 0) - (a.tier?.score || 0) || b.level - a.level);
  const top = ranked.slice(0, options.topN);
  const depth = top.length ? top.reduce((sum, unit) => sum + (unit.tier?.score || 0), 0) / top.length : 0;
  const breadth = units.length ? Math.min(100, 100 * units.length / options.breadthTarget) : 0;
  const score = units.length ? depth * options.weightDepth + breadth * (1 - options.weightDepth) : 0;
  const summary = options.summary(units, counts);
  return {
    key: kind,
    title: options.title,
    subtitle: options.subtitle,
    score,
    grade: gradeFor(score),
    counts,
    owned: units.length,
    total: (lookup.list.entries || []).length,
    summary,
    topUnits: top,
  };
}

function equipmentRating(account) {
  const report = account.equipment;
  const counts = {
    ok: report.allTargets.filter((item) => item.current >= item.target).length,
    warn: report.allTargets.filter((item) => item.current < item.target && item.current >= item.target * 0.6).length,
    low: report.allTargets.filter((item) => item.current < item.target * 0.6).length,
  };
  return {
    key: 'equipment',
    title: '装备储备',
    subtitle: '目标个数 vs 当前个数',
    score: report.score,
    grade: gradeFor(report.score),
    counts,
    owned: report.currentTotal,
    total: report.targetTotal,
    summary: `${report.currentTotal}/${report.targetTotal} 件目标储备（完成度 ${report.completion.toFixed(0)}%）；${counts.ok} 项达标、${counts.low} 项缺口较大。`,
    report,
  };
}

function evaluateAccount(account) {
  const doll = unitRating('doll', account.dolls, {
    title: '人形强度',
    subtitle: '仓库 / 三体人与常用好手',
    topN: 12,
    breadthTarget: 260,
    weightDepth: 0.7,
    summary: (units, counts) => `已拥有 ${units.length} 个不同人形；SS ${counts.SS || 0} 名、S ${counts.S || 0} 名。`,
  });
  const fairy = unitRating('fairy', account.fairies, {
    title: '妖精强度',
    subtitle: '空降 / T0-T2 战略妖精',
    topN: 6,
    breadthTarget: 41,
    weightDepth: 0.75,
    summary: (units, counts) => `已拥有 ${units.length} 种妖精；SS ${counts.SS || 0} 种、S ${counts.S || 0} 种。`,
  });
  const sangvis = unitRating('sangvis', account.sangvis, {
    title: '融合势力',
    subtitle: '稻草人 / 铁血捕获单位',
    topN: 5,
    breadthTarget: 40,
    weightDepth: 0.75,
    summary: (units, counts) => `已记录 ${units.length} 个融合势力单位；SS ${counts.SS || 0} 个、A ${counts.A || 0} 个。`,
  });
  const equipment = equipmentRating(account);
  const overallScore = doll.score * 0.4 + fairy.score * 0.2 + sangvis.score * 0.2 + equipment.score * 0.2;
  const equipmentGaps = account.equipment.gaps(6);
  const recommendations = [];
  if ((doll.counts.SS || 0) === 0) recommendations.push('人形缺少 SS 级（三体人）：优先补齐 TPS / 索米 / SCAR 等核心。');
  else if ((doll.counts.SS || 0) < 3) recommendations.push(`人形 SS 仅 ${doll.counts.SS} 名，建议继续补强三体人深度。`);
  if ((doll.counts.S || 0) < 8) recommendations.push('S 级常用好手不足 8 名，秃洞编队会吃紧。');
  if ((fairy.counts.SS || 0) === 0) recommendations.push('妖精缺少空降（T0/SS），优先把空降妖精纳入计划。');
  else if ((fairy.counts.S || 0) < 3) recommendations.push('T1 妖精深度偏浅，建议补护盾 / 狙击 / 海滩。');
  if ((sangvis.counts.SS || 0) === 0) recommendations.push('融合势力缺少稻草人（SS），策略位会明显受限。');
  for (const item of equipmentGaps.slice(0, 4)) {
    recommendations.push(`装备缺口：${item.name} ${item.current}/${item.target}（差 ${item.target - item.current}）。`);
  }
  if (!recommendations.length) recommendations.push('四维均无明显短板，继续补图鉴与高难特化解即可。');
  return {
    account,
    doll,
    fairy,
    sangvis,
    equipment,
    overallScore,
    overallGrade: gradeFor(overallScore),
    recommendations: recommendations.slice(0, 6),
    equipmentGaps,
  };
}

function setAccount(payload, sourceLabel = '快照', persist = true) {
  if (!payload || typeof payload !== 'object') throw new Error('快照不是 JSON 对象');
  if (!payload.dolls && !payload.fairies && !payload.sangvis && !payload.equipment) {
    throw new Error('快照缺少 dolls / fairies / sangvis / equipment 字段');
  }
  const account = buildAccount(payload);
  state.rawPayload = payload;
  state.account = account;
  state.evaluation = evaluateAccount(account);
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); } catch (_) { /* private mode */ }
  }
  updateAccountChip(sourceLabel);
  renderPage();
}

function updateAccountChip(sourceLabel) {
  const chip = $('#accountChip');
  if (!chip) return;
  if (!state.account) {
    chip.textContent = '未载入';
    return;
  }
  const account = state.account;
  const level = account.meta.level ? ` · Lv.${account.meta.level}` : '';
  chip.textContent = `${account.meta.nickname || '未命名指挥官'} · ${account.meta.uid || 'UID?'}${level}`;
  chip.title = `${sourceLabel} · ${account.meta.captured_at || ''}`;
}

/* ------------------------------------------------------------------ */
/* Render helpers                                                      */
/* ------------------------------------------------------------------ */
function pageHead(title, subtitle, extra = '') {
  return `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="spacer"></div>${extra}</div>`;
}

function tierRowsHTML(kind, rating) {
  const tiers = state.tierLookup[kind].list.tiers || [];
  const max = Math.max(...tiers.map((tier) => rating.counts[tier.id] || 0), 1);
  return tiers.map((tier) => {
    const count = rating.counts[tier.id] || 0;
    return `<div class="tier-row">
      <span class="tier-name">${esc(tier.id)}</span>
      <span class="tier-track"><i style="width:${(100 * count / max).toFixed(1)}%;background:${esc(tier.color || '#6f8299')}"></i></span>
      <span class="tier-count">${count}</span>
    </div>`;
  }).join('');
}

function statusRowsHTML(rating) {
  const rows = [
    ['达标', rating.counts.ok || 0, 'var(--green)'],
    ['接近', rating.counts.warn || 0, 'var(--orange)'],
    ['缺口', rating.counts.low || 0, 'var(--red)'],
  ];
  const max = Math.max(...rows.map((row) => row[1]), 1);
  return rows.map(([label, count, color]) => `<div class="tier-row">
    <span class="tier-name" style="width:32px">${label}</span>
    <span class="tier-track"><i style="width:${(100 * count / max).toFixed(1)}%;background:${color}"></i></span>
    <span class="tier-count">${count}</span>
  </div>`).join('');
}

function statCard(kind, rating) {
  const rows = kind === 'equipment' ? statusRowsHTML(rating) : tierRowsHTML(kind, rating);
  return `<article class="card stat-card">
    <div class="stat-head"><div><div class="stat-title">${esc(rating.title)}</div><div class="stat-sub">${esc(rating.subtitle)}</div></div>${tierBadge(rating.grade)}</div>
    <div class="stat-score">${rating.score.toFixed(0)} <small>/ 100</small></div>
    <div class="stat-bar"><i style="width:${pct(rating.score).toFixed(1)}%"></i></div>
    ${rows}
    <div class="stat-summary">${esc(rating.summary)}</div>
  </article>`;
}

function radarSVG(evaluation) {
  const values = [
    ['人形', evaluation.doll.score],
    ['妖精', evaluation.fairy.score],
    ['融合', evaluation.sangvis.score],
    ['装备', evaluation.equipment.score],
  ];
  const cx = 160, cy = 112, radius = 80;
  const point = (index, ratio) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / values.length;
    return [cx + Math.cos(angle) * radius * ratio, cy + Math.sin(angle) * radius * ratio];
  };
  const grids = [0.25, 0.5, 0.75, 1].map((level) => {
    const points = values.map((_, index) => point(index, level).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${points}" fill="none" stroke="#d6e4f5" stroke-width="1"/>`;
  }).join('');
  const axes = values.map((_, index) => {
    const [x, y] = point(index, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#d6e4f5" stroke-width="1"/>`;
  }).join('');
  const dataPoints = values.map(([, score], index) => point(index, pct(score) / 100).map((v) => v.toFixed(1)).join(',')).join(' ');
  const dots = values.map(([, score], index) => {
    const [x, y] = point(index, pct(score) / 100);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#2474e5"/>`;
  }).join('');
  const labels = values.map(([label, score], index) => {
    const [x, y] = point(index, 1.22);
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="#5f7590">${esc(label)} ${score.toFixed(0)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 320 230" role="img" aria-label="四维雷达图">${grids}${axes}
    <polygon points="${dataPoints}" fill="rgba(36,116,229,.10)" stroke="#2474e5" stroke-width="2"/>${dots}${labels}</svg>`;
}

function renderDashboard(title = '总览') {
  const ev = state.evaluation;
  if (!ev) return pageHead(title, '等待账号数据') + '<div class="card empty">尚未载入快照</div>';
  const account = ev.account;
  const topAvatars = ev.doll.topUnits.slice(0, 7).map((unit) => avatarMarkup(unit.item, unit.name, 'hero-avatar')).join('');
  const tips = ev.recommendations.map((tip) => `<li>${esc(tip)}</li>`).join('');
  const gaps = ev.equipmentGaps.map((item) => {
    const color = item.current >= item.target * 0.6 ? 'var(--orange)' : 'var(--red)';
    return `<div class="gap-row">
      <span class="gap-name">${esc(item.name)}</span>
      <span class="gap-track"><i style="width:${pct(item.current / Math.max(1, item.target) * 100).toFixed(1)}%;background:${color}"></i></span>
      <span class="gap-value">${item.current}/${item.target}</span>
      <span class="gap-left">差 ${item.target - item.current}</span>
    </div>`;
  }).join('') || '<div class="empty" style="padding:20px 0">全部达标</div>';
  return `${pageHead(title, '四维评分与下一步建议')}
  <section class="hero">
    <div class="hero-card">
      <div class="eyebrow">ACCOUNT OVERVIEW</div>
      <div class="hero-name">${esc(account.meta.nickname || '未命名指挥官')}</div>
      <div class="hero-meta">Lv.${esc(account.meta.level || '—')} · UID ${esc(account.meta.uid || '—')} · ${esc((account.meta.captured_at || '').replace('T', ' ').slice(0, 19))} · ${account.dolls.length} 人形 / ${account.fairies.length} 妖精 / ${account.sangvis.length} 融合势力 / ${account.vehicles.length} 载具</div>
      <div class="hero-score-row"><div class="hero-score">${ev.overallScore.toFixed(0)}</div><div class="hero-grade">${esc(ev.overallGrade)}</div></div>
      <div class="hero-note">评分按人形 40% / 妖精 20% / 融合势力 20% / 装备 20% 加权；点击上方或底部导航查看明细。</div>
      <div class="hero-avatars">${topAvatars}</div>
    </div>
    <div class="card radar-card"><h3>四维雷达</h3><div class="section-sub">人形 / 妖精 / 融合势力 / 装备</div><div class="radar-wrap">${radarSVG(ev)}</div></div>
  </section>
  <section class="stat-grid">${statCard('doll', ev.doll)}${statCard('fairy', ev.fairy)}${statCard('sangvis', ev.sangvis)}${statCard('equipment', ev.equipment)}</section>
  <section class="bottom-grid">
    <div class="card tips-card"><h3 class="section-title">下一步建议</h3><div class="section-sub">按四维评分自动生成，优先补短板</div><ul class="tips-list">${tips}</ul></div>
    <div class="card gaps-card"><h3 class="section-title">装备缺口</h3><div class="section-sub">目标来自「装备需求一图流」</div>${gaps}</div>
  </section>`;
}

function renderCurrentPage() {
  if (!state.evaluation) {
    return `${pageHead('当前', '当前账号概览')}
      <div class="card empty">还没有导入 JSON。<br><br>导入后这里会显示四维评分、账号摘要和装备缺口。
      <div style="margin-top:14px"><button class="btn primary" type="button" data-action="json-import">导入 JSON</button></div></div>`;
  }
  return renderDashboard('当前');
}

function filterBarHTML(key, kind, codexMode) {
  const cfg = state.grid[key];
  const tiers = state.tierLookup[kind].list.tiers || [];
  const chips = [`全部`, ...tiers.map((tier) => tier.id)].map((id) => {
    const active = id === '全部' ? cfg.tiers.size === 0 : cfg.tiers.has(id);
    return `<button class="chip ${active ? 'active' : ''}" type="button" data-action="tier" data-key="${esc(key)}" data-tier="${esc(id)}">${esc(id)}</button>`;
  }).join('');
  const typeSelect = kind === 'doll' ? `<select class="type-select" data-action="type" data-key="${esc(key)}">
    <option value="0"${cfg.type === 0 ? ' selected' : ''}>全部类型</option>
    ${[[1, 'HG 手枪'], [2, 'SMG 冲锋枪'], [3, 'RF 步枪'], [4, 'AR 突击步枪'], [5, 'MG 机枪'], [6, 'SG 霰弹枪']].map(([id, label]) => `<option value="${id}"${cfg.type === id ? ' selected' : ''}>${label}</option>`).join('')}
  </select>` : '';
  const sortSelect = `<select class="type-select" data-action="sort" data-key="${esc(key)}">
    ${[['default', '默认排序'], ['overall', '综合推荐度'], ['newbie', '萌新推荐度'], ['id', '游戏编号'], ['rarity', '星级']].map(([value, label]) => `<option value="${value}"${cfg.sort === value ? ' selected' : ''}>${label}</option>`).join('')}
  </select>`;
  return `<div class="filter-bar">
    <input class="search-input" type="search" placeholder="搜索名称 / 代号…" value="${esc(cfg.query)}" data-action="search" data-key="${esc(key)}" autocomplete="off">
    ${chips}
    ${typeSelect}
    ${sortSelect}
    <label class="owned-label"><input type="checkbox" data-action="owned" data-key="${esc(key)}" ${cfg.ownedOnly ? 'checked' : ''}>只看已拥有</label>
    <label class="owned-label"><input type="checkbox" data-action="favorites" data-key="${esc(key)}" ${cfg.favoritesOnly ? 'checked' : ''}>只看收藏</label>
  </div>`;
}

function codexKindTabsHTML() {
  return `<div class="codex-kinds">
    ${CODEX_KINDS.map((k) => `<button class="chip ${state.codexKind === k ? 'active' : ''}" type="button" data-action="codex-kind" data-kind="${k}">${KIND_LABEL[k]}</button>`).join('')}
  </div>`;
}

function unitPageHTML(kind, codexMode = false) {
  const key = codexMode ? `codex_${kind}` : kind;
  const title = codexMode ? '全量图鉴' : (KIND_LABEL[kind] + '仓库');
  const subtitle = codexMode ? '不依赖仓库快照：所有人形 / 妖精 / 融合势力，含未拥有单位。' : (TITLES[kind][1]);
  const kindTabs = codexMode ? codexKindTabsHTML() : '';
  return `${pageHead(title, subtitle)}
    ${kindTabs}
    ${filterBarHTML(key, kind, codexMode)}
    <div class="grid-count" id="count-${esc(key)}"></div>
    <div class="unit-grid" id="grid-${esc(key)}"></div>
    <button class="btn ghost more-button" type="button" data-action="more" data-key="${esc(key)}" hidden>加载更多</button>`;
}

function renderUnitPage(kind, codexMode = false) {
  return unitPageHTML(kind, codexMode);
}

function renderEquipmentPage() {
  const ev = state.evaluation;
  if (!ev) return pageHead('装备', '目标个数 vs 当前个数') + '<div class="card empty">尚未载入快照</div>';
  const activityId = state.equipmentActivity || '';
  const activities = (DATA.equipmentActivities && DATA.equipmentActivities.activities) || [];
  const activity = activities.find((item) => String(item.id) === activityId) || null;
  const targetCounts = activity ? (activity.counts || {}) : null;
  const report = evaluateEquipment(ev.account.equipmentRows || [], targetCounts);
  const unavailable = Boolean(activity && activity.available === false);
  const grade = unavailable ? 'C' : (activity ? gradeFor(report.score) : ev.equipment.grade);
  const activityOptions = [
    `<option value=""${activityId === '' ? ' selected' : ''}>全量最大（所有活动取并集）</option>`,
    ...activities.map((item) => {
      const suffix = item.available === false ? '（无数据）' : '';
      return `<option value="${esc(item.id)}"${activityId === String(item.id) ? ' selected' : ''}>${esc(item.name || item.id)}${suffix}</option>`;
    }),
  ].join('');
  const subtitle = unavailable
    ? '该活动没有可读取的配置表数据'
    : (activity
      ? `${activity.name} · ${report.currentTotal}/${report.targetTotal} 件 · 完成度 ${report.completion.toFixed(0)}%`
      : `${report.currentTotal}/${report.targetTotal} 件 · 完成度 ${report.completion.toFixed(0)}% · ${report.allTargets.filter((item) => item.current >= item.target).length}/${report.allTargets.length} 项达标`);
  const categories = report.categories.map((category) => {
    const color = category.completion >= 100 ? 'var(--green)' : category.completion >= 70 ? 'var(--orange)' : 'var(--red)';
    return `<div class="card equip-cat"><h3>${esc(category.name)}<span class="cat-pct" style="color:${color}">${category.completion.toFixed(0)}%</span></h3><div class="cat-value">${category.currentTotal} / ${category.targetTotal} 目标 · 权重 ${(category.weight * 100).toFixed(0)}%</div><div class="stat-bar"><i style="width:${pct(category.completion).toFixed(1)}%;background:${color}"></i></div></div>`;
  }).join('');
  const sections = report.categories.map((category) => {
    const rows = category.targets.map((item) => {
      const ratio = item.target ? item.current / item.target : 0;
      const color = ratio >= 1 ? 'var(--green)' : ratio >= 0.6 ? 'var(--orange)' : 'var(--red)';
      return `<div class="equip-row"><span class="eq-name">${esc(item.name)}</span><span class="eq-track"><i style="width:${pct(ratio * 100).toFixed(1)}%;background:${color}"></i></span><span class="eq-value" style="color:${color}">${item.current}/${item.target}</span><span class="eq-gap">${item.current >= item.target ? '达标' : `差 ${item.target - item.current}`}</span></div>`;
    }).join('');
    return `<section class="card equip-section"><h3>${esc(category.name)} · ${category.currentTotal}/${category.targetTotal}</h3>${rows}</section>`;
  }).join('');
  return `${pageHead('装备', '目标个数 vs 当前个数 · 装备按五星校准测评')}
    <section class="card equip-hero"><div class="left"><div class="eyebrow">EQUIPMENT RESERVE</div><h1>装备储备</h1><div class="equip-activity"><label>评价范围</label><select class="type-select" data-action="eq-activity">${activityOptions}</select></div><div class="hero-meta">${esc(subtitle)}</div></div><div><div class="equip-score">${report.score.toFixed(0)}</div><div class="equip-grade">${tierBadge(grade)}</div></div></section>
    <section class="equip-cats">${categories}</section>${sections}`;
}

/* ------------------------------------------------------------------ */
/* Unit grid                                                           */
/* ------------------------------------------------------------------ */
function gridRows(key, kind, codexMode, cfg) {
  const owned = new Map((state.account ? state.account.units[kind] : []).map((unit) => [unit.code, unit]));
  const rows = [];
  if (codexMode || !cfg.ownedOnly) {
    for (const item of state.codexByKind[kind]) {
      const unit = owned.get(item.code) || null;
      rows.push({ item, unit });
    }
    const known = new Set(state.codexByKind[kind].map((item) => item.code));
    for (const [code, unit] of owned) {
      if (!known.has(code)) rows.push({ item: unit.item || unit, unit });
    }
  } else {
    for (const unit of state.account.units[kind]) rows.push({ item: unit.item || unit, unit });
  }
  return rows;
}

function unitFilterText(cfg) {
  return cfg.tiers.size ? [...cfg.tiers].sort().join(' + ') : '全部';
}

function renderGrid(key) {
  if (!key.startsWith('codex_') && !state.account) return;
  const codexMode = key.startsWith('codex_');
  const kind = codexMode ? key.slice(6) : key;
  const cfg = state.grid[key];
  const grid = document.getElementById(`grid-${key}`);
  const count = document.getElementById(`count-${key}`);
  const more = document.querySelector(`[data-action="more"][data-key="${key}"]`);
  if (!grid) return;
  let rows = gridRows(key, kind, codexMode, cfg);
  const query = cfg.query.trim().toLowerCase();
  rows = rows.filter(({ item, unit }) => {
    if (cfg.ownedOnly && !unit) return false;
    if (cfg.favoritesOnly && !state.favorites.has(`${kind}:${item.code}`)) return false;
    const itemTier = unit ? unit.tier : tierFor(kind, item.code, item.name);
    if (cfg.tiers.size && !cfg.tiers.has(itemTier.id)) return false;
    if (kind === 'doll' && cfg.type && Number(item.type || 0) !== cfg.type) return false;
    if (query && !`${item.name || ''} ${item.code || ''}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const mode = cfg.sort || 'default';
  rows.sort((a, b) => {
    const itemA = a.item;
    const itemB = b.item;
    const tierA = a.unit ? a.unit.tier : tierFor(kind, itemA.code, itemA.name);
    const tierB = b.unit ? b.unit.tier : tierFor(kind, itemB.code, itemB.name);
    const recA = recommendFor(kind, itemA.code, itemA.name);
    const recB = recommendFor(kind, itemB.code, itemB.name);
    const levelA = a.unit ? a.unit.level || 0 : 0;
    const levelB = b.unit ? b.unit.level || 0 : 0;
    if (mode === 'overall') {
      return (tierB.score || 0) - (tierA.score || 0) || recB - recA || levelB - levelA
        || String(itemA.name || '').localeCompare(String(itemB.name || ''), 'zh-Hans-CN');
    }
    if (mode === 'newbie') {
      return recB - recA || (tierB.score || 0) - (tierA.score || 0) || levelB - levelA
        || String(itemA.name || '').localeCompare(String(itemB.name || ''), 'zh-Hans-CN');
    }
    if (mode === 'id') {
      return Number(itemA.id || 999999) - Number(itemB.id || 999999)
        || String(itemA.name || '').localeCompare(String(itemB.name || ''), 'zh-Hans-CN');
    }
    if (mode === 'rarity') {
      return Number(itemB.rank || 0) - Number(itemA.rank || 0) || (tierB.score || 0) - (tierA.score || 0)
        || levelB - levelA || String(itemA.name || '').localeCompare(String(itemB.name || ''), 'zh-Hans-CN');
    }
    const ao = a.unit ? 0 : 1;
    const bo = b.unit ? 0 : 1;
    if (ao !== bo) return ao - bo;
    return (tierB.score || 0) - (tierA.score || 0) || levelB - levelA
      || String(itemA.name || '').localeCompare(String(itemB.name || ''), 'zh-Hans-CN');
  });
  const total = rows.length;
  const shown = rows.slice(0, cfg.limit);
  if (count) count.textContent = `${total} 条 · ${unitFilterText(cfg)} · 显示 ${shown.length}`;
  grid.innerHTML = shown.length ? shown.map(({ item, unit }) => unitCardHTML(kind, key, item, unit)).join('') : '<div class="empty">没有符合条件的单位</div>';
  if (grid.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    grid.animate([{ opacity: .55, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }
  if (more) {
    more.hidden = total <= shown.length;
    more.textContent = `加载更多（剩余 ${Math.max(0, total - shown.length)}）`;
  }
}

function unitCardHTML(kind, key, item, unit) {
  const owned = Boolean(unit);
  const tier = unit ? unit.tier : tierFor(kind, item.code, item.name);
  const favorite = state.favorites.has(`${kind}:${item.code}`);
  const recommend = recommendLevel(kind, item.code, item.name);
  const score = Number(tier.score || 0);
  let subtitle = '';
  let footer = '未拥有 · 图鉴';
  if (kind === 'doll') {
    subtitle = `${typeLabel(item.type)} · ${item.code}`;
    if (owned) footer = `Lv.${unit.level} · 复制 ${unit.count}`;
  } else if (kind === 'fairy') {
    subtitle = `妖精 · ${item.code}`;
    if (owned) footer = unit.count > 1 ? `共 ${unit.count} 只 · 最高 ${unit.quality}★` : `Lv.${unit.level} · ${unit.quality}★`;
  } else {
    subtitle = `融合势力 · ${item.code}`;
    if (owned) footer = `Lv.${unit.level} · 解析 ${unit.resolution_level}`;
  }
  const stars = '★'.repeat(Math.max(0, Math.min(5, Number(item.rank || 0))));
  if (stars) {
    if (kind === 'doll') subtitle = `${typeLabel(item.type)} · ${stars} · ${item.code}`;
    else if (kind === 'sangvis') subtitle = `融合势力 · ${stars} · ${item.code}`;
  }
  return `<article class="unit-card frame-${recommend} ${owned ? '' : 'unowned'}" data-action="unit" data-kind="${kind}" data-key="${key}" data-code="${esc(item.code)}" data-recommend="${recommend}" title="推荐：${{ gold: '金', green: '绿', blue: '蓝', white: '白', gray: '灰' }[recommend]}">
    <button class="fav-btn ${favorite ? 'active' : ''}" type="button" data-action="favorite" data-kind="${kind}" data-key="${esc(key)}" data-code="${esc(item.code)}" aria-label="收藏" title="收藏">★</button>
    ${avatarMarkup(item, item.name)}
    <div class="unit-name" title="${esc(item.name)}">${esc(item.name)}</div>
    <div class="unit-sub">${esc(subtitle)}</div>
    <div class="unit-badge-row">${tierBadge(tier.id)}<span class="unit-score">${score.toFixed(0)}</span></div>
    <div class="unit-footer">${esc(footer)}</div>
  </article>`;
}

/* ------------------------------------------------------------------ */
/* Details                                                             */
/* ------------------------------------------------------------------ */
function copyRowsHTML(unit, kind) {
  if (!unit || !unit.copies || !unit.copies.length) {
    return `<div class="detail-note">快照中没有逐条复制记录；仅知道共 ${unit ? unit.count : 0} 份。</div>`;
  }
  if (kind === 'fairy') {
    const groups = new Map();
    for (const copy of unit.copies) {
      if (!groups.has(copy.quality)) groups.set(copy.quality, []);
      groups.get(copy.quality).push(copy);
    }
    return [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([quality, copies]) => `
      <div class="quality-group"><div class="quality-title">${quality}★ × ${copies.length}</div>
      ${copies.map((copy) => `<div class="copy-row"><span>Lv.${copy.level}</span><span>技能 ${copy.skill_level}</span>${copy.mod ? `<span>改造 ${copy.mod}</span>` : ''}${copy.equip_id ? `<span>装备 ${copy.equip_id}</span>` : ''}${copy.team_id ? `<span>编队 ${copy.team_id}</span>` : ''}<span class="copy-id">#${copy.id}</span></div>`).join('')}
      </div>`).join('');
  }
  if (kind === 'doll') {
    return unit.copies.map((copy) => `<div class="copy-row"><span>Lv.${copy.level}</span><span>改造 ${copy.mod}</span><span>好感 ${copy.favor}</span>${copy.team_id ? `<span>编队 ${copy.team_id}</span>` : ''}${copy.skin_id ? `<span>皮肤 ${copy.skin_id}</span>` : ''}<span class="copy-id">#${copy.uid}</span></div>`).join('');
  }
  return unit.copies.map((copy) => `<div class="copy-row"><span>Lv.${copy.level}</span><span>扩编 ${copy.advance}</span><span>解析 ${copy.resolution_level}</span>${copy.team_id ? `<span>编队 ${copy.team_id}</span>` : ''}<span class="copy-id">#${copy.info_id}</span></div>`).join('');
}

function openDetail(kind, code) {
  const item = findCodex(kind, code) || { code, name: code, type: 0, rank: 0, avatar: '' };
  const unit = state.account ? state.account.units[kind].find((entry) => entry.code === item.code) : null;
  const tier = unit ? unit.tier : tierFor(kind, item.code, item.name);
  let summary = '';
  let body = '';
  if (unit) {
    if (kind === 'fairy') {
      summary = `<div class="detail-summary"><strong>共 ${unit.count} 只 · 最高配置 Lv.${unit.level}</strong><span>品质分布：${[...new Set(unit.copies.map((copy) => copy.quality))].sort((a, b) => b - a).map((quality) => `${quality}★ × ${unit.copies.filter((copy) => copy.quality === quality).length}`).join(' · ')}</span></div>`;
    } else if (kind === 'doll') {
      summary = `<div class="detail-summary"><strong>共 ${unit.count} 份 · 最高配置 Lv.${unit.level}</strong><span>最高改造 ${unit.mod} · 最高好感 ${unit.favor}</span></div>`;
    } else {
      summary = `<div class="detail-summary"><strong>共 ${unit.count} 个 · 最高 Lv.${unit.level}</strong><span>扩编 ${unit.advance} · 解析 ${unit.resolution_level}</span></div>`;
    }
    body = copyRowsHTML(unit, kind);
  } else {
    summary = '<div class="detail-summary"><strong>图鉴单位</strong><span>当前账号尚未拥有。</span></div>';
    body = '<div class="detail-note">导入包含该单位的快照后，可查看逐条复制记录。</div>';
  }
  const modalBody = $('#modalBody');
  const stars = '★'.repeat(Math.max(0, Math.min(5, Number(item.rank || 0))));
  modalBody.innerHTML = `<div class="detail-head">
    ${avatarMarkup(item, item.name, 'detail-avatar')}
    <div><h2 class="detail-name" id="modalTitle">${esc(item.name)}</h2><div class="detail-code">${esc(item.code)}${stars ? ` · 基础 ${stars}` : ''}</div><div class="detail-tier-line">${tierBadge(tier.id)}<span>${esc(state.tierLookup[kind].list.title || '强度榜')} · ${esc(tier.name || '')}</span></div></div>
  </div>${summary}${body}<div class="detail-note">数据来源：当前载入的账号快照；逐条记录保留等级 / 品质 / 技能 / 编队等原始字段。</div>`;
  $('#modal').hidden = false;
  document.body.classList.add('modal-open');
}

function closeModal() {
  $('#modal').hidden = true;
  document.body.classList.remove('modal-open');
}

/* ------------------------------------------------------------------ */
/* Navigation / events                                                 */
/* ------------------------------------------------------------------ */
function syncTabs() {
  for (const button of $$('[data-tab]')) {
    button.classList.toggle('active', button.dataset.tab === state.tab);
  }
}

function renderJsonPage() {
  const payload = state.rawPayload;
  const head = pageHead('JSON', '只读查看导入的账号数据');
  if (!payload) {
    return `${head}
      <div class="card empty">
        还没有导入 JSON。<br><br>
        在电脑端导出 <code>exports/web_snapshot.json</code>，传到手机后点下方按钮导入。
        <div style="margin-top:14px"><button class="btn primary" type="button" data-action="json-import">导入 JSON</button></div>
      </div>`;
  }
  const meta = payload.meta || {};
  const count = (value) => {
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === 'object') return Object.keys(value).length;
    return 0;
  };
  const components = count(payload.vehicle_component_with_user_info);
  const text = JSON.stringify(payload, null, 2);
  const limit = 160000;
  const preview = text.length > limit ? `${text.slice(0, limit)}\n…（已截断，共 ${(text.length / 1024).toFixed(0)} KB）` : text;
  return `${head}
    <section class="card json-summary">
      <h3>${esc(meta.nickname || '未命名账号')} · UID ${esc(meta.uid || '—')}</h3>
      <div class="hero-meta">Lv.${esc(meta.level || '—')} · ${esc(meta.source || '导入 JSON')}</div>
      <div class="json-counts">
        <span>人形 <strong>${count(payload.dolls)}</strong></span>
        <span>妖精 <strong>${count(payload.fairies)}</strong></span>
        <span>融合 <strong>${count(payload.sangvis)}</strong></span>
        <span>装备 <strong>${count(payload.equipment)}</strong></span>
        <span>组件 <strong>${components}</strong></span>
      </div>
      <div class="settings-actions"><button class="btn ghost" type="button" data-action="json-import">重新导入 JSON</button></div>
    </section>
    <details class="card json-details">
      <summary>原始 JSON（${(text.length / 1024).toFixed(0)} KB）</summary>
      <pre class="json-view">${esc(preview)}</pre>
    </details>`;
}

function renderPage() {
  const main = $('#main');
  if (!main) return;
  if (!state.evaluation && !['codex', 'json', 'current'].includes(state.tab)) return;
  if (state.tab === 'dashboard') main.innerHTML = renderDashboard();
  else if (state.tab === 'current') main.innerHTML = renderCurrentPage();
  else if (UNIT_TABS.has(state.tab)) main.innerHTML = renderUnitPage(state.tab, false);
  else if (state.tab === 'equipment') main.innerHTML = renderEquipmentPage();
  else if (state.tab === 'components') main.innerHTML = renderComponentsPage();
  else if (state.tab === 'schemes') main.innerHTML = renderSchemesPage();
  else if (state.tab === 'settings') main.innerHTML = renderSettingsPage();
  else if (state.tab === 'json') main.innerHTML = renderJsonPage();
  else if (state.tab === 'codex') {
    main.innerHTML = state.codexKind === 'component'
      ? renderComponentCodexPage()
      : renderUnitPage(state.codexKind, true);
  }
  syncTabs();
  if (UNIT_TABS.has(state.tab)) renderGrid(state.tab);
  if (state.tab === 'codex' && state.codexKind !== 'component') renderGrid(`codex_${state.codexKind}`);
  if (state.tab === 'codex' && state.codexKind === 'component' && typeof renderComponentCodexRows === 'function') {
    renderComponentCodexRows();
  }
  if (state.tab === 'components' && typeof renderComponentRows === 'function') renderComponentRows();
  if (state.tab === 'schemes' && typeof renderSchemeRows === 'function') renderSchemeRows();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (state.rendered && !reduce && main.animate) {
    main.animate(
      [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' }
    );
  }
  state.rendered = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showTab(tab) {
  if (ANDROID_MODE && !['codex', 'current', 'json'].includes(tab)) tab = 'codex';
  if (!TITLES[tab] && tab !== 'codex') return;
  state.tab = tab;
  renderPage();
}

function onTierClick(button) {
  const key = button.dataset.key;
  const tier = button.dataset.tier;
  const cfg = state.grid[key];
  if (!cfg) return;
  if (tier === '全部') cfg.tiers.clear();
  else if (cfg.tiers.has(tier)) cfg.tiers.delete(tier);
  else cfg.tiers.add(tier);
  cfg.limit = 120;
  syncChips(key);
  renderGrid(key);
}

function syncChips(key) {
  const cfg = state.grid[key];
  if (!cfg) return;
  for (const button of $$('[data-action="tier"]')) {
    if (button.dataset.key !== key) continue;
    const tier = button.dataset.tier;
    const active = tier === '全部' ? cfg.tiers.size === 0 : cfg.tiers.has(tier);
    button.classList.toggle('active', active);
  }
}

function onGridEvent(event) {
  if (typeof onFeatureEvent === 'function' && onFeatureEvent(event)) return;
  const actionNode = event.target.closest('[data-action]');
  if (!actionNode) return;
  const action = actionNode.dataset.action;
  if (action === 'favorite') {
    event.stopPropagation();
    toggleFavorite(actionNode.dataset.kind, actionNode.dataset.code);
    const key = actionNode.dataset.key || actionNode.dataset.kind;
    if (state.grid[key]) renderGrid(key);
    else renderPage();
  } else if (action === 'unit') {
    openDetail(actionNode.dataset.kind, actionNode.dataset.code);
  } else if (action === 'tier') {
    onTierClick(actionNode);
  } else if (action === 'more') {
    const key = actionNode.dataset.key;
    state.grid[key].limit += 120;
    renderGrid(key);
  } else if (action === 'codex-kind') {
    state.codexKind = actionNode.dataset.kind;
    renderPage();
  } else if (action === 'close-modal') {
    closeModal();
  }
}

function onGridChange(event) {
  if (typeof onFeatureChange === 'function' && onFeatureChange(event)) return;
  const node = event.target.closest('[data-action]');
  if (!node) return;
  const action = node.dataset.action;
  if (action === 'owned') {
    state.grid[node.dataset.key].ownedOnly = node.checked;
    state.grid[node.dataset.key].limit = 120;
    renderGrid(node.dataset.key);
  } else if (action === 'favorites') {
    state.grid[node.dataset.key].favoritesOnly = node.checked;
    state.grid[node.dataset.key].limit = 120;
    renderGrid(node.dataset.key);
  } else if (action === 'sort') {
    state.grid[node.dataset.key].sort = node.value;
    state.grid[node.dataset.key].limit = 120;
    renderGrid(node.dataset.key);
  } else if (action === 'type') {
    state.grid[node.dataset.key].type = Number(node.value || 0);
    state.grid[node.dataset.key].limit = 120;
    renderGrid(node.dataset.key);
  }
}

function onGridInput(event) {
  if (typeof onFeatureInput === 'function' && onFeatureInput(event)) return;
  const node = event.target.closest('[data-action="search"]');
  if (!node) return;
  state.grid[node.dataset.key].query = node.value;
  state.grid[node.dataset.key].limit = 120;
  renderGrid(node.dataset.key);
}

async function onFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    if (!payload.dolls && payload.vehicle_component_with_user_info && state.rawPayload) {
      const merged = {
        ...state.rawPayload,
        vehicle_component_with_user_info: payload.vehicle_component_with_user_info,
      };
      merged.meta = { ...(state.rawPayload.meta || {}), ...(payload.user_info ? { component_uid: String(payload.user_info.user_id || '') } : {}) };
      setAccount(merged, `组件索引：${file.name}`);
      toast('组件数据已合并');
      return;
    }
    setAccount(payload, `导入：${file.name}`);
    toast('快照已导入');
  } catch (error) {
    console.error(error);
    toast(`快照导入失败：${error.message}`);
  } finally {
    event.target.value = '';
  }
}

function applyExample() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
  setAccount(DATA.sample, '内置示例');
  toast('已恢复内置示例');
}

async function connectSnapshot() {
  const input = window.prompt('输入快照 JSON 地址（PC 端 serve.py 默认 /api/latest）', '/api/latest');
  if (input === null) return;
  const url = input.trim();
  if (!url) return;
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    setAccount(payload, `连接：${url}`);
    toast('已连接并载入快照');
  } catch (error) {
    console.error(error);
    toast(`连接失败：${error.message}`);
  }
}

function loadFromQuery() {
  const url = new URLSearchParams(location.search).get('snapshot');
  if (!url) return false;
  fetch(url, { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((payload) => { setAccount(payload, `连接：${url}`); toast('已载入 URL 快照'); })
    .catch((error) => toast(`URL 快照失败：${error.message}`));
  return true;
}

function registerSW() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch((error) => console.warn('SW registration failed', error));
  }
}

function hasComponents(payload) {
  return Boolean(payload && payload.vehicle_component_with_user_info);
}

function canUseServer() {
  return !ANDROID_MODE && location.protocol.startsWith('http') && location.hostname !== 'appassets.androidplatform.net';
}

async function upgradeLocalComponents(local) {
  if (!canUseServer()) return;
  try {
    const response = await fetch('/api/latest', { cache: 'no-store' });
    if (!response.ok) return;
    const server = await response.json();
    if (!hasComponents(server)) return;
    const localUid = String((local.meta || {}).uid || '');
    const serverUid = String((server.meta || {}).uid || '');
    if (localUid && serverUid && localUid !== serverUid) return;
    const merged = { ...local, vehicle_component_with_user_info: server.vehicle_component_with_user_info };
    merged.meta = { ...(local.meta || {}), ...(server.meta || {}) };
    setAccount(merged, '本地快照 + PC 组件', true);
    toast('已从 PC 补全组件数据');
  } catch (error) {
    console.warn('component upgrade failed', error);
  }
}

async function loadInitialAccount() {
  let local = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) local = JSON.parse(raw);
  } catch (error) {
    console.warn('localStorage snapshot failed', error);
  }
  if (local) {
    setAccount(local, '本地快照', false);
    if (!hasComponents(local)) upgradeLocalComponents(local);
    return;
  }
  if (ANDROID_MODE) return;
  if (canUseServer()) {
    try {
      const response = await fetch('/api/latest', { cache: 'no-store' });
      if (response.ok) {
        const payload = await response.json();
        setAccount(payload, 'PC 最新快照', false);
        toast('已自动载入 PC 最新快照');
        return;
      }
    } catch (error) {
      console.warn('api/latest unavailable', error);
    }
  }
  setAccount(DATA.sample, '内置示例', false);
}

async function init() {
  const main = $('#main');
  try {
    await loadData();
    loadFavorites();
    if (typeof applySavedRatings === 'function') applySavedRatings();
    if (ANDROID_MODE) state.tab = 'codex';
    const params = new URLSearchParams(location.search);
    const deepTab = params.get('tab');
    const androidTabs = ['codex', 'current', 'json'];
    if (deepTab && TITLES[deepTab] && (!ANDROID_MODE || androidTabs.includes(deepTab))) state.tab = deepTab;
    const deepKind = params.get('kind');
    if (deepKind && CODEX_KINDS.includes(deepKind)) state.codexKind = deepKind;
    const deepScheme = params.get('scheme');
    if (deepScheme === 'qiushui' || deepScheme === 'guihai' || deepScheme === 'laowu') {
      state.schemeFilter.mode = deepScheme;
    }
    const deepActivity = params.get('activity');
    if (deepActivity) state.equipmentActivity = deepActivity;
    await loadInitialAccount();
    if (!state.account) renderPage();
    $('#importButton').addEventListener('click', () => $('#fileInput').click());
    $('#fileInput').addEventListener('change', onFile);
    $('#exampleButton').addEventListener('click', applyExample);
    const connect = $('#connectButton');
    if (connect) connect.addEventListener('click', connectSnapshot);
    if (ANDROID_MODE) {
      for (const button of $$('[data-tab]')) {
        if (!androidTabs.includes(button.dataset.tab)) button.hidden = true;
      }
      if (connect) connect.hidden = true;
      const example = $('#exampleButton');
      if (example) example.hidden = true;
    } else {
      for (const button of $$('[data-tab="current"]')) button.hidden = true;
    }
    if (!ANDROID_MODE && !loadFromQuery()) { /* keep the localStorage / sample account */ }
    for (const button of $$('[data-tab]')) {
      button.addEventListener('click', () => showTab(button.dataset.tab));
    }
    main.addEventListener('click', onGridEvent);
    main.addEventListener('change', onGridChange);
    main.addEventListener('input', onGridInput);
    $('#modal').addEventListener('click', (event) => {
      if (event.target.closest('[data-action="close-modal"]')) closeModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal();
    });
    registerSW();
  } catch (error) {
    console.error(error);
    if (main) {
      main.innerHTML = `<div class="card empty">数据加载失败：${esc(error.message)}<br><br>请通过本地 HTTP 服务器打开（不要直接双击 index.html）。</div>`;
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
