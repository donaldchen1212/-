import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type {
  BattleActionEvent,
  BattleArenaTheme,
  BattleCombatant,
  BattleReplayData,
  BattleSpriteKind,
  ComputedRates,
  ComputedStats,
  EffectKey,
  EquipmentConfig,
  GameDB,
  GameState,
  InboxItem,
  MetaState,
  OriginConfig,
  PendingSiegePlan,
  RankEntry,
  RootConfig,
  TowerTierConfig,
} from './types';

export const SAVE_KEY = 'xiuxian_save_v1';
export const META_KEY = 'xiuxian_meta_v1';
export const PARTNER_AFFINITY_PER_LV = 20;
export const PARTNER_MAX_LV = 10;
export const MAX_PARTNER_AFFINITY = PARTNER_MAX_LV * PARTNER_AFFINITY_PER_LV; // 200（每 20 好感升 1 階，滿好感 200 共 10 階）

export function clampPartnerAffinity(aff: number): number {
  if (!Number.isFinite(aff) || aff <= 0) return 0;
  return Math.min(MAX_PARTNER_AFFINITY, Math.floor(aff));
}

function clampPartnersMap(partners?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!partners) return out;
  for (const [k, v] of Object.entries(partners)) {
    const clamped = clampPartnerAffinity(v);
    if (clamped > 0) out[k] = clamped;
  }
  return out;
}

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs < 10000) return sign + Math.floor(abs).toLocaleString();
  const units = [
    { div: 1e20, label: '垓' },
    { div: 1e16, label: '京' },
    { div: 1e12, label: '兆' },
    { div: 1e8, label: '億' },
    { div: 1e4, label: '萬' },
  ];
  for (const u of units) {
    if (abs >= u.div) {
      const val = abs / u.div;
      const digits = val >= 1000 ? 0 : val >= 100 ? 1 : 2;
      const numStr = Number(val.toFixed(digits)).toString();
      return `${sign}${numStr}${u.label}`;
    }
  }
  return sign + Math.floor(abs).toLocaleString();
}

export function fmtRate(perSec: number): string {
  if (!Number.isFinite(perSec) || perSec <= 0) return '0/秒';
  if (perSec < 1) return `${Number(perSec.toFixed(2))}/秒`;
  if (perSec < 100) return `${Number(perSec.toFixed(1))}/秒`;
  return `${fmt(perSec)}/秒`;
}

export function fmtRatePerMin(perSec: number): string {
  const perMin = perSec * 60;
  if (!Number.isFinite(perMin) || perMin <= 0) return '0/分';
  if (perMin < 10) return `${Number(perMin.toFixed(1))}/分`;
  return `${fmt(perMin)}/分`;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}分${rem}秒` : `${m}分`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}時${remM}分` : `${h}時`;
}

export function loadMeta(): MetaState {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ach: {}, runs: 0, siegeNotify: true };
    const parsed = JSON.parse(raw);
    return {
      ach: parsed.ach || {},
      runs: parsed.runs || 0,
      siegeNotify: parsed.siegeNotify !== false,
    };
  } catch {
    return { ach: {}, runs: 0, siegeNotify: true };
  }
}

export function saveMeta(meta: MetaState): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors
  }
}

export function loadSavedGame(db: GameDB): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const root = parsed.root || db.roots[0];
    const origin = parsed.origin || db.origins[0];
    const base = newDefaultState(db, root, origin);
    const mergedEq = { ...base.eq, ...(parsed.eq || {}) };
    const migratedEqForge: Record<string, number> = { ...(parsed.eqForge || {}) };
    if (!parsed.eqForge && parsed.forge) {
      (['weapon', 'armor', 'relic'] as const).forEach((slot) => {
        const legacyLv = parsed.forge?.[slot] || 0;
        const eqId = mergedEq[slot];
        if (legacyLv > 0 && eqId) {
          migratedEqForge[eqId] = Math.max(migratedEqForge[eqId] || 0, legacyLv);
        }
      });
    }

    const legacyMat = Number.isFinite(parsed.forgeMat) ? Math.max(0, parsed.forgeMat || 0) : 0;
    const baseStone = Number.isFinite(parsed.stone) ? parsed.stone || 0 : base.stone;

    const merged: GameState = {
      ...base,
      ...parsed,
      playerName: parsed.playerName?.trim() || '道友',
      equippedTitle:
        typeof parsed.equippedTitle === 'string' && parsed.equippedTitle.trim()
          ? parsed.equippedTitle.trim()
          : null,
      eq: mergedEq,
      forge: { ...base.forge, ...(parsed.forge || {}) },
      eqForge: migratedEqForge,
      forgeMat: 0,
      stone: baseStone + legacyMat * 120,
      blds: { ...base.blds, ...(parsed.blds || {}) },
      stats: { ...base.stats, ...(parsed.stats || {}) },
      sectPop: { ...base.sectPop, ...(parsed.sectPop || {}) },
      cityOwner: { ...base.cityOwner, ...(parsed.cityOwner || {}) },
      cityDefAdd: { ...base.cityDefAdd, ...(parsed.cityDefAdd || {}) },
      partners: clampPartnersMap(parsed.partners),
      partnerGiftCd: { ...(parsed.partnerGiftCd || {}) },
      autoDual: Boolean(parsed.autoDual),
      dualIsAuto: Boolean(parsed.dualIsAuto),
      lastAutoSiegeSec:
        typeof parsed.lastAutoSiegeSec === 'number'
          ? parsed.lastAutoSiegeSec
          : Math.floor(((parsed.elapsedSec || 0)) / 7200) * 7200,
      pendingSiege: parsed.pendingSiege || null,
      tempBuffs: { ...(parsed.tempBuffs || {}) },
      npcSeed:
        typeof parsed.npcSeed === 'number' && parsed.npcSeed > 0
          ? parsed.npcSeed
          : Math.floor(((parsed.startTime || Date.now()) % 900000000) + 100000),
      friendsList: parsed.friendsList || [],
      permBtBonus: parsed.permBtBonus || 0,
    };
    // Guard against any legacy NaN corruption
    if (!Number.isFinite(merged.forgeMat)) merged.forgeMat = 0;
    if (!Number.isFinite(merged.stone)) merged.stone = 0;
    if (!Number.isFinite(merged.herb)) merged.herb = 0;
    if (!Number.isFinite(merged.qi)) merged.qi = 0;
    if (!Number.isFinite(merged.contrib)) merged.contrib = 0;
    return merged;
  } catch {
    return null;
  }
}

export function saveGame(G: GameState): void {
  try {
    G.lastTick = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(G));
  } catch {
    // ignore quota errors
  }
}

const SAVE_V2_PREFIX = 'XXL2:';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function pickPositiveNums(rec?: Record<string, number>): Record<string, number> | undefined {
  if (!rec) return undefined;
  const out: Record<string, number> = {};
  let has = false;
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = v;
      has = true;
    }
  }
  return has ? out : undefined;
}

function pickNonZeroNums(rec?: Record<string, number>): Record<string, number> | undefined {
  if (!rec) return undefined;
  const out: Record<string, number> = {};
  let has = false;
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
      out[k] = v;
      has = true;
    }
  }
  return has ? out : undefined;
}

function pickFutureSec(rec: Record<string, number> | undefined, nowMs: number): Record<string, number> | undefined {
  if (!rec) return undefined;
  const out: Record<string, number> = {};
  let has = false;
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'number' && v > nowMs) {
      out[k] = Math.ceil(v / 1000);
      has = true;
    }
  }
  return has ? out : undefined;
}

function expandSecMap(rec?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!rec) return out;
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'number' && v > 0) out[k] = v * 1000;
  }
  return out;
}

export function encodeSaveCode(G: GameState, db?: GameDB): string {
  const now = Date.now();
  const pack: Record<string, unknown> = {
    st: Math.floor((G.startTime || now) / 1000),
    lt: Math.floor((G.lastTick || now) / 1000),
    el: Math.floor(G.elapsedSec || 0),
    dy: G.dayStr,
    s: Math.floor(G.stone || 0),
    bp: Math.floor(G.basePow || 25),
    ma: Math.floor(G.maxAge || 180),
    rt: G.root?.id || 'r1',
    or: G.origin?.id || 'orig_01',
  };

  if (G.playerName && G.playerName !== '道友') pack.n = G.playerName;
  if (G.equippedTitle) pack.et = G.equippedTitle;
  if (G.r > 0) pack.r = G.r;
  if (G.lv !== 1) pack.lv = G.lv;
  if (G.qi >= 1) pack.q = Math.floor(G.qi);
  if (G.herb >= 1) pack.h = Math.floor(G.herb);
  if (G.age !== 16) pack.ag = G.age;
  if (G.demonEnd > now) pack.de = Math.ceil(G.demonEnd / 1000);
  if (G.offBuffEnd > now) pack.ob = Math.ceil(G.offBuffEnd / 1000);
  if (G.offCapAdd > 0) pack.oc = G.offCapAdd;

  if (G.eq.weapon !== 'eq_01' || G.eq.armor !== 'eq_02' || G.eq.relic !== 'eq_03') {
    pack.eq = [G.eq.weapon, G.eq.armor, G.eq.relic];
  }
  const extraEq = G.ownedEq.filter((id) => id !== 'eq_01' && id !== 'eq_02' && id !== 'eq_03');
  if (extraEq.length > 0) pack.oe = extraEq;

  const ef = pickPositiveNums(G.eqForge);
  if (ef) pack.ef = ef;
  const sk = pickPositiveNums(G.skills);
  if (sk) pack.sk = sk;
  if (G.activeSkill) pack.as = G.activeSkill;
  if (G.passiveSkills.length > 0) pack.ps = G.passiveSkills;

  const bldDiff: Record<string, number> = {};
  let hasBldDiff = false;
  for (const [k, v] of Object.entries(G.blds || {})) {
    const defVal = k === 'bld_01' ? 1 : 0;
    if (v !== defVal) {
      bldDiff[k] = v;
      hasBldDiff = true;
    }
  }
  if (hasBldDiff) pack.bl = bldDiff;

  const hasFarm = G.farmPlots.length !== 2 || G.farmPlots.some((p) => p.seed !== null);
  if (hasFarm) {
    pack.fp = G.farmPlots.map((p) => (p.seed ? [p.seed, Math.ceil(p.end / 1000)] : 0));
  }

  const mt = pickPositiveNums(G.mats);
  if (mt) pack.mt = mt;
  const pl = pickPositiveNums(G.pills);
  if (pl) pack.pl = pl;
  const pr = pickPositiveNums(G.pillUsedR);
  if (pr) pack.pr = pr;
  const pu = pickPositiveNums(G.pillUsedLife);
  if (pu) pack.pu = pu;
  if (G.alchemyQueue.length > 0) {
    pack.aq = G.alchemyQueue.map((q) => [q.id, Math.ceil(q.end / 1000)]);
  }

  const pt = pickPositiveNums(G.pets);
  if (pt) pack.pt = pt;
  if (G.activePet) pack.ap = G.activePet;
  const pn = pickPositiveNums(G.partners);
  if (pn) pack.pn = pn;
  if (G.mainPartner) pack.mp = G.mainPartner;
  const pg = pickFutureSec(G.partnerGiftCd, now);
  if (pg) pack.pg = pg;
  if (G.dualEnd > now) pack.du = Math.ceil(G.dualEnd / 1000);
  if (G.dualCdEnd > now) pack.dc = Math.ceil(G.dualCdEnd / 1000);
  if (G.autoDual) pack.ad = 1;
  if (G.dualIsAuto && G.dualEnd > now) pack.da = 1;

  if (G.sect) pack.sc = G.sect;
  if (G.sectRank > 0) pack.sr = G.sectRank;
  if (G.contrib > 0) pack.ct = Math.floor(G.contrib);
  if (G.dailyTasksUsed > 0) pack.dt = G.dailyTasksUsed;
  const tc = pickPositiveNums(G.taskCounts);
  if (tc) pack.tc = tc;
  const td = pickFutureSec(G.tourneyCd, now);
  if (td) pack.td = td;

  // 只存與預設不同的宗門人口與城池歸屬
  if (db) {
    const spDiff: Record<string, number> = {};
    let hasSp = false;
    db.sects.forEach((sc) => {
      const cur = G.sectPop[sc.id];
      if (typeof cur === 'number' && cur !== sc.pop) {
        spDiff[sc.id] = cur;
        hasSp = true;
      }
    });
    if (hasSp) pack.sp = spDiff;

    const coDiff: Record<string, string | null> = {};
    let hasCo = false;
    db.cities.forEach((c) => {
      const cur = G.cityOwner[c.id] ?? null;
      const def = c.owner ?? null;
      if (cur !== def) {
        coDiff[c.id] = cur;
        hasCo = true;
      }
    });
    if (hasCo) pack.co = coDiff;
  } else {
    pack.sp = G.sectPop;
    pack.co = G.cityOwner;
  }

  const cd = pickNonZeroNums(G.cityDefAdd);
  if (cd) pack.cd = cd;
  if ((G.lastAutoSiegeSec || 0) > 0) pack.ls = G.lastAutoSiegeSec;
  if (G.pendingSiege) pack.pgs = G.pendingSiege;

  const ac = pickFutureSec(G.advCd, now);
  if (ac) pack.ac = ac;
  if (G.towerFloor !== 1) pack.tf = G.towerFloor;
  if (G.towerSwept) pack.ts = 1;
  if (G.dngUsed > 0) pack.dug = G.dngUsed;
  if (G.dngExtra > 0) pack.dex = G.dngExtra;

  const sd = pickPositiveNums(G.shopDaily);
  if (sd) pack.sd = sd;
  const sl = pickPositiveNums(G.shopLife);
  if (sl) pack.sl = sl;

  if (G.inbox.length > 0) {
    pack.ib = G.inbox.map((item) =>
      item.type === 'rival'
        ? [1, item.npcId || '', item.npcName || '', item.npcPow || 0, item.time]
        : [0, item.id, item.time]
    );
  }

  if (G.rivalList.length > 0) pack.rv = G.rivalList;
  if (G.friendsList && G.friendsList.length > 0) pack.fr = G.friendsList;
  if (G.defeatedNpcs.length > 0) pack.df = G.defeatedNpcs;

  const achIds = Object.keys(G.runAch || {}).filter((k) => G.runAch[k]);
  if (achIds.length > 0) pack.ra = achIds;
  if ((G.permBtBonus || 0) > 0) pack.pb = G.permBtBonus;

  if (G.tempBuffs) {
    const tb: Record<string, number> = {};
    let hasTb = false;
    const copyPair = (endK: keyof NonNullable<GameState['tempBuffs']>, valK: keyof NonNullable<GameState['tempBuffs']>, shortE: string, shortV: string) => {
      const endMs = G.tempBuffs?.[endK] || 0;
      const val = G.tempBuffs?.[valK] || 0;
      if (endMs > now && val > 0) {
        tb[shortE] = Math.ceil(endMs / 1000);
        tb[shortV] = val;
        hasTb = true;
      }
    };
    copyPair('qiEnd', 'qiBonus', 'qe', 'qb');
    copyPair('alchemyEnd', 'alchemyBonus', 'ae', 'ab');
    copyPair('critEnd', 'critBonus', 'ce', 'cb');
    copyPair('dodgeEnd', 'dodgeBonus', 'de', 'db');
    copyPair('btEnd', 'btBonus', 'be', 'bb');
    copyPair('allStatEnd', 'allStatBonus', 'se', 'sb');
    copyPair('mindDebuffEnd', 'mindDebuffVal', 'me', 'mv');
    if (hasTb) pack.tb = tb;
  }

  if (G.npcSeed) pack.ns = G.npcSeed;

  const ss: Record<string, unknown> = {};
  let hasSs = false;
  for (const [k, v] of Object.entries(G.stats || {})) {
    if (v && v !== 0) {
      ss[k] = v;
      hasSs = true;
    }
  }
  if (hasSs) pack.ss = ss;

  const jsonBytes = strToU8(JSON.stringify(pack));
  const compressed = deflateSync(jsonBytes, { level: 9 });
  return SAVE_V2_PREFIX + bytesToBase64Url(compressed);
}

export function decodeSaveCode(raw: string, db?: GameDB): GameState {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned.startsWith(SAVE_V2_PREFIX)) {
    // 相容舊版完整 Base64 JSON 存檔碼
    const legacy = JSON.parse(decodeURIComponent(escape(atob(cleaned)))) as GameState;
    if (legacy && typeof legacy === 'object' && legacy.partners) {
      legacy.partners = clampPartnersMap(legacy.partners);
    }
    return legacy;
  }

  const payloadB64 = cleaned.slice(SAVE_V2_PREFIX.length);
  const inflated = inflateSync(base64UrlToBytes(payloadB64));
  const p = JSON.parse(strFromU8(inflated)) as Record<string, unknown>;

  const rootObj: RootConfig =
    db?.roots.find((x) => x.id === p.rt) ||
    db?.roots[0] || { id: String(p.rt || 'r1'), name: '五行雜靈根', w: 1, qi: 1, eff: 'none', val: 0, desc: '' };
  const origObj: OriginConfig =
    db?.origins.find((x) => x.id === p.or) ||
    db?.origins[0] || { id: String(p.or || 'orig_01'), name: '凡塵山村少年', raw: '', eff: 'none', val: 0, bonuses: [], desc: '' };

  const base: GameState = db
    ? newDefaultState(db, rootObj, origObj, typeof p.n === 'string' ? p.n : '道友')
    : ({} as GameState);

  if (typeof p.et === 'string' && p.et.trim()) base.equippedTitle = p.et.trim();
  if (typeof p.st === 'number') base.startTime = p.st * 1000;
  if (typeof p.lt === 'number') base.lastTick = p.lt * 1000;
  if (typeof p.el === 'number') base.elapsedSec = p.el;
  if (typeof p.dy === 'string') base.dayStr = p.dy;
  if (typeof p.r === 'number') base.r = p.r;
  if (typeof p.lv === 'number') base.lv = p.lv;
  if (typeof p.q === 'number') base.qi = p.q;
  if (typeof p.s === 'number') base.stone = p.s;
  if (typeof p.h === 'number') base.herb = p.h;
  if (typeof p.bp === 'number') base.basePow = p.bp;
  if (typeof p.ag === 'number') base.age = p.ag;
  if (typeof p.ma === 'number') base.maxAge = p.ma;
  if (typeof p.de === 'number') base.demonEnd = p.de * 1000;
  if (typeof p.ob === 'number') base.offBuffEnd = p.ob * 1000;
  if (typeof p.oc === 'number') base.offCapAdd = p.oc;

  if (Array.isArray(p.eq) && p.eq.length === 3) {
    base.eq = { weapon: String(p.eq[0]), armor: String(p.eq[1]), relic: String(p.eq[2]) };
  }
  if (Array.isArray(p.oe)) {
    const mergedOwned = new Set<string>(['eq_01', 'eq_02', 'eq_03', ...p.oe.map(String)]);
    base.ownedEq = Array.from(mergedOwned);
  }
  if (p.ef && typeof p.ef === 'object') base.eqForge = p.ef as Record<string, number>;
  if (p.sk && typeof p.sk === 'object') base.skills = p.sk as Record<string, number>;
  if (typeof p.as === 'string') base.activeSkill = p.as;
  if (Array.isArray(p.ps)) base.passiveSkills = p.ps.map(String);
  if (p.bl && typeof p.bl === 'object') {
    base.blds = { ...base.blds, ...(p.bl as Record<string, number>) };
  }
  if (Array.isArray(p.fp)) {
    base.farmPlots = p.fp.map((slot) =>
      Array.isArray(slot)
        ? { seed: String(slot[0]), end: Number(slot[1]) * 1000 }
        : { seed: null, end: 0 }
    );
  }
  if (p.mt && typeof p.mt === 'object') base.mats = p.mt as Record<string, number>;
  if (p.pl && typeof p.pl === 'object') base.pills = p.pl as Record<string, number>;
  if (p.pr && typeof p.pr === 'object') base.pillUsedR = p.pr as Record<string, number>;
  if (p.pu && typeof p.pu === 'object') base.pillUsedLife = p.pu as Record<string, number>;
  if (Array.isArray(p.aq)) {
    base.alchemyQueue = p.aq
      .filter((x) => Array.isArray(x))
      .map((x) => ({ id: String(x[0]), end: Number(x[1]) * 1000 }));
  }

  if (p.pt && typeof p.pt === 'object') base.pets = p.pt as Record<string, number>;
  if (typeof p.ap === 'string') base.activePet = p.ap;
  if (p.pn && typeof p.pn === 'object') {
    base.partners = clampPartnersMap(p.pn as Record<string, number>);
  }
  if (typeof p.mp === 'string') base.mainPartner = p.mp;
  if (p.pg && typeof p.pg === 'object') base.partnerGiftCd = expandSecMap(p.pg as Record<string, number>);
  if (typeof p.du === 'number') base.dualEnd = p.du * 1000;
  if (typeof p.dc === 'number') base.dualCdEnd = p.dc * 1000;
  if (p.ad === 1) base.autoDual = true;
  if (p.da === 1) base.dualIsAuto = true;

  if (typeof p.sc === 'string') base.sect = p.sc;
  if (typeof p.sr === 'number') base.sectRank = p.sr;
  if (typeof p.ct === 'number') base.contrib = p.ct;
  if (typeof p.dt === 'number') base.dailyTasksUsed = p.dt;
  if (p.tc && typeof p.tc === 'object') base.taskCounts = p.tc as Record<string, number>;
  if (p.td && typeof p.td === 'object') base.tourneyCd = expandSecMap(p.td as Record<string, number>);

  if (p.sp && typeof p.sp === 'object') {
    base.sectPop = { ...base.sectPop, ...(p.sp as Record<string, number>) };
  }
  if (p.co && typeof p.co === 'object') {
    base.cityOwner = { ...base.cityOwner, ...(p.co as Record<string, string | null>) };
  }
  if (p.cd && typeof p.cd === 'object') base.cityDefAdd = p.cd as Record<string, number>;
  if (typeof p.ls === 'number') base.lastAutoSiegeSec = p.ls;
  if (p.pgs && typeof p.pgs === 'object') base.pendingSiege = p.pgs as PendingSiegePlan;

  if (p.ac && typeof p.ac === 'object') base.advCd = expandSecMap(p.ac as Record<string, number>);
  if (typeof p.tf === 'number') base.towerFloor = p.tf;
  if (p.ts === 1) base.towerSwept = true;
  if (typeof p.dug === 'number') base.dngUsed = p.dug;
  if (typeof p.dex === 'number') base.dngExtra = p.dex;

  if (p.sd && typeof p.sd === 'object') base.shopDaily = p.sd as Record<string, number>;
  if (p.sl && typeof p.sl === 'object') base.shopLife = p.sl as Record<string, number>;

  if (Array.isArray(p.ib)) {
    const restored: InboxItem[] = [];
    p.ib.forEach((row) => {
      if (!Array.isArray(row)) return;
      if (row[0] === 1) {
        const npcId = String(row[1] || '');
        const npcName = String(row[2] || '江湖宿敵');
        const npcPow = Number(row[3] || 0);
        const time = String(row[4] || '');
        restored.push({
          type: 'rival',
          id: `rival_${npcId}_${time}`,
          title: `昔日敗將雪恥戰書：${npcName}`,
          text: `${npcName}（戰力 ${fmt(npcPow)}）發奮圖強修為已反超於你，特送來雪恥戰書約戰！`,
          optA: '拔劍應戰（勝得豐厚彩頭與貢獻；敗僅 2 分鐘調息吐納 -15%）',
          optB: '高掛免戰牌（移出恩怨錄，但心境受損 5 分鐘吐納 -30%）',
          npcId,
          npcName,
          npcPow,
          time,
        });
      } else {
        const evId = String(row[1] || '');
        const time = String(row[2] || '');
        const ev = db?.events.find((e) => e.id === evId);
        if (ev) {
          restored.push({
            type: 'event',
            id: ev.id,
            title: ev.title,
            text: ev.text,
            optA: ev.optA,
            optB: ev.optB,
            resA: ev.resA,
            resB: ev.resB,
            time,
          });
        }
      }
    });
    base.inbox = restored;
  }

  if (Array.isArray(p.rv)) base.rivalList = p.rv.map(String);
  if (Array.isArray(p.fr)) base.friendsList = p.fr.map(String);
  if (Array.isArray(p.df)) base.defeatedNpcs = p.df.map(String);
  if (Array.isArray(p.ra)) {
    const achMap: Record<string, boolean> = {};
    p.ra.forEach((id) => {
      achMap[String(id)] = true;
    });
    base.runAch = achMap;
  }
  if (typeof p.pb === 'number') base.permBtBonus = p.pb;

  if (p.tb && typeof p.tb === 'object') {
    const tb = p.tb as Record<string, number>;
    base.tempBuffs = {};
    if (tb.qe) { base.tempBuffs.qiEnd = tb.qe * 1000; base.tempBuffs.qiBonus = tb.qb || 0; }
    if (tb.ae) { base.tempBuffs.alchemyEnd = tb.ae * 1000; base.tempBuffs.alchemyBonus = tb.ab || 0; }
    if (tb.ce) { base.tempBuffs.critEnd = tb.ce * 1000; base.tempBuffs.critBonus = tb.cb || 0; }
    if (tb.de) { base.tempBuffs.dodgeEnd = tb.de * 1000; base.tempBuffs.dodgeBonus = tb.db || 0; }
    if (tb.be) { base.tempBuffs.btEnd = tb.be * 1000; base.tempBuffs.btBonus = tb.bb || 0; }
    if (tb.se) { base.tempBuffs.allStatEnd = tb.se * 1000; base.tempBuffs.allStatBonus = tb.sb || 0; }
    if (tb.me) { base.tempBuffs.mindDebuffEnd = tb.me * 1000; base.tempBuffs.mindDebuffVal = tb.mv || 0; }
  }

  if (typeof p.ns === 'number' && p.ns > 0) base.npcSeed = p.ns;
  if (p.ss && typeof p.ss === 'object') {
    base.stats = { ...base.stats, ...(p.ss as Partial<GameState['stats']>) };
  }

  return base;
}

export function newDefaultState(
  db: GameDB,
  rootObj: RootConfig,
  origObj: OriginConfig,
  playerName = '道友'
): GameState {
  const s: GameState = {
    ver: 1,
    playerName: playerName.trim() || '道友',
    equippedTitle: null,
    startTime: Date.now(),
    lastTick: Date.now(),
    elapsedSec: 0,
    dayStr: new Date().toDateString(),
    r: 0,
    lv: 1,
    qi: 0,
    stone: 30,
    herb: 10,
    basePow: db.realms[0]?.basePow || 25,
    age: 16,
    maxAge: db.realms[0]?.age || 180,
    root: rootObj,
    origin: origObj,
    demonEnd: 0,
    offBuffEnd: 0,
    offCapAdd: 0,
    eq: { weapon: 'eq_01', armor: 'eq_02', relic: 'eq_03' },
    ownedEq: ['eq_01', 'eq_02', 'eq_03'],
    forge: { weapon: 0, armor: 0, relic: 0 },
    eqForge: {},
    forgeMat: 0,
    skills: {},
    activeSkill: null,
    passiveSkills: [],
    blds: { bld_01: 1, bld_02: 0, bld_03: 0, bld_04: 0 },
    farmPlots: [
      { seed: null, end: 0 },
      { seed: null, end: 0 },
    ],
    mats: {},
    pills: {},
    pillUsedR: {},
    pillUsedLife: {},
    alchemyQueue: [],
    pets: {},
    activePet: null,
    partners: {},
    mainPartner: null,
    partnerGiftCd: {},
    dualEnd: 0,
    dualCdEnd: 0,
    autoDual: false,
    dualIsAuto: false,
    sect: null,
    sectRank: 0,
    contrib: 0,
    dailyTasksUsed: 0,
    taskCounts: {},
    tourneyCd: {},
    sectPop: {},
    cityOwner: {},
    cityDefAdd: {},
    lastAutoSiegeSec: 0,
    pendingSiege: null,
    advCd: {},
    towerFloor: 1,
    towerSwept: false,
    dngUsed: 0,
    dngExtra: 0,
    shopDaily: {},
    shopLife: {},
    inbox: [],
    rivalList: [],
    friendsList: [],
    defeatedNpcs: [],
    runAch: {},
    permBtBonus: 0,
    tempBuffs: {},
    npcSeed: Math.floor(Math.random() * 900000000) + 100000,
    stats: {
      harvest: 0,
      refine: 0,
      forge: 0,
      winMulti: 0,
      dngWin: 0,
      taskDone: 0,
      failBt: 0,
      betray: 0,
      evtDone: 0,
      shopSpent: 0,
      boughtPill: false,
      advDone: 0,
      duelDailyUsed: 0,
      sparDailyUsed: 0,
      mentorDailyUsed: 0,
      worshipDailyUsed: 0,
    },
  };
  db.sects.forEach((sc) => {
    s.sectPop[sc.id] = sc.pop;
  });
  db.cities.forEach((c) => {
    s.cityOwner[c.id] = c.owner;
    s.cityDefAdd[c.id] = 0;
  });
  return s;
}

export function applyOriginStarter(G: GameState, origId: string): void {
  if (origId === 'orig_01') {
    G.stone += 50;
    G.herb += 20;
  } else if (origId === 'orig_02') {
    G.herb += 50;
    G.mats['seed_01'] = (G.mats['seed_01'] || 0) + 2;
  } else if (origId === 'orig_03') {
    G.stone += 100;
    G.ownedEq.push('eq_04');
    G.eq.weapon = 'eq_04';
  } else if (origId === 'orig_04') {
    G.stone += 80;
    G.pills['pill_01'] = (G.pills['pill_01'] || 0) + 1;
  } else if (origId === 'orig_05') {
    G.stone += 300;
    G.ownedEq.push('eq_71');
    G.eq.relic = 'eq_71';
  } else if (origId === 'orig_06') {
    G.stone += 120;
    G.ownedEq.push('eq_41');
    G.eq.armor = 'eq_41';
  } else if (origId === 'orig_07') {
    G.stone += 120;
    G.contrib += 150;
  } else if (origId === 'orig_08') {
    G.stone += 80;
    G.ownedEq.push('eq_68');
    G.eq.relic = 'eq_68';
  } else if (origId === 'orig_09') {
    G.stone += 100;
    G.pets['pet_01'] = 1;
    G.activePet = 'pet_01';
  } else if (origId === 'orig_10') {
    G.stone += 450;
  } else if (origId === 'orig_11') {
    G.stone += 100;
  } else if (origId === 'orig_12') {
    G.stone += 80;
    G.ownedEq.push('eq_15');
    G.eq.weapon = 'eq_15';
  }
}

export interface PlayerTitleOption {
  id: string;
  label: string;
  group: 'achievement' | 'identity';
  source: string;
}

export function extractTitleLabel(rawTitle: string): string {
  const trimmed = (rawTitle || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/「([^」]+)」/);
  if (match && match[1]) return match[1].trim();
  return trimmed.replace(/^稱號/, '').replace(/[「」[\]【】]/g, '').trim();
}

export function resolveEquippedTitle(db: GameDB, G: GameState): string | null {
  const id = G.equippedTitle;
  if (!id) return null;
  if (id === 'role_freelancer') return '江湖散修';
  if (id === 'role_sect_rank') {
    if (!G.sect) return null;
    return db.sectRanks[G.sectRank]?.name || '記名弟子';
  }
  const ach = db.achievements.find((a) => a.id === id);
  if (ach) {
    const label = extractTitleLabel(ach.title);
    return label || null;
  }
  return null;
}

export function formatPlayerDisplayName(db: GameDB, G: GameState): string {
  const baseName = G.playerName?.trim() || '道友';
  const title = resolveEquippedTitle(db, G);
  return title ? `${title}·${baseName}` : baseName;
}

export function getAvailablePlayerTitles(
  db: GameDB,
  G: GameState,
  meta: MetaState
): PlayerTitleOption[] {
  const list: PlayerTitleOption[] = [];

  db.achievements.forEach((a) => {
    if (G.runAch[a.id] || meta.ach[a.id]) {
      const label = extractTitleLabel(a.title);
      if (label) {
        list.push({
          id: a.id,
          label,
          group: 'achievement',
          source: a.name,
        });
      }
    }
  });

  if (G.sect) {
    const rankName = db.sectRanks[G.sectRank]?.name || '記名弟子';
    list.push({
      id: 'role_sect_rank',
      label: rankName,
      group: 'identity',
      source: '當前宗門職位',
    });
  }

  list.push({
    id: 'role_freelancer',
    label: '江湖散修',
    group: 'identity',
    source: '基礎身份',
  });

  return list;
}

export function getReqQi(db: GameDB, G: GameState): number {
  const rm = db.realms[G.r] || db.realms[0];
  return Math.floor(rm.baseQi * Math.pow(rm.qiMult, G.lv - 1));
}

export function calcStats(db: GameDB, G: GameState): ComputedStats {
  const st: ComputedStats = {
    qiBonus: 0,
    stoneBonus: 0,
    herbBonus: 0,
    allStat: 0,
    crit: 0.05,
    critDmg: 1.5,
    lifesteal: 0,
    dodge: 0.02,
    reflect: 0,
    armorBreak: 0,
    regen: 0,
    btBonus: G.permBtBonus || 0,
    failReduce: 0,
    offlineBonus: 0.5,
    ageBonus: 0,
    alchemyBonus: 0,
    dualBonus: 0,
    bondBonus: 0,
    homeBonus: 0,
    sectBonus: 0,
    allLuck: 0,
  };

  const addEff = (eff: EffectKey | string | undefined, v: number) => {
    if (!eff || eff === 'none') return;
    if (eff in st) {
      (st as unknown as Record<string, number>)[eff] += v;
    }
  };

  if (G.root) {
    st.qiBonus += G.root.qi || 0;
    if (G.root.bonuses?.length) {
      G.root.bonuses.forEach((b) => addEff(b.eff, b.val));
    } else {
      addEff(G.root.eff, G.root.val || 0);
    }
  }
  if (G.origin) {
    if (G.origin.bonuses?.length) {
      G.origin.bonuses.forEach((b) => addEff(b.eff, b.val));
    } else {
      addEff(G.origin.eff, G.origin.val || 0);
    }
  }

  (['weapon', 'armor', 'relic'] as const).forEach((slot) => {
    const eq = db.equipments.find((e) => e.id === G.eq[slot]);
    if (eq) addEff(eq.eff, eq.val);
  });

  db.skills.forEach((sk) => {
    const lv = G.skills[sk.id] || 0;
    if (lv <= 0) return;
    const baseVal = sk.b + (lv - 1) * sk.inc;
    if (sk.type === 'active') {
      if (lv >= sk.max) addEff(sk.eff, sk.res);
      if (G.activeSkill === sk.id) addEff(sk.eff, baseVal);
    } else {
      // 被動雙層功法：常駐生效，放入高效槽放大 2.5 倍
      const mult = G.passiveSkills.includes(sk.id) ? 2.5 : 1;
      addEff(sk.eff, baseVal * mult);
    }
  });

  db.pets.forEach((p) => {
    const lv = G.pets[p.id] || 0;
    if (lv > 0) {
      addEff(p.pEff, p.pb + (lv - 1) * p.pInc);
      if (G.activePet === p.id) {
        addEff(p.aEff, p.ab + (lv - 1) * p.aInc);
      }
    }
  });

  const bld08Lv = G.blds.bld_08 || 0;
  if (bld08Lv > 0) {
    st.bondBonus += getPartnerHouseBondBonus(bld08Lv);
  }
  const bondMult = 1 + st.bondBonus;
  db.partners.forEach((pt) => {
    const aff = clampPartnerAffinity(G.partners[pt.id] || 0);
    if (aff > 0) {
      const mainMult = G.mainPartner === pt.id ? 2 : 1;
      addEff(
        pt.eff,
        (pt.b + Math.floor(aff / PARTNER_AFFINITY_PER_LV) * pt.inc) * bondMult * mainMult
      );
    }
  });

  if (G.sect) {
    const sc = db.sects.find((x) => x.id === G.sect);
    const rkMult = db.sectRanks[G.sectRank]?.auraMult || 1 + G.sectRank * 0.1;
    if (sc) {
      if (sc.bonuses?.length) {
        sc.bonuses.forEach((b) => addEff(b.eff, b.val * rkMult));
      } else {
        addEff(sc.eff, sc.val * rkMult);
      }
    }
  }

  db.cities.forEach((c) => {
    if (G.sect && G.cityOwner[c.id] === G.sect) {
      addEff(c.eff, c.val);
    }
  });

  db.achievements.forEach((a) => {
    if (G.runAch[a.id]) {
      if (a.bonuses?.length) {
        a.bonuses.forEach((b) => addEff(b.eff, b.val));
      } else {
        addEff(a.eff, a.val);
      }
    }
  });

  // 臨時奇遇增益
  const now = Date.now();
  const tb = G.tempBuffs;
  if (tb) {
    if (tb.qiEnd && now < tb.qiEnd) st.qiBonus += tb.qiBonus || 0;
    if (tb.alchemyEnd && now < tb.alchemyEnd) st.alchemyBonus += tb.alchemyBonus || 0;
    if (tb.critEnd && now < tb.critEnd) st.crit += tb.critBonus || 0;
    if (tb.dodgeEnd && now < tb.dodgeEnd) st.dodge += tb.dodgeBonus || 0;
    if (tb.btEnd && now < tb.btEnd) st.btBonus += tb.btBonus || 0;
    if (tb.allStatEnd && now < tb.allStatEnd) st.allStat += tb.allStatBonus || 0;
  }

  if (st.allLuck > 0) {
    st.allStat += st.allLuck;
    st.qiBonus += st.allLuck;
    st.stoneBonus += st.allLuck;
    st.btBonus += st.allLuck * 0.25;
  }

  return st;
}

export function getEqForgeLevel(G: GameState, eqId: string): number {
  return (G.eqForge && G.eqForge[eqId]) || 0;
}

export function getForgeCostDiscount(bld05Lv = 0): number {
  return bld05Lv > 0 ? Math.min(0.25, 0.01 + (bld05Lv - 1) * 0.003) : 0;
}

export function getDemonDurationReduction(bld07Lv = 0): number {
  return bld07Lv > 0 ? Math.min(0.5, 0.02 + (bld07Lv - 1) * 0.012) : 0;
}

export function getDemonDurationMs(baseMs: number, bld07Lv = 0): number {
  return Math.max(60000, Math.round(baseMs * (1 - getDemonDurationReduction(bld07Lv))));
}

export function getPartnerHouseBondBonus(bld08Lv = 0): number {
  return bld08Lv > 0 ? 0.03 + (bld08Lv - 1) * 0.015 : 0;
}

export function getDualCdReduction(bld08Lv = 0): number {
  return bld08Lv > 0 ? Math.min(0.35, 0.02 + (bld08Lv - 1) * 0.008) : 0;
}

export function getDualCdSec(baseCd: number, bld08Lv = 0): number {
  return Math.max(60, Math.round(baseCd * (1 - getDualCdReduction(bld08Lv))));
}

export function getForgeStoneCost(
  eq: EquipmentConfig,
  curLv: number,
  bld05Lv = 0
): number {
  const anchor = eq.price > 0 ? Math.max(30, Math.floor(eq.price * 0.24)) : 35;
  const phaseMult =
    curLv >= 15 ? 1.65 : curLv >= 10 ? 1.38 : curLv >= 5 ? 1.18 : 1;
  const discount = getForgeCostDiscount(bld05Lv);
  return Math.max(20, Math.floor(anchor * Math.pow(1.33, curLv) * phaseMult * (1 - discount)));
}

export const MIN_SIEGE_COMMAND_RANK = 3; // 內門執事以上方可親自帶隊攻城
export const AUTO_DUAL_EFFICIENCY = 0.3; // 自動雙修收益倍率（手動為 100%）

export function getMaxAlchemyQueue(bld04Lv: number): number {
  if (bld04Lv <= 0) return 0;
  return Math.min(30, 5 + (bld04Lv - 1));
}

export const EFFECT_LABELS: Record<EffectKey, string> = {
  none: '無特殊效果',
  crit: '暴擊率',
  critDmg: '暴擊傷害',
  lifesteal: '攻擊吸血',
  dodge: '閃避率',
  reflect: '受擊反傷',
  qiBonus: '自動吐納',
  stoneBonus: '靈石收益',
  dualBonus: '雙修加成',
  offlineBonus: '離線收益',
  armorBreak: '破甲無視',
  btBonus: '突破成功率',
  failReduce: '心魔抗性',
  herbBonus: '靈草採集',
  ageBonus: '自然壽元',
  regen: '每回回血',
  alchemyBonus: '煉丹加成',
  bondBonus: '道侶好感',
  homeBonus: '洞府效率',
  sectBonus: '宗門貢獻',
  allLuck: '全體氣運',
  allStat: '全戰力',
};

export function formatPrecisePct(val: number): string {
  const pct = Number((val * 100).toFixed(3));
  return `${pct}%`;
}

export function formatEffectDesc(eff: EffectKey, val: number): string {
  if (!eff || eff === 'none' || val <= 0) return '無特殊效果';
  const name = EFFECT_LABELS[eff] || eff;
  const pctStr = (val * 100).toFixed(val * 100 >= 10 || Number.isInteger(val * 100) ? 0 : 1);
  return `${name} +${pctStr}%`;
}

export function getTowerSweepStoneReward(tw: TowerTierConfig): number {
  return Math.floor(tw.sweepS * 1.15);
}

export function getTowerBossExtraStone(tw: TowerTierConfig): number {
  return Math.floor(tw.sweepS * 0.65);
}

export function getEqPowerDetail(
  eqPow: number,
  forgeLv: number,
  bld05Lv = 0
): { actualPow: number; pctBoost: number } {
  if (forgeLv <= 0) return { actualPow: eqPow, pctBoost: 0 };
  const bldMult = 1 + bld05Lv * 0.03;
  const bonusRatio = (forgeLv * 0.25 + Math.pow(forgeLv, 1.85) * 0.045) * bldMult;
  return {
    actualPow: Math.floor(eqPow * (1 + bonusRatio)),
    pctBoost: Math.round(bonusRatio * 100),
  };
}

export function getFortifyCost(baseDef: number, curDefAdd: number): number {
  const stacks = Math.max(0, Math.floor(Math.max(0, curDefAdd) / 100));
  const anchor = Math.max(1200, Math.floor(baseDef * 4));
  return Math.floor(anchor * Math.pow(1.65, stacks));
}

export interface PartnerFavoriteGiftInfo {
  kind: 'herb' | 'pill' | 'mat';
  key: string;
  label: string;
  costQty: number;
  owned: number;
  gain: number;
  unit: string;
}

export function resolvePartnerFavoriteGift(
  db: GameDB,
  G: GameState,
  giftName: string
): PartnerFavoriteGiftInfo {
  const clean = (giftName || '').trim();
  if (clean === '基礎靈草') {
    return {
      kind: 'herb',
      key: 'herb',
      label: '基礎靈草',
      costQty: 25,
      owned: Math.floor(G.herb || 0),
      gain: 35,
      unit: '株',
    };
  }
  const pill = db.pills.find((p) => p.name === clean);
  if (pill) {
    return {
      kind: 'pill',
      key: pill.id,
      label: pill.name,
      costQty: 1,
      owned: Math.floor(G.pills[pill.id] || 0),
      gain: 40,
      unit: '顆',
    };
  }
  const seed = db.seeds.find(
    (s) => s.mat !== '無' && (s.mat === clean || clean.includes(s.mat) || s.name.includes(clean))
  );
  if (seed) {
    return {
      kind: 'mat',
      key: seed.mat,
      label: clean,
      costQty: 1,
      owned: Math.floor(G.mats[seed.mat] || 0),
      gain: 40,
      unit: '份',
    };
  }
  return {
    kind: 'mat',
    key: clean,
    label: clean,
    costQty: 1,
    owned: Math.floor(G.mats[clean] || 0),
    gain: 35,
    unit: '份',
  };
}

export function sendGameNotification(title: string, body: string, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(title, {
              body,
              icon: './pwa-192x192.png',
              badge: './pwa-192x192.png',
              tag: 'xiuxian-siege-alert',
            });
          }
          new Notification(title, { body, icon: './pwa-192x192.png' });
          return undefined;
        })
        .catch(() => {
          try {
            new Notification(title, { body, icon: './pwa-192x192.png' });
          } catch {
            // ignore
          }
        });
    } else {
      new Notification(title, { body, icon: './pwa-192x192.png' });
    }
  } catch {
    // ignore unsupported environments
  }
}

export function calcPower(db: GameDB, G: GameState, st?: ComputedStats): number {
  const stats = st || calcStats(db, G);
  const rm = db.realms[G.r] || db.realms[0];
  let pow = G.basePow * Math.pow(1.22, G.lv - 1) * (G.lv === 10 ? rm.peakMult : 1);

  const bld05Lv = G.blds.bld_05 || 0;
  (['weapon', 'armor', 'relic'] as const).forEach((slot) => {
    const eq = db.equipments.find((e) => e.id === G.eq[slot]);
    if (eq) {
      const flv = getEqForgeLevel(G, eq.id);
      pow += getEqPowerDetail(eq.pow, flv, bld05Lv).actualPow;
    }
  });

  if (G.activePet) {
    const p = db.pets.find((x) => x.id === G.activePet);
    const plv = G.pets[G.activePet] || 1;
    const petMult = 1 + (G.blds.bld_06 || 0) * 0.05;
    if (p) pow += p.pow * Math.pow(p.powM, plv - 1) * petMult;
  }

  if (Date.now() < G.dualEnd && G.mainPartner) {
    const mp = db.partners.find((x) => x.id === G.mainPartner);
    if (mp) {
      const eff = G.dualIsAuto ? AUTO_DUAL_EFFICIENCY : 1;
      pow *= 1 + mp.dualB * (1 + stats.dualBonus) * eff;
    }
  }

  return Math.floor(pow * (1 + stats.allStat));
}

export function calcRates(db: GameDB, G: GameState, st?: ComputedStats): ComputedRates {
  const stats = st || calcStats(db, G);
  const homeMult = 1 + stats.homeBonus;
  const b1 = G.blds.bld_01 || 1;
  const b2 = G.blds.bld_02 || 0;
  const b3 = G.blds.bld_03 || 0;

  let qiSec = (1 + (b1 - 1) * 0.65) * homeMult * (1 + stats.qiBonus) * Math.pow(3.0, G.r);
  if (Date.now() < G.demonEnd) qiSec *= 0.5;
  const mindEnd = G.tempBuffs?.mindDebuffEnd || 0;
  const mindPenalty = G.tempBuffs?.mindDebuffVal || 0;
  if (Date.now() < mindEnd && mindPenalty > 0) {
    qiSec *= Math.max(0.2, 1 - mindPenalty);
  }
  if (Date.now() < G.dualEnd) {
    const eff = G.dualIsAuto ? AUTO_DUAL_EFFICIENCY : 1;
    qiSec *= 1 + (0.35 + stats.dualBonus) * eff;
  }

  const stoneSec =
    (0.15 + b2 * 0.075) * homeMult * Math.pow(3.65, G.r) * (1 + stats.stoneBonus);
  const herbSec =
    (0.08 + b3 * 0.08) * homeMult * (1 + stats.herbBonus) * Math.pow(2.8, G.r);

  return { qiSec, stoneSec, herbSec };
}

export function getBtChance(db: GameDB, G: GameState, st: ComputedStats, selBtPill: string): number {
  const rm = db.realms[G.r] || db.realms[0];
  let ch = rm.btRate - (G.lv - 1) * rm.btDecay + st.btBonus;
  if (selBtPill) {
    const p = db.pills.find((x) => x.id === selBtPill);
    if (p && p.eff === 'btBonus') ch += p.val;
  }
  return Math.max(rm.btMin || 0.02, Math.min(1.0, ch));
}

export interface BattleEnemySeed {
  name: string;
  title?: string;
  power: number;
  isBoss?: boolean;
  spriteKind?: BattleSpriteKind;
  skillPool?: string[];
}

export interface BattleSimInput {
  enemies: BattleEnemySeed[];
  st: ComputedStats;
  myPow: number;
  playerName: string;
  playerTitle?: string;
  playerSpriteKind?: BattleSpriteKind;
  activeSkillName?: string;
  petName?: string;
  title: string;
  subtitle: string;
  arenaTheme: BattleArenaTheme;
}

export function simulateBattleReplay(
  input: BattleSimInput
): Omit<BattleReplayData, 'id' | 'outcomeTitle' | 'outcomeSummary' | 'rewards'> {
  const playerMaxHp = Math.max(12, Math.round(input.myPow * 5.2));
  let myHp = playerMaxHp;

  const enemyCount = Math.max(1, input.enemies.length);
  // 群戰協調係數：避免 1 對多時敵方全員滿額輸出與血量造成指數級難度失衡
  const enemyHpMult = enemyCount > 1 ? 3.4 : 3.8;
  const enemyPackAtkMult = enemyCount > 1 ? 1 / Math.pow(enemyCount, 0.25) : 1;

  const foes = input.enemies.map((e, idx) => {
    const maxHp = Math.max(8, Math.round(e.power * enemyHpMult));
    return {
      id: `enemy_${idx}`,
      name: e.name,
      title: e.title,
      power: e.power,
      maxHp,
      hp: maxHp,
      isBoss: e.isBoss,
      spriteKind: e.spriteKind || 'npc',
      skillPool: e.skillPool && e.skillPool.length > 0 ? e.skillPool : ['靈力突襲', '破空斬擊', '煞氣衝撞'],
    };
  });

  const playerCombatant: BattleCombatant = {
    id: 'player',
    name: input.playerName,
    title: input.playerTitle,
    power: input.myPow,
    maxHp: playerMaxHp,
    spriteKind: input.playerSpriteKind || 'player',
  };

  const enemyCombatants: BattleCombatant[] = foes.map((f) => ({
    id: f.id,
    name: f.name,
    title: f.title,
    power: f.power,
    maxHp: f.maxHp,
    isBoss: f.isBoss,
    spriteKind: f.spriteKind,
  }));

  const events: BattleActionEvent[] = [];
  let hadCrit = false;
  let totalRounds = 1;
  const playerBasicMoves = input.playerSpriteKind === 'sect_army'
    ? ['三軍齊射', '破陣重鋒', '仙陣合擊']
    : ['御劍斬', '流雲指', '太虛劍氣'];

  for (let round = 1; round <= 25; round++) {
    totalRounds = round;
    const targetIdx = foes.findIndex((f) => f.hp > 0);
    if (targetIdx === -1) {
      return {
        title: input.title,
        subtitle: input.subtitle,
        arenaTheme: input.arenaTheme,
        player: playerCombatant,
        enemies: enemyCombatants,
        activeSkillName: input.activeSkillName,
        petName: input.petName,
        win: true,
        hadCrit,
        rounds: round - 1 || 1,
        events,
      };
    }

    const target = foes[targetIdx];
    const useActiveSkill = Boolean(input.activeSkillName) && (round === 1 || round % 3 === 1);
    const skillName = useActiveSkill
      ? input.activeSkillName!
      : playerBasicMoves[(round - 1) % playerBasicMoves.length];

    const variance = 0.94 + Math.random() * 0.12;
    const activeSkillMult = useActiveSkill ? 1.25 : 1;
    let rawDmg = input.myPow * (1 + input.st.armorBreak * 0.55) * activeSkillMult * variance;
    const isCrit = Math.random() <= input.st.crit;
    if (isCrit) {
      rawDmg *= input.st.critDmg;
      hadCrit = true;
    }
    const dmg = Math.max(1, Math.round(rawDmg));
    target.hp = Math.max(0, target.hp - dmg);

    const prevHp = myHp;
    const healAmt = rawDmg * input.st.lifesteal + playerMaxHp * input.st.regen;
    myHp = Math.min(playerMaxHp, Math.round(myHp + healAmt));
    const actualHeal = Math.max(0, myHp - prevHp);
    const killedTarget = target.hp <= 0;

    events.push({
      round,
      actorSide: 'player',
      actorIndex: 0,
      actorName: playerCombatant.name,
      targetSide: 'enemy',
      targetIndex: targetIdx,
      targetName: target.name,
      skillName,
      dmg,
      isCrit,
      isDodged: false,
      heal: actualHeal,
      reflectDmg: 0,
      playerHpAfter: myHp,
      enemyHpsAfter: foes.map((f) => f.hp),
      killedTarget,
      logText: `【第${round}回】${playerCombatant.name}施展《${skillName}》${isCrit ? '暴擊重創' : '命中'} ${target.name}，造成 ${fmt(dmg)} 傷害${actualHeal > 0 ? `（回血 +${fmt(actualHeal)}）` : ''}${killedTarget ? '，將其擊潰！' : '。'}`,
    });

    if (foes.every((f) => f.hp <= 0)) {
      return {
        title: input.title,
        subtitle: input.subtitle,
        arenaTheme: input.arenaTheme,
        player: playerCombatant,
        enemies: enemyCombatants,
        activeSkillName: input.activeSkillName,
        petName: input.petName,
        win: true,
        hadCrit,
        rounds: round,
        events,
      };
    }

    for (let eIdx = 0; eIdx < foes.length; eIdx++) {
      const f = foes[eIdx];
      if (f.hp <= 0) continue;
      const eSkill = f.skillPool[(round + eIdx) % f.skillPool.length];
      const dodged = Math.random() <= input.st.dodge;
      let eDmg = 0;
      let reflectDmg = 0;

      if (!dodged) {
        const eVar = 0.93 + Math.random() * 0.14;
        eDmg = Math.max(1, Math.round(f.power * enemyPackAtkMult * eVar));
        myHp = Math.max(0, myHp - eDmg);
        if (input.st.reflect > 0) {
          reflectDmg = Math.max(1, Math.round(eDmg * input.st.reflect));
          f.hp = Math.max(0, f.hp - reflectDmg);
        }
      }

      events.push({
        round,
        actorSide: 'enemy',
        actorIndex: eIdx,
        actorName: f.name,
        targetSide: 'player',
        targetIndex: 0,
        targetName: playerCombatant.name,
        skillName: eSkill,
        dmg: eDmg,
        isCrit: false,
        isDodged: dodged,
        heal: 0,
        reflectDmg,
        playerHpAfter: myHp,
        enemyHpsAfter: foes.map((x) => x.hp),
        killedTarget: f.hp <= 0,
        logText: dodged
          ? `【第${round}回】${f.name}使出《${eSkill}》，被 ${playerCombatant.name} 身法靈巧閃避！`
          : `【第${round}回】${f.name}攻來《${eSkill}》，造成 ${fmt(eDmg)} 傷害${reflectDmg > 0 ? `（反震 ${fmt(reflectDmg)}）` : ''}。`,
      });

      if (myHp <= 0) {
        return {
          title: input.title,
          subtitle: input.subtitle,
          arenaTheme: input.arenaTheme,
          player: playerCombatant,
          enemies: enemyCombatants,
          activeSkillName: input.activeSkillName,
          petName: input.petName,
          win: false,
          hadCrit,
          rounds: round,
          events,
        };
      }
    }
  }

  return {
    title: input.title,
    subtitle: input.subtitle,
    arenaTheme: input.arenaTheme,
    player: playerCombatant,
    enemies: enemyCombatants,
    activeSkillName: input.activeSkillName,
    petName: input.petName,
    win: myHp > 0,
    hadCrit,
    rounds: totalRounds,
    events,
  };
}

export function runMultiBattle(
  enemies: number[],
  st: ComputedStats,
  myP: number
): { win: boolean; count: number; hadCrit: boolean; rounds: number } {
  const sim = simulateBattleReplay({
    enemies: enemies.map((p, idx) => ({ name: `敵手${idx + 1}`, power: p })),
    st,
    myPow: myP,
    playerName: '道友',
    title: '決鬥',
    subtitle: '',
    arenaTheme: 'duel',
  });
  return { win: sim.win, count: enemies.length, hadCrit: sim.hadCrit, rounds: sim.rounds };
}

const NPC_SURNAMES = [
  '林', '蘇', '陸', '葉', '沈', '顧', '謝', '楚', '蕭', '秦',
  '白', '江', '洛', '雲', '風', '花', '柳', '唐', '韓', '陳',
  '趙', '宋', '周', '吳', '鄭', '王', '李', '張', '劉', '楊',
  '黃', '何', '高', '羅', '梁', '徐', '朱', '孫', '胡', '郭',
  '許', '傅', '程', '曹', '彭', '呂', '薛', '雷', '賀', '殷',
  '魏', '陶', '姜', '喻', '柏', '潘', '葛', '范', '方', '石',
  '段', '裴', '寧', '齊', '孟', '溫', '燕', '紀', '夏', '墨',
  '黎', '莫', '容', '季', '虞', '慕容', '歐陽', '上官', '南宮', '司徒',
  '東方', '獨孤', '百里', '諸葛', '皇甫', '軒轅', '公孫', '司馬', '令狐', '長孫',
];

const NPC_GIVEN_A = [
  '清', '玄', '塵', '羽', '霜', '雪', '寒', '青', '雲', '風',
  '星', '辰', '月', '瀾', '楓', '墨', '炎', '霄', '景', '明',
  '玉', '靈', '芷', '若', '瑤', '曦', '淵', '澤', '凌', '逸',
  '修', '遠', '策', '書', '劍', '鋒', '鴻', '飛', '鶴', '松',
  '竹', '梅', '蘭', '舟', '安', '寧', '誠', '道', '真', '虛',
  '靜', '無', '念', '離', '歌', '夢', '幽', '蒼', '穹', '傲',
  '照', '臨', '衍', '衡', '昭', '瑜', '瑾', '澈', '棠', '微',
  '凝', '煙', '嵐', '錦', '珩', '硯', '川', '素', '華', '知',
];

const NPC_GIVEN_B = [
  '秋', '嵐', '軒', '宇', '凡', '陽', '陰', '然', '初', '弦',
  '舟', '川', '瀾', '羽', '塵', '霄', '鳴', '澤', '明', '淵',
  '清', '霜', '雪', '月', '星', '河', '山', '海', '松', '柏',
  '竹', '鶴', '歸', '尋', '遙', '寂', '空', '影', '痕', '光',
  '曜', '辰', '熙', '和', '平', '定', '守', '心', '意', '語',
  '書', '琴', '棋', '畫', '劍', '歌', '行', '止', '生', '滅',
  '璃', '瑤', '瑩', '華', '容', '婉', '柔', '凝', '舒', '雅',
  '風', '雲', '雷', '電', '炎', '冰', '霖', '露', '煙', '霞',
];

const SHAOLIN_PREFIX = ['玄', '慧', '悟', '覺', '空', '法', '淨', '澄', '明', '寂', '渡', '弘'];
const SHAOLIN_SUFFIX = [
  '空', '能', '明', '悟', '靜', '悲', '慈', '渡', '禪', '真',
  '海', '圓', '通', '嚴', '印', '照', '心', '智', '遠', '定',
  '忍', '善', '行', '念', '性', '海', '雲', '峰', '林', '泉',
];

const npcNameTableCache = new Map<string, Map<number, string>>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface BalancedNpcSlot {
  sectName: string;
  initP: number;
  maxP: number;
}

interface BalancedNpcPlan {
  topOverrides: Map<number, { initP: number; maxP: number }>;
  genSlots: Map<number, BalancedNpcSlot>;
}

const balancedNpcSlotCache = new Map<string, BalancedNpcPlan>();

function normalizeSectBaseName(sect: string): string {
  const idx = sect.indexOf('(');
  return idx > 0 ? sect.slice(0, idx) : sect;
}

function evalBalancedRankCurve(
  targetRank: number,
  jitterUnit: number
): { initP: number; maxP: number } {
  const clamped = Math.max(1, Math.min(1000, targetRank));
  const u = (1000 - clamped) / 999; // 0 at #1000, 1 at #1
  const jitter = 0.975 + jitterUnit * 0.05; // 0.975 ~ 1.025
  // 練氣1層(#1000≈32) -> 練氣8層(#650≈420) -> 築基中(#500≈1280) -> 金丹初(#300≈5600)
  // -> 金丹圓滿/元嬰初(#100≈24500) -> 元嬰圓滿(#1≈51200)
  const baseInit = 32 * Math.pow(1600, u);
  // 90天巔峰：#1000≈25萬(元嬰) -> #500≈2.6億(合體) -> #100≈400億(真仙初) -> #1≈2375億(真仙圓滿)
  const baseMax = 250000 * Math.pow(950000, Math.pow(u, 1.25));
  return {
    initP: Math.max(25, Math.round(baseInit * jitter)),
    maxP: Math.max(250000, Math.round(baseMax * jitter)),
  };
}

function getBalancedNpcSlots(db: GameDB): BalancedNpcPlan {
  const key = `${db.sects.length}_${db.rankTop.length}`;
  const cached = balancedNpcSlotCache.get(key);
  if (cached) return cached;

  const sectNames = db.sects.map((s) => s.name);
  const sectCount = sectNames.length;
  const BAND_SIZE = Math.max(20, sectCount + 4); // 18 門派各 1 席 + 4 江湖散修 = 每階 22 席
  const FREELANCERS_PER_BAND = Math.max(2, BAND_SIZE - sectCount);

  const topRanks = new Set(db.rankTop.map((t) => t.rank));
  const topOverrides = new Map<number, { initP: number; maxP: number }>();
  const occupiedRank = new Set<number>();
  const bandSectHas = new Map<number, Set<string>>();
  const bandFreelancers = new Map<number, number>();
  const memberCount = new Map<string, number>();

  sectNames.forEach((n) => memberCount.set(n, 0));

  const getBandSet = (b: number): Set<string> => {
    let s = bandSectHas.get(b);
    if (!s) {
      s = new Set<string>();
      bandSectHas.set(b, s);
    }
    return s;
  };

  const markPlacement = (rank: number, baseSect: string) => {
    occupiedRank.add(rank);
    const b = Math.floor((rank - 1) / BAND_SIZE);
    if (baseSect === '江湖散修' || !memberCount.has(baseSect)) {
      bandFreelancers.set(b, (bandFreelancers.get(b) || 0) + 1);
    } else {
      getBandSet(b).add(baseSect);
      memberCount.set(baseSect, (memberCount.get(baseSect) || 0) + 1);
    }
  };

  // 1. 將 CSV 中的 50 位名宿依門派順位平均鋪排至對應階位，避免單一門派扎堆或出現戰力斷層
  const sortedTop = [...db.rankTop].sort((a, b) => a.rank - b.rank);
  const perSectSeen = new Map<string, number>();
  const bandBuckets = new Map<number, typeof sortedTop>();

  sortedTop.forEach((t) => {
    const baseSect = normalizeSectBaseName(t.sect);
    const isDarkHorse = t.initPow < 100 && t.maxPow > 10_000_000;
    const isOuterSenior = t.name.includes('大師兄');

    if (isDarkHorse) {
      // 保留黑馬天驕（如韓立誠）低開高走的特色，開局位於練氣後段，隨時間衝入百強
      let r = 885;
      while (occupiedRank.has(r) && r > 1) r--;
      markPlacement(r, baseSect);
      topOverrides.set(t.rank, { initP: 78, maxP: 38_000_000_000 });
      return;
    }

    if (isOuterSenior) {
      // 外門大師兄位於練氣後期區段（約第 650 名），作為前期勁敵而非擠進百強
      let r = 650;
      while (occupiedRank.has(r) && r > 1) r--;
      markPlacement(r, baseSect);
      topOverrides.set(t.rank, evalBalancedRankCurve(r, ((t.rank * 37) % 100) / 100));
      return;
    }

    const localIdx = perSectSeen.get(baseSect) || 0;
    perSectSeen.set(baseSect, localIdx + 1);
    const bucket = bandBuckets.get(localIdx) || [];
    bucket.push(t);
    bandBuckets.set(localIdx, bucket);
  });

  Array.from(bandBuckets.keys())
    .sort((a, b) => a - b)
    .forEach((bandIdx) => {
      const bucket = bandBuckets.get(bandIdx) || [];
      let cursor = bandIdx * BAND_SIZE + 1;
      bucket.forEach((t) => {
        while (occupiedRank.has(cursor) && cursor < 1000) cursor++;
        const assignedRank = Math.min(1000, cursor);
        const baseSect = normalizeSectBaseName(t.sect);
        markPlacement(assignedRank, baseSect);
        const jitterUnit = ((t.rank * 53 + bandIdx * 17) % 100) / 100;
        const curve = evalBalancedRankCurve(assignedRank, jitterUnit);
        topOverrides.set(t.rank, curve);
        cursor = assignedRank + 1;
      });
    });

  // 2. 將其餘 950 位修士依階位蛇形輪換補齊至 18 大門派與江湖散修，確保每派從高到低階梯完整且戰力均衡
  const genIndices: number[] = [];
  for (let i = 1; i <= 1000; i++) {
    if (!topRanks.has(i)) genIndices.push(i);
  }

  const genSlots = new Map<number, BalancedNpcSlot>();
  let genCursor = 0;

  for (let rank = 1; rank <= 1000; rank++) {
    if (occupiedRank.has(rank)) continue;
    if (genCursor >= genIndices.length) break;

    const b = Math.floor((rank - 1) / BAND_SIZE);
    const posInBand = (rank - 1) % BAND_SIZE;
    const bSet = getBandSet(b);
    const curFree = bandFreelancers.get(b) || 0;

    // 找出本階尚未入列的門派
    const missingSects: string[] = [];
    for (let k = 0; k < sectCount; k++) {
      const rotIdx =
        b % 2 === 0
          ? (k + b * 5) % sectCount
          : (sectCount - 1 - ((k + b * 5) % sectCount) + sectCount) % sectCount;
      const cand = sectNames[rotIdx];
      if (!bSet.has(cand)) missingSects.push(cand);
    }

    const wantFreelancer =
      sectCount === 0 ||
      missingSects.length === 0 ||
      (curFree < FREELANCERS_PER_BAND &&
        posInBand % 5 === 4 &&
        BAND_SIZE - posInBand > missingSects.length);

    let sectName = '江湖散修';
    if (!wantFreelancer) {
      // 在尚未於本階登場的門派中，優先挑選目前總人數最少者，兼顧每階覆蓋與總數平衡
      let picked = missingSects[0];
      let pickedCnt = memberCount.get(picked) || 0;
      for (let m = 1; m < missingSects.length; m++) {
        const cand = missingSects[m];
        const cnt = memberCount.get(cand) || 0;
        if (cnt < pickedCnt) {
          picked = cand;
          pickedCnt = cnt;
        }
      }
      sectName = picked;
    }

    markPlacement(rank, sectName);

    const npcIdx = genIndices[genCursor++];
    const jitterUnit = ((npcIdx * 41 + rank * 19) % 100) / 100;
    const { initP, maxP } = evalBalancedRankCurve(rank, jitterUnit);
    genSlots.set(npcIdx, { sectName, initP, maxP });
  }

  const plan: BalancedNpcPlan = { topOverrides, genSlots };
  if (balancedNpcSlotCache.size > 4) balancedNpcSlotCache.clear();
  balancedNpcSlotCache.set(key, plan);
  return plan;
}

function getNpcNameMap(db: GameDB, seed: number): Map<number, string> {
  const cacheKey = `${seed}_${db.sects.length}`;
  const cached = npcNameTableCache.get(cacheKey);
  if (cached) return cached;

  const rng = mulberry32(seed);
  const used = new Set<string>();
  db.rankTop.forEach((t) => used.add(t.name));
  const { genSlots } = getBalancedNpcSlots(db);

  const map = new Map<number, string>();
  for (let i = 1; i <= 1000; i++) {
    const slot = genSlots.get(i);
    if (!slot) continue;
    const isShaolin = slot.sectName === '少林寺';

    let candidate = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      if (isShaolin) {
        const p = SHAOLIN_PREFIX[Math.floor(rng() * SHAOLIN_PREFIX.length)];
        const s = SHAOLIN_SUFFIX[Math.floor(rng() * SHAOLIN_SUFFIX.length)];
        if (p === s) continue;
        candidate = `${p}${s}`;
      } else {
        const sur = NPC_SURNAMES[Math.floor(rng() * NPC_SURNAMES.length)];
        const a = NPC_GIVEN_A[Math.floor(rng() * NPC_GIVEN_A.length)];
        const useSingle = sur.length === 1 && rng() < 0.14;
        if (useSingle) {
          candidate = `${sur}${a}`;
        } else {
          const b = NPC_GIVEN_B[Math.floor(rng() * NPC_GIVEN_B.length)];
          if (a === b) continue;
          candidate = `${sur}${a}${b}`;
        }
      }
      if (!used.has(candidate)) break;
    }

    if (!candidate || used.has(candidate)) {
      const sur = NPC_SURNAMES[i % NPC_SURNAMES.length];
      const a = NPC_GIVEN_A[(i * 7) % NPC_GIVEN_A.length];
      const b = NPC_GIVEN_B[(i * 13) % NPC_GIVEN_B.length];
      candidate = `${sur}${a}${b}`;
    }
    used.add(candidate);
    map.set(i, candidate);
  }

  if (npcNameTableCache.size > 4) npcNameTableCache.clear();
  npcNameTableCache.set(cacheKey, map);
  return map;
}

function inferTopNpcSectTitle(name: string, desc: string): string | null {
  const combined = `${name} ${desc}`;
  if (
    combined.includes('道祖') ||
    combined.includes('祖師') ||
    combined.includes('初祖') ||
    combined.includes('太上長老') ||
    combined.includes('老僧') ||
    combined.includes('老祖') ||
    combined.includes('宿老')
  ) {
    return '太上長老';
  }
  if (
    combined.includes('掌門') ||
    combined.includes('掌教') ||
    combined.includes('谷主') ||
    combined.includes('莊主') ||
    combined.includes('門主') ||
    combined.includes('宗主') ||
    combined.includes('家主') ||
    combined.includes('宮主') ||
    combined.includes('城主')
  ) {
    return '一派掌門';
  }
  if (combined.includes('長老') || combined.includes('護法')) {
    return '護法長老';
  }
  if (combined.includes('首座')) {
    return '一峰首座';
  }
  if (combined.includes('真傳')) {
    return '真傳弟子';
  }
  if (combined.includes('外門大師兄')) {
    return '外門弟子';
  }
  return null;
}

export function fmtGrowthRate(powPerSec: number): string {
  if (!Number.isFinite(powPerSec) || powPerSec <= 0) return '+1/時';
  if (powPerSec >= 10) return `+${fmt(powPerSec)}/秒`;
  if (powPerSec >= 1) return `+${Number(powPerSec.toFixed(1))}/秒`;
  const perMin = powPerSec * 60;
  if (perMin >= 10) return `+${fmt(perMin)}/分`;
  if (perMin >= 1) return `+${Number(perMin.toFixed(1))}/分`;
  const perHour = Math.max(1, Math.round(powPerSec * 3600));
  return `+${fmt(perHour)}/時`;
}

const NPC_CURVE_T0 = 0.002; // ~2.88 分鐘偏移，使開局成長斜率平滑且有感
const NPC_CURVE_EXP = 0.6;
const NPC_CURVE_DENOM = Math.pow(90 + NPC_CURVE_T0, NPC_CURVE_EXP) - Math.pow(NPC_CURVE_T0, NPC_CURVE_EXP);

function evalNpcCurveProgress(effectiveSec: number): number {
  const tDays = Math.max(0, effectiveSec / 86400);
  if (tDays <= 90) {
    const num = Math.pow(tDays + NPC_CURVE_T0, NPC_CURVE_EXP) - Math.pow(NPC_CURVE_T0, NPC_CURVE_EXP);
    return Math.max(0, num / NPC_CURVE_DENOM);
  }
  // 超過 90 天後仍持續穩健成長，不鎖死上限
  return 1 + Math.log1p((tDays - 90) / 30) * 0.15;
}

function hashNpcUnit(seed: number, index: number): number {
  let h = Math.imul((seed ^ (index * 2654435761)) >>> 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function evalNpcDynamicState(
  initP: number,
  maxP: number,
  elapsedSec: number,
  unitHash: number,
  isTop: boolean,
  isRival: boolean
): { pow: number; powPerSec: number; breakingThrough: boolean } {
  const safeInit = Math.max(1, initP);
  const safeMax = Math.max(safeInit * 1.25, maxP);
  const logRatio = Math.log(safeMax / safeInit);

  const baseTalent = isTop ? 0.92 + unitHash * 0.16 : 0.9 + unitHash * 0.2;
  const talent = baseTalent * (isRival ? 1.14 : 1.0);
  const rivalMult = isRival ? 1.15 : 1.0;

  // 每位 NPC 擁有專屬的修煉週期（15~60 分鐘），週期末尾觸發單調遞增的「破境加速」
  const cycleSec = 900 + Math.floor(unitHash * 2700);
  const evalAt = (sec: number): { pow: number; frac: number } => {
    const s = Math.max(0, sec);
    const cycles = s / cycleSec;
    const whole = Math.floor(cycles);
    const frac = cycles - whole;
    const burst = frac > 0.85 ? Math.pow((frac - 0.85) / 0.15, 2) : 0;
    const effectiveSec = s * talent + (whole + burst) * (cycleSec * 0.08 * talent);
    const prog = evalNpcCurveProgress(effectiveSec);
    const raw = safeInit * Math.exp(logRatio * prog) * rivalMult;
    return { pow: Math.max(safeInit, raw), frac };
  };

  const nowRes = evalAt(elapsedSec);
  const laterRes = evalAt(elapsedSec + 60);
  const powPerSec = Math.max(0, (laterRes.pow - nowRes.pow) / 60);

  return {
    pow: Math.floor(nowRes.pow),
    powPerSec,
    breakingThrough: elapsedSec >= 60 && nowRes.frac > 0.87,
  };
}

export function getAll1000Ranks(db: GameDB, G: GameState): RankEntry[] {
  const elapsedSec = Math.max(0, G.elapsedSec || 0);
  const seed = G.npcSeed || Math.floor(((G.startTime || 123456) % 900000000) + 100000);
  const nameMap = getNpcNameMap(db, seed);
  const { topOverrides, genSlots } = getBalancedNpcSlots(db);
  const rivalSet = new Set(G.rivalList || []);
  const topByRank = new Map(db.rankTop.map((t) => [t.rank, t]));

  const rawList: Array<Omit<RankEntry, 'rank'> & { explicitTitle?: string | null }> = [];

  for (let i = 1; i <= 1000; i++) {
    const top = topByRank.get(i);
    const unitHash = hashNpcUnit(seed, i);
    if (top) {
      const isRival = rivalSet.has(top.id);
      const ov = topOverrides.get(top.rank);
      const initP = ov?.initP ?? top.initPow;
      const maxP = ov?.maxP ?? top.maxPow;
      const dyn = evalNpcDynamicState(initP, maxP, elapsedSec, unitHash, true, isRival);
      rawList.push({
        id: top.id,
        name: top.name,
        sect: top.sect,
        pow: dyn.pow,
        powPerSec: dyn.powPerSec,
        initPow: initP,
        breakingThrough: dyn.breakingThrough,
        isPlayer: false,
        explicitTitle:
          top.sect === '江湖散修' ? '隱世散修' : inferTopNpcSectTitle(top.name, top.desc),
      });
    } else {
      const npcId = `npc_${i}`;
      const isRival = rivalSet.has(npcId);
      const slot = genSlots.get(i);
      const initP = slot?.initP ?? 32;
      const maxP = slot?.maxP ?? 15000;
      const dyn = evalNpcDynamicState(initP, maxP, elapsedSec, unitHash, false, isRival);
      rawList.push({
        id: npcId,
        name: nameMap.get(i) || `無名修士`,
        sect: slot?.sectName || '江湖散修',
        pow: dyn.pow,
        powPerSec: dyn.powPerSec,
        initPow: initP,
        breakingThrough: dyn.breakingThrough,
        isPlayer: false,
        explicitTitle: null,
      });
    }
  }

  const mySc = G.sect ? db.sects.find((s) => s.id === G.sect)?.name || '江湖散修' : '江湖散修';
  const myTitle = G.sect ? db.sectRanks[G.sectRank]?.name || '記名弟子' : '江湖散修';
  rawList.push({
    id: 'player',
    name: formatPlayerDisplayName(db, G),
    sect: mySc,
    sectTitle: myTitle,
    pow: calcPower(db, G),
    isPlayer: true,
    explicitTitle: myTitle,
  });

  rawList.sort((a, b) => b.pow - a.pow);

  // 依各宗門內實力順位，自動分配完整職位階級
  const sectGroups = new Map<string, typeof rawList>();
  rawList.forEach((item) => {
    if (item.isPlayer) return;
    const baseSect = normalizeSectBaseName(item.sect);
    if (baseSect === '江湖散修') {
      item.sectTitle = item.explicitTitle || '江湖散修';
      return;
    }
    const arr = sectGroups.get(baseSect);
    if (arr) arr.push(item);
    else sectGroups.set(baseSect, [item]);
  });

  sectGroups.forEach((members) => {
    const hasExplicitMaster = members.some((m) => m.explicitTitle === '一派掌門');
    let assignedMaster = hasExplicitMaster;
    const total = Math.max(1, members.length - 1);

    members.forEach((m, idx) => {
      if (m.explicitTitle) {
        m.sectTitle = m.explicitTitle;
        return;
      }
      if (!assignedMaster && idx <= 2) {
        m.sectTitle = '一派掌門';
        assignedMaster = true;
        return;
      }
      const posRatio = idx / total;
      if (idx <= 1) m.sectTitle = '太上長老';
      else if (idx === 2) m.sectTitle = '代理掌門';
      else if (posRatio <= 0.14) m.sectTitle = '護法長老';
      else if (posRatio <= 0.24) m.sectTitle = '一峰首座';
      else if (posRatio <= 0.36) m.sectTitle = '真傳弟子';
      else if (posRatio <= 0.5) m.sectTitle = '核心弟子';
      else if (posRatio <= 0.64) m.sectTitle = '內門執事';
      else if (posRatio <= 0.78) m.sectTitle = '內門弟子';
      else if (posRatio <= 0.9) m.sectTitle = '外門弟子';
      else m.sectTitle = '記名弟子';
    });
  });

  return rawList.map(({ explicitTitle: _et, ...item }, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function calcArmyPower(db: GameDB, G: GameState, sectId: string | null): number {
  if (!sectId) return 0;
  const sc = db.sects.find((s) => s.id === sectId);
  const pop = G.sectPop[sectId] || (sc ? sc.pop : 280);
  const ownedCount = db.cities.filter((c) => G.cityOwner[c.id] === sectId).length;
  const isMySect = G.sect === sectId;
  const rkMult = isMySect
    ? Math.max(1.8, db.sectRanks[G.sectRank]?.armyMult || 1)
    : 2.0;
  const tDays = Math.max(0, (G.elapsedSec || 0) / 86400);
  const timeArmyMult = 1 + Math.pow(tDays / 10, 0.75) * 0.65;
  // 十八大宗門基礎軍力均衡化：高階門派僅保有微幅底蘊加成（最多 +12%），避免開局出現獨霸門派
  const sectTierFactor = 1 + (sc ? sc.r * 0.02 : 0);
  const popFactor = Math.pow(Math.max(60, pop) / 280, 0.75);
  const sectBase = Math.floor(
    280 *
      sectTierFactor *
      popFactor *
      rkMult *
      (1 + ownedCount * 0.06) *
      timeArmyMult
  );
  if (!isMySect) return sectBase;

  const playerPow = calcPower(db, G);
  const playerShare =
    G.sectRank >= MIN_SIEGE_COMMAND_RANK
      ? Math.floor(playerPow * 0.5)
      : Math.floor(playerPow * 0.35);
  return sectBase + playerShare;
}

export function checkAchievements(
  db: GameDB,
  G: GameState,
  meta: MetaState,
  onUnlock?: (name: string, title: string) => void
): boolean {
  let changed = false;
  const unlock = (id: string) => {
    if (!G.runAch[id]) {
      G.runAch[id] = true;
      const a = db.achievements.find((x) => x.id === id);
      if (a) onUnlock?.(a.name, a.title);
    }
    if (!meta.ach[id]) {
      meta.ach[id] = new Date().toLocaleDateString();
      changed = true;
    }
  };

  if (G.r >= 1) unlock('ach_01');
  if (G.r >= 2) unlock('ach_02');
  if (G.r >= 3) unlock('ach_03');
  if (G.r >= 4) unlock('ach_04');
  if (G.r >= 8) unlock('ach_05');
  if (G.r >= 9) unlock('ach_06');
  if (G.stats.harvest >= 50) unlock('ach_07');
  if (G.stats.harvest >= 500) unlock('ach_08');
  if (G.stats.refine >= 20) unlock('ach_09');
  if (G.stats.refine >= 200) unlock('ach_10');
  if (G.stats.forge >= 20) unlock('ach_11');
  if (
    Object.values(G.eqForge || {}).some((v) => v >= 20) ||
    Object.values(G.forge).some((v) => v >= 20)
  ) {
    unlock('ach_12');
  }
  if (Object.keys(G.skills).length >= 10) unlock('ach_13');
  if (db.skills.filter((s) => (G.skills[s.id] || 0) >= s.max).length >= 3) unlock('ach_14');
  if (G.stone >= 100000) unlock('ach_15');
  if (G.stone >= 1e9) unlock('ach_16');
  if ((G.blds.bld_01 || 0) >= 30 && (G.blds.bld_02 || 0) >= 30) unlock('ach_17');
  if ((G.stats.advDone || 0) >= 50) unlock('ach_18');
  if (G.stats.winMulti >= 10) unlock('ach_19');
  if (G.stats.dngWin >= 20) unlock('ach_20');
  if (G.towerFloor > 30) unlock('ach_21');
  if (G.towerFloor > 100) unlock('ach_22');
  if (G.stats.taskDone >= 50) unlock('ach_23');
  if (G.sectRank >= 10) unlock('ach_24');
  if (G.sect && G.cityOwner['city_17'] === G.sect) unlock('ach_25');
  if (G.sect && db.cities.filter((c) => G.cityOwner[c.id] === G.sect).length >= 9) unlock('ach_26');
  if (Object.keys(G.pets).length >= 8) unlock('ach_27');
  if (Object.keys(G.partners).length >= 18) unlock('ach_28');
  if (G.stats.failBt >= 10) unlock('ach_31');
  if (G.stats.betray >= 3) unlock('ach_32');
  if (G.stats.evtDone >= 30) unlock('ach_33');
  if (G.stats.shopSpent >= 1000000 && !G.stats.boughtPill) unlock('ach_34');
  if (G.maxAge >= 15000) unlock('ach_35');
  if (G.elapsedSec >= 90 * 86400) unlock('ach_36');

  // Ranking achievements checked when rank is evaluated
  const ranks = getAll1000Ranks(db, G);
  const me = ranks.find((r) => r.isPlayer);
  if (me) {
    if (me.rank <= 100) unlock('ach_29');
    if (me.rank === 1) unlock('ach_30');
  }

  if (changed) saveMeta(meta);
  return changed;
}

export function parseMatReq(raw: string): Array<{ name: string; count: number }> {
  if (!raw || raw === '無') return [];
  return raw
    .split('+')
    .map((part) => {
      const m = part.trim().match(/^(.+?)[×x*](\d+)$/);
      return m ? { name: m[1].trim(), count: parseInt(m[2], 10) } : { name: part.trim(), count: 1 };
    })
    .filter((x) => Boolean(x.name));
}
