import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type {
  BattleActionEvent,
  BattleArenaTheme,
  BattleCombatant,
  BattleReplayData,
  BattleSpriteKind,
  CityConfig,
  ComputedRates,
  ComputedStats,
  EffectKey,
  EquipmentConfig,
  GameDB,
  GameState,
  InboxItem,
  MetaState,
  OfflineSiegeSummary,
  OriginConfig,
  PendingSiegeOrder,
  PendingSiegePlan,
  RankEntry,
  RootConfig,
  SiegeBattleReportItem,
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

const LEGACY_REALM_BASE_POW = [
  25, 185, 1400, 11000, 88000, 720000, 6000000, 50000000, 430000000, 3800000000,
];

function migrateLegacyBonusPow(G: GameState, db: GameDB): void {
  const rm = db.realms[G.r] || db.realms[0];
  if (!rm) return;
  const oldBase = LEGACY_REALM_BASE_POW[G.r] ?? rm.basePow;
  const isMaxRealm = G.r >= db.realms.length - 1;

  let priorPillsPow = 0;
  for (const [key, used] of Object.entries(G.pillUsedR || {})) {
    if (!used || used <= 0) continue;
    const sep = key.indexOf('_');
    if (sep <= 0) continue;
    const realmIdx = Number(key.slice(0, sep));
    const pillId = key.slice(sep + 1);
    if (!Number.isFinite(realmIdx) || realmIdx >= G.r) continue;
    const pill = db.pills.find((x) => x.id === pillId && x.eff === 'basePow');
    if (pill) {
      priorPillsPow += used * pill.val;
    }
  }

  if (!isMaxRealm) {
    const curExtra = Math.max(0, (G.basePow || oldBase) - oldBase);
    G.bonusPow = priorPillsPow + curExtra;
    G.basePow = rm.basePow;
  } else {
    G.bonusPow = priorPillsPow;
    G.basePow = Math.max(G.basePow || rm.basePow, rm.basePow);
  }
}

export function loadSavedGame(db: GameDB): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const needsBonusPowMigration = typeof parsed.bonusPow !== 'number';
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

    const rawDefAdd = { ...base.cityDefAdd, ...(parsed.cityDefAdd || {}) };
    const migratedBaseDefDmg: Record<string, number> = { ...(parsed.cityBaseDefDmg || {}) };
    const migratedExtraDef: Record<string, number> = {};
    Object.entries(rawDefAdd).forEach(([cid, val]) => {
      const n = Number(val) || 0;
      if (n < 0) {
        migratedBaseDefDmg[cid] = Math.max(migratedBaseDefDmg[cid] || 0, Math.abs(n));
        migratedExtraDef[cid] = 0;
      } else {
        migratedExtraDef[cid] = n;
      }
    });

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
      cityDefAdd: migratedExtraDef,
      cityBaseDefDmg: migratedBaseDefDmg,
      baseTaxDebuffEnd: { ...(parsed.baseTaxDebuffEnd || {}) },
      partners: clampPartnersMap(parsed.partners),
      partnerGiftCd: { ...(parsed.partnerGiftCd || {}) },
      autoDual: Boolean(parsed.autoDual),
      dualIsAuto: Boolean(parsed.dualIsAuto),
      lastAutoSiegeSec:
        typeof parsed.lastAutoSiegeSec === 'number'
          ? parsed.lastAutoSiegeSec
          : Math.floor(((parsed.elapsedSec || 0)) / 7200) * 7200,
      lastAutoSiegeAt:
        typeof parsed.lastAutoSiegeAt === 'number' && parsed.lastAutoSiegeAt > 0
          ? parsed.lastAutoSiegeAt
          : getLastEvenHourMs(parsed.lastTick || Date.now()),
      lastNpcFortifyAt:
        typeof parsed.lastNpcFortifyAt === 'number' && parsed.lastNpcFortifyAt > 0
          ? parsed.lastNpcFortifyAt
          : getLastOddHourMs(parsed.lastTick || Date.now()),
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
    if (!Number.isFinite(merged.manualSiegeCdEnd)) merged.manualSiegeCdEnd = 0;
    if (needsBonusPowMigration) {
      migrateLegacyBonusPow(merged, db);
    } else if (!Number.isFinite(merged.bonusPow)) {
      merged.bonusPow = 0;
    }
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
  if ((G.bonusPow || 0) > 0) pack.bop = Math.floor(G.bonusPow || 0);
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

  const hasFarm = G.farmPlots.length !== 2 || G.farmPlots.some((p) => p.seed !== null || p.lastSeed);
  if (hasFarm) {
    pack.fp = G.farmPlots.map((p) => (p.seed ? [p.seed, Math.ceil(p.end / 1000)] : 0));
  }
  if (G.lastFarmSeed) pack.lfs = G.lastFarmSeed;
  if (G.farmPlots.some((p) => p.lastSeed)) {
    pack.fls = G.farmPlots.map((p) => p.lastSeed || '');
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

  const cd = pickPositiveNums(G.cityDefAdd);
  if (cd) pack.cd = cd;
  const cbd = pickPositiveNums(G.cityBaseDefDmg || {});
  if (cbd) pack.cbd = cbd;
  const btd = pickFutureSec(G.baseTaxDebuffEnd || {}, now);
  if (btd) pack.btd = btd;
  if ((G.lastAutoSiegeSec || 0) > 0) pack.ls = G.lastAutoSiegeSec;
  if ((G.lastAutoSiegeAt || 0) > 0) pack.lsa = Math.floor((G.lastAutoSiegeAt || 0) / 1000);
  if ((G.lastNpcFortifyAt || 0) > 0) pack.lfa = Math.floor((G.lastNpcFortifyAt || 0) / 1000);
  if ((G.manualSiegeCdEnd || 0) > now) pack.msc = Math.ceil((G.manualSiegeCdEnd || 0) / 1000);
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
    if (v && v !== 0 && !(Array.isArray(v) && v.length === 0)) {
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
  if (typeof p.bop === 'number' && p.bop >= 0) base.bonusPow = p.bop;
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
  if (typeof p.lfs === 'string' && p.lfs) {
    base.lastFarmSeed = p.lfs;
  }
  if (Array.isArray(p.fls)) {
    p.fls.forEach((ls, idx) => {
      if (typeof ls === 'string' && ls) {
        while (base.farmPlots.length <= idx) base.farmPlots.push({ seed: null, end: 0 });
        base.farmPlots[idx] = { ...base.farmPlots[idx], lastSeed: ls };
      }
    });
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
  if (p.cd && typeof p.cd === 'object') {
    Object.entries(p.cd as Record<string, number>).forEach(([cid, val]) => {
      const n = Number(val) || 0;
      if (n < 0) {
        if (!base.cityBaseDefDmg) base.cityBaseDefDmg = {};
        base.cityBaseDefDmg[cid] = Math.abs(n);
        base.cityDefAdd[cid] = 0;
      } else {
        base.cityDefAdd[cid] = n;
      }
    });
  }
  if (p.cbd && typeof p.cbd === 'object') {
    base.cityBaseDefDmg = { ...(base.cityBaseDefDmg || {}), ...(p.cbd as Record<string, number>) };
  }
  if (p.btd && typeof p.btd === 'object') {
    base.baseTaxDebuffEnd = expandSecMap(p.btd as Record<string, number>);
  }
  if (typeof p.ls === 'number') base.lastAutoSiegeSec = p.ls;
  if (typeof p.lsa === 'number' && p.lsa > 0) {
    base.lastAutoSiegeAt = p.lsa * 1000;
  } else {
    base.lastAutoSiegeAt = getLastEvenHourMs(base.lastTick || Date.now());
  }
  if (typeof p.msc === 'number' && p.msc > 0) {
    base.manualSiegeCdEnd = p.msc * 1000;
  }
  if (typeof p.lfa === 'number' && p.lfa > 0) {
    base.lastNpcFortifyAt = p.lfa * 1000;
  } else {
    base.lastNpcFortifyAt = getLastOddHourMs(base.lastTick || Date.now());
  }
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
  if (db && typeof p.bop !== 'number') {
    migrateLegacyBonusPow(base, db);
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
    bonusPow: 0,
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
    cityBaseDefDmg: {},
    baseTaxDebuffEnd: {},
    lastAutoSiegeSec: 0,
    lastAutoSiegeAt: getLastEvenHourMs(Date.now()),
    lastNpcFortifyAt: getLastOddHourMs(Date.now()),
    manualSiegeCdEnd: 0,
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
      worshippedToday: [],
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
export const MANUAL_SIEGE_CD_SEC = 3600; // 親自帶隊攻城冷卻時間（1 小時）
export const MIN_MANUAL_SIEGE_POP = 120; // 親自帶隊攻城最低宗門兵員需求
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

export interface TowerFloorEnemy {
  name: string;
  title: string;
  power: number;
  isBoss?: boolean;
  spriteKind: 'boss' | 'beast' | 'guard';
  skillPool?: string[];
}

export interface TowerFloorInfo {
  floor: number;
  tierIdx: number;
  tier: TowerTierConfig;
  floorInTier: number;
  baseEnemy: number;
  totalPower: number;
  foeCount: number;
  isMiniBoss: boolean;
  isBoss: boolean;
  foes: TowerFloorEnemy[];
}

export function getTowerFloorInfo(db: GameDB, floor: number): TowerFloorInfo | null {
  if (!db.towers.length) return null;
  const clampedFloor = Math.max(1, Math.min(100, Math.floor(floor)));
  const tierIdx = Math.min(db.towers.length - 1, Math.floor((clampedFloor - 1) / 10));
  const tier = db.towers[tierIdx] || db.towers[0];
  const floorInTier = ((clampedFloor - 1) % 10) + 1;
  const baseEnemy = Math.floor(tier.minP + ((tier.maxP - tier.minP) * (floorInTier - 1)) / 9);

  const isBoss = floorInTier === 10;
  const isMiniBoss = floorInTier === 5;

  const foes: TowerFloorEnemy[] = isBoss
    ? [
        {
          name: `鎮塔魔尊·${clampedFloor}層`,
          title: '守層妖王',
          power: Math.floor(baseEnemy * 0.62),
          isBoss: true,
          spriteKind: 'boss',
          skillPool: ['魔尊滅世斬', '煞氣震盪', '血煞掌'],
        },
        {
          name: '左翼妖靈',
          title: '護衛',
          power: Math.floor(baseEnemy * 0.2),
          spriteKind: 'beast',
        },
        {
          name: '右翼妖靈',
          title: '護衛',
          power: Math.floor(baseEnemy * 0.2),
          spriteKind: 'beast',
        },
      ]
    : isMiniBoss
      ? [
          {
            name: '鎮塔玄衛·甲',
            title: '精英守衛',
            power: Math.floor(baseEnemy * 0.34),
            spriteKind: 'guard',
          },
          {
            name: '鎮塔玄衛·乙',
            title: '精英守衛',
            power: Math.floor(baseEnemy * 0.34),
            spriteKind: 'guard',
          },
          {
            name: '鎮塔玄衛·丙',
            title: '精英守衛',
            power: Math.floor(baseEnemy * 0.34),
            spriteKind: 'guard',
          },
        ]
      : [
          {
            name: `鎮妖靈將·${clampedFloor}層`,
            title: tier.name,
            power: baseEnemy,
            spriteKind: 'beast',
          },
        ];

  const totalPower = foes.reduce((sum, f) => sum + f.power, 0);

  return {
    floor: clampedFloor,
    tierIdx,
    tier,
    floorInTier,
    baseEnemy,
    totalPower,
    foeCount: foes.length,
    isMiniBoss,
    isBoss,
    foes,
  };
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

/** 單座城池可堆疊的額外固防上限（最高等同當前基礎城防上限、最低 500） */
export function getMaxExtraDef(baseMaxDef: number): number {
  return Math.max(500, Math.ceil(baseMaxDef / 100) * 100);
}

export function getFortifyCost(
  baseDef: number,
  curDefAdd: number,
  stoneSec = 0
): number {
  const stacks = Math.max(0, Math.floor(Math.max(0, curDefAdd) / 100));
  const rateFloor = Math.floor(Math.max(0, stoneSec) * 900); // 至少約 15 分鐘當前靈石產量起跳
  const anchor = Math.max(1200, Math.floor(baseDef * 4), rateFloor);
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
  const realmPow = G.basePow * Math.pow(1.22, G.lv - 1) * (G.lv === 10 ? rm.peakMult : 1);
  let pow = realmPow + (G.bonusPow || 0);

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

  let qiSec = (1 + (b1 - 1) * 0.65) * homeMult * (1 + stats.qiBonus) * Math.pow(3.12, G.r);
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

  const rawCityTax = getSectCityTaxBonus(db, G);
  const taxDebuffed = isSectBaseTaxDebuffed(G, G.sect);

  const stoneSec =
    (0.15 + b2 * 0.075) *
    homeMult *
    Math.pow(3.65, G.r) *
    (1 + stats.stoneBonus + rawCityTax) *
    (taxDebuffed ? 0.5 : 1);
  const herbSec =
    (0.08 + b3 * 0.08) * homeMult * (1 + stats.herbBonus) * Math.pow(3.25, G.r);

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
  const pop = G.sectPop[sectId] || (sc ? sc.pop : 275);
  const ownedCount = db.cities.filter((c) => G.cityOwner[c.id] === sectId).length;
  const isMySect = G.sect === sectId;
  const rkMult = isMySect
    ? db.sectRanks[G.sectRank]?.armyMult || 1.05 + Math.max(0, G.sectRank) * 0.06
    : 1.15;
  const tDays = Math.max(0, (G.elapsedSec || 0) / 86400);
  const timeArmyMult = 1 + Math.pow(tDays / 14, 0.65) * 0.75;
  // 十八大宗門基礎軍力均衡化：高階門派保有適度底蘊加成（最多 +15%），避免開局失衡
  const sectTierFactor = 1 + (sc ? sc.r * 0.025 : 0);
  const popFactor = Math.pow(Math.max(80, pop) / 280, 0.55);
  // 領地加成上限為 8 城（+28%）；超過 10 城因戰線拉長與補給攤薄產生遠征折損（最多 -15%）
  const expandGain = Math.min(8, ownedCount) * 0.035;
  const overstretchPenalty =
    ownedCount > 10 ? Math.min(0.15, (ownedCount - 10) * 0.018) : 0;
  const ownedMult = 1 + expandGain - overstretchPenalty;
  // 小門派背水一戰反擊加成：領地僅剩 1~3 城時士氣大振，保留反攻奪城機會
  const underdogMult =
    ownedCount <= 1 ? 1.3 : ownedCount === 2 ? 1.16 : ownedCount === 3 ? 1.06 : 1.0;

  const sectBase = Math.floor(
    300 * sectTierFactor * popFactor * rkMult * ownedMult * underdogMult * timeArmyMult
  );
  if (!isMySect) return sectBase;

  // 玩家個人戰力採對數平滑折算為軍團統帥加成，避免中後期境界指數膨脹炸穿城防尺度
  const playerPow = calcPower(db, G);
  const rankShareMult = G.sectRank >= MIN_SIEGE_COMMAND_RANK ? 1.2 : 0.9;
  const logTerm = Math.log10(1 + Math.max(0, playerPow));
  const playerShare = Math.floor(rankShareMult * Math.pow(logTerm, 2.25) * 11);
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

export const SIEGE_LEAD_NOTICE_MS = 30 * 60 * 1000;

/** 取得小於等於指定時間的最近一個偶數整點（本地時間 00:00, 02:00, ..., 22:00） */
export function getLastEvenHourMs(nowMs: number): number {
  const d = new Date(nowMs);
  const h = d.getHours();
  const evenH = h % 2 === 0 ? h : h - 1;
  d.setHours(evenH, 0, 0, 0);
  return d.getTime();
}

/** 取得嚴格大於指定時間的下一個偶數整點（本地時間） */
export function getNextEvenHourMs(nowMs: number): number {
  const d = new Date(nowMs);
  const h = d.getHours();
  const nextH = h % 2 === 0 ? h + 2 : h + 1;
  d.setHours(nextH, 0, 0, 0);
  return d.getTime();
}

/** 取得 (fromMs, toMs] 之間經過的所有偶數整點時間戳（預設最多結算 maxRounds 輪） */
export function getEvenHoursBetween(fromMs: number, toMs: number, maxRounds = 24): number[] {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return [];
  const slots: number[] = [];
  let cursor = getNextEvenHourMs(fromMs);
  while (cursor <= toMs && slots.length < maxRounds) {
    slots.push(cursor);
    cursor = getNextEvenHourMs(cursor);
  }
  return slots;
}

/** 取得小於等於指定時間的最近一個奇數整點（本地時間 01:00, 03:00, ..., 23:00） */
export function getLastOddHourMs(nowMs: number): number {
  const d = new Date(nowMs);
  const h = d.getHours();
  const oddH = h % 2 === 1 ? h : h - 1;
  d.setHours(oddH, 0, 0, 0);
  return d.getTime();
}

/** 取得嚴格大於指定時間的下一個奇數整點（本地時間） */
export function getNextOddHourMs(nowMs: number): number {
  const d = new Date(nowMs);
  const h = d.getHours();
  const nextH = h % 2 === 1 ? h + 2 : h + 1;
  d.setHours(nextH, 0, 0, 0);
  return d.getTime();
}

/** 取得 (fromMs, toMs] 之間經過的所有奇數整點時間戳（預設最多結算 maxRounds 輪） */
export function getOddHoursBetween(fromMs: number, toMs: number, maxRounds = 24): number[] {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return [];
  const slots: number[] = [];
  let cursor = getNextOddHourMs(fromMs);
  while (cursor <= toMs && slots.length < maxRounds) {
    slots.push(cursor);
    cursor = getNextOddHourMs(cursor);
  }
  return slots;
}

/** 將時間戳格式化為偶數整點標籤（例如 14:00；跨日則附帶 M/D 14:00） */
export function formatClockHM(tsMs: number, refMs?: number): string {
  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (typeof refMs === 'number') {
    const ref = new Date(refMs);
    if (
      d.getFullYear() !== ref.getFullYear() ||
      d.getMonth() !== ref.getMonth() ||
      d.getDate() !== ref.getDate()
    ) {
      return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
    }
  }
  return `${hh}:${mm}`;
}

export const BASE_TAX_DEBUFF_MS = 2 * 3600 * 1000;

export interface CityDefenseDetail {
  baseMax: number;
  baseCur: number;
  baseDmg: number;
  extraDef: number;
  totalDef: number;
}

/** 計算據點當前的基礎城防上限（含門派駐軍加成與天下時局演進） */
function getCityBaseMaxDef(G: GameState, city: CityConfig): number {
  const tDays = Math.max(0, (G.elapsedSec || 0) / 86400);
  if (city.type === 'royal') {
    const royalEra = 1 + Math.pow(tDays / 30, 0.65) * 0.12;
    return Math.floor(city.def * royalEra);
  }
  const eraMult = 1 + Math.pow(tDays / 16, 0.65) * 0.6;
  const ownerId = G.cityOwner[city.id];
  let garrisonBonus = 0;
  if (ownerId) {
    const ownerPop = G.sectPop[ownerId] || 260;
    if (city.type === 'city') {
      garrisonBonus = Math.floor(Math.pow(Math.max(80, ownerPop), 0.78) * 3.8);
    } else if (city.type === 'base') {
      garrisonBonus = Math.floor(Math.pow(Math.max(80, ownerPop), 0.74) * 2.4);
    }
  }
  return Math.floor((city.def + garrisonBonus) * eraMult);
}

/** 取得城池的基礎城防（每輪自動恢復）與額外加強城防（固防，不自動恢復） */
export function getCityDefenseDetail(G: GameState, city: CityConfig): CityDefenseDetail {
  const baseMax = getCityBaseMaxDef(G, city);
  const maxBaseDmg = Math.floor(baseMax * 0.55);
  const rawExtra = G.cityDefAdd?.[city.id] || 0;
  const legacyDmg = rawExtra < 0 ? Math.abs(rawExtra) : 0;
  const baseDmg = Math.min(
    maxBaseDmg,
    Math.max(0, (G.cityBaseDefDmg?.[city.id] || 0) + legacyDmg)
  );
  const baseCur = Math.max(Math.floor(baseMax * 0.45), baseMax - baseDmg);
  const extraDef = Math.max(0, rawExtra);
  return {
    baseMax,
    baseCur,
    baseDmg,
    extraDef,
    totalDef: baseCur + extraDef,
  };
}

/** 對城池造成防禦損耗：先消耗額外固防（不會自動恢復），不足再扣基礎城防 */
export function applyCityDefenseDamage(
  G: GameState,
  city: CityConfig,
  dmgDef: number
): { extraLost: number; baseLost: number } {
  if (!G.cityBaseDefDmg) G.cityBaseDefDmg = {};
  const curExtra = Math.max(0, G.cityDefAdd[city.id] || 0);
  const extraLost = Math.min(curExtra, dmgDef);
  G.cityDefAdd[city.id] = curExtra - extraLost;

  const rem = Math.max(0, dmgDef - extraLost);
  let baseLost = 0;
  if (rem > 0) {
    const baseMax = getCityBaseMaxDef(G, city);
    const maxBaseDmg = Math.floor(baseMax * 0.55);
    const prevDmg = Math.max(0, G.cityBaseDefDmg[city.id] || 0);
    const nextDmg = Math.min(maxBaseDmg, prevDmg + rem);
    baseLost = nextDmg - prevDmg;
    G.cityBaseDefDmg[city.id] = nextDmg;
  }
  return { extraLost, baseLost };
}

/** 城破或總壇遭攻破：清空額外固防，並使基礎城防受損 20% */
export function applyCityBreachDamage(G: GameState, city: CityConfig): void {
  if (!G.cityBaseDefDmg) G.cityBaseDefDmg = {};
  G.cityDefAdd[city.id] = 0;
  const baseMax = getCityBaseMaxDef(G, city);
  const maxBaseDmg = Math.floor(baseMax * 0.55);
  const breachDmg = Math.floor(baseMax * 0.2);
  G.cityBaseDefDmg[city.id] = Math.min(
    maxBaseDmg,
    Math.max(G.cityBaseDefDmg[city.id] || 0, breachDmg)
  );
}

/** 計算宗門名下城池帶來的靈石稅收加成（上限 +60%） */
export function getSectCityTaxBonus(db: GameDB, G: GameState): number {
  if (!G.sect) return 0;
  let sum = 0;
  db.cities.forEach((c) => {
    if (G.cityOwner[c.id] === G.sect) {
      sum += (c.tax || 1) * 0.02;
    }
  });
  return Math.min(0.6, sum);
}

/** 檢查宗門總壇是否正處於遭攻破後的 2 小時減稅期 */
export function isSectBaseTaxDebuffed(
  G: GameState,
  sectId: string | null,
  nowMs = Date.now()
): boolean {
  if (!sectId) return false;
  return nowMs < (G.baseTaxDebuffEnd?.[sectId] || 0);
}

/** 計算玩家持有據點達多城門檻（>=6城）時，每輪偶數整點期望來犯的聯軍路數（平均每多3城 +1次） */
export function getCoalitionExpectedCount(ownedCount: number): number {
  if (ownedCount < 6) return 0;
  return 1 + (ownedCount - 6) / 3;
}

/** 抽樣規劃本輪偶數整點的攻城出兵清單：正常攻城（玩家 1 路 + NPC 2 路）與多城聯軍分開獨立計算 */
export function planSiegeOrders(db: GameDB, G: GameState): PendingSiegeOrder[] {
  const planOrders: PendingSiegeOrder[] = [];
  const plannedAttackers = new Set<string>();
  const targetedCityIds = new Set<string>();

  const playerOwnedCities = G.sect
    ? db.cities.filter((c) => G.cityOwner[c.id] === G.sect)
    : [];
  const playerOwnedCount = playerOwnedCities.length;
  const coalitionActive = Boolean(G.sect) && playerOwnedCount >= 6;

  // === 第一階段：正常攻城（我方 1 路 + 隨機 2 個不重複 NPC 門派各自正常抽樣） ===
  const planNormalOrderForSect = (sectId: string, isPlayerSect: boolean): boolean => {
    if (plannedAttackers.has(sectId)) return false;
    const sectInfo = db.sects.find((s) => s.id === sectId);
    if (!sectInfo) return false;
    const ownedCnt = db.cities.filter((c) => G.cityOwner[c.id] === sectId).length;
    // 包含無主城池、朝廷重鎮、敵對門派城池與敵對門派總壇
    const allCandidates = db.cities.filter(
      (ct) =>
        G.cityOwner[ct.id] !== sectId &&
        (ownedCnt === 0 || ct.adj.some((nid) => G.cityOwner[nid] === sectId))
    );
    if (allCandidates.length === 0) return false;

    // 聯軍啟用期間，正常 NPC 攻城優先與其他門派／無主／朝廷城交鋒，不重複佔用玩家被襲額度
    let candidates = allCandidates;
    if (!isPlayerSect && coalitionActive) {
      const nonPlayerCands = allCandidates.filter((ct) => G.cityOwner[ct.id] !== G.sect);
      if (nonPlayerCands.length > 0) {
        candidates = nonPlayerCands;
      }
    }

    const armyPow = calcArmyPower(db, G, sectId);
    const viable = candidates.filter(
      (ct) => armyPow >= getCityDefenseDetail(G, ct).totalDef * 0.8
    );
    let pool = viable.length > 0 ? viable : candidates;
    // 若相鄰存在佔城 >= 10 的超強霸主，NPC 門派有 45% 機率優先聯手攻打霸主城池以維持天下均勢
    if (!isPlayerSect) {
      const hegemonCands = pool.filter((ct) => {
        const own = G.cityOwner[ct.id];
        if (!own || own === sectId) return false;
        const ownCnt = db.cities.filter((c) => G.cityOwner[c.id] === own).length;
        return ownCnt >= 10;
      });
      if (hegemonCands.length > 0 && Math.random() < 0.45) {
        pool = hegemonCands;
      }
    }
    const target = pool[Math.floor(Math.random() * pool.length)];
    const triggerChance = Math.min(0.88, Math.max(0.35, target.siege || 0.52));
    if (Math.random() > triggerChance) return false;
    plannedAttackers.add(sectId);
    targetedCityIds.add(target.id);
    planOrders.push({
      attackerSectId: sectId,
      attackerName: sectInfo.name,
      targetCityId: target.id,
      targetCityName: target.name,
      isPlayerSect,
      isCoalition: false,
    });
    return true;
  };

  if (G.sect) {
    planNormalOrderForSect(G.sect, true);
  }

  const npcSects = db.sects.filter((s) => s.id !== G.sect);
  const shuffledNpcs = [...npcSects];
  for (let i = shuffledNpcs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledNpcs[i], shuffledNpcs[j]] = [shuffledNpcs[j], shuffledNpcs[i]];
  }
  const pickedNpcIds = new Set<string>();
  const pickNextUnusedNpc = () => {
    const found = shuffledNpcs.find((sc) => !pickedNpcIds.has(sc.id));
    if (found) pickedNpcIds.add(found.id);
    return found || null;
  };

  // 正常 NPC 攻城：每輪獨立抽選 2 個不同 NPC 門派（不因聯軍觸發而取消或縮水）
  for (let i = 0; i < 2; i++) {
    const npc = pickNextUnusedNpc();
    if (npc) planNormalOrderForSect(npc.id, false);
  }

  // === 第二階段：聯軍系統（我方據點 >= 6 時獨立計算，每多 3 城平均 +1 路，由剩餘 NPC 門派出動） ===
  if (coalitionActive && shuffledNpcs.length > 0) {
    const remainingNpcs = shuffledNpcs.filter((sc) => !pickedNpcIds.has(sc.id));
    const expectedCoalition = getCoalitionExpectedCount(playerOwnedCount);
    const guaranteed = Math.floor(expectedCoalition);
    const extraFrac = expectedCoalition - guaranteed;
    const rawTargetCount = guaranteed + (Math.random() < extraFrac ? 1 : 0);
    const coalitionTargetCount = Math.min(remainingNpcs.length, rawTargetCount);

    const borderPairs: Array<{ sectId: string; sectName: string; cityId: string; cityName: string }> = [];
    remainingNpcs.forEach((sc) => {
      const scOwned = db.cities.some((c) => G.cityOwner[c.id] === sc.id);
      const reachable = playerOwnedCities.filter(
        (ct) => !scOwned || ct.adj.some((nid) => G.cityOwner[nid] === sc.id)
      );
      reachable.forEach((ct) => {
        borderPairs.push({
          sectId: sc.id,
          sectName: sc.name,
          cityId: ct.id,
          cityName: ct.name,
        });
      });
    });

    for (let i = borderPairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [borderPairs[i], borderPairs[j]] = [borderPairs[j], borderPairs[i]];
    }

    let coalitionCount = 0;

    // 1. 優先由與我方接壤的剩餘 NPC 門派發起包夾，各自攻打不同我方據點
    for (const bp of borderPairs) {
      if (coalitionCount >= coalitionTargetCount) break;
      if (pickedNpcIds.has(bp.sectId) || targetedCityIds.has(bp.cityId)) continue;
      pickedNpcIds.add(bp.sectId);
      plannedAttackers.add(bp.sectId);
      targetedCityIds.add(bp.cityId);
      planOrders.push({
        attackerSectId: bp.sectId,
        attackerName: bp.sectName,
        targetCityId: bp.cityId,
        targetCityName: bp.cityName,
        isPlayerSect: false,
        isCoalition: true,
      });
      coalitionCount += 1;
    }

    // 2. 若接壤剩餘門派數不足，徵調遠征聯軍進犯我方邊境或領地補齊路數
    if (coalitionCount < coalitionTargetCount) {
      const frontierCities = playerOwnedCities.filter((ct) =>
        ct.adj.some((nid) => G.cityOwner[nid] !== G.sect)
      );
      const fallbackCityPool = frontierCities.length > 0 ? frontierCities : playerOwnedCities;

      while (coalitionCount < coalitionTargetCount) {
        const npc = pickNextUnusedNpc();
        if (!npc) break;
        const untargeted = fallbackCityPool.filter((ct) => !targetedCityIds.has(ct.id));
        const pickFrom = untargeted.length > 0 ? untargeted : fallbackCityPool;
        if (pickFrom.length === 0) break;
        const targetCity = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        plannedAttackers.add(npc.id);
        targetedCityIds.add(targetCity.id);
        planOrders.push({
          attackerSectId: npc.id,
          attackerName: npc.name,
          targetCityId: targetCity.id,
          targetCityName: targetCity.name,
          isPlayerSect: false,
          isCoalition: true,
        });
        coalitionCount += 1;
      }
    }
  }

  return planOrders;
}

/** 依 NPC 門派當前佔城數計算單城可維持的額外固防上限（越多城池消耗越高、單城上限越低） */
function getNpcCityExtraDefCap(baseMaxDef: number, ownedCnt: number): number {
  const ratio = ownedCnt <= 3 ? 0.55 : Math.max(0.18, 0.55 - (ownedCnt - 3) * 0.042);
  return Math.max(100, Math.floor((baseMaxDef * ratio) / 50) * 50);
}

/** 執行單輪奇數整點 NPC 門派自主固防判定（佔城越多消耗越高、單城上限越低；小門派資源集中更易固守） */
export function executeNpcFortifyRound(db: GameDB, G: GameState, slotMs: number): void {
  const ownedBySect = new Map<string, CityConfig[]>();
  db.sects.forEach((sc) => ownedBySect.set(sc.id, []));
  db.cities.forEach((ct) => {
    const own = G.cityOwner[ct.id];
    if (own && ownedBySect.has(own)) ownedBySect.get(own)!.push(ct);
  });

  db.sects.forEach((sc) => {
    if (sc.id === G.sect) return;
    const myCities = ownedBySect.get(sc.id) || [];
    const ownedCnt = myCities.length;
    if (ownedCnt === 0) return;

    // 總壇遭攻破減稅期間財政吃緊，暫緩新規固防
    const inTaxDebuff = isSectBaseTaxDebuffed(G, sc.id, slotMs);

    // 若因擴張過多導致部分城池額外固防超出目前維護上限，隨輪次緩慢耗損回落
    myCities.forEach((ct) => {
      const cap = getNpcCityExtraDefCap(getCityBaseMaxDef(G, ct), ownedCnt);
      const curEx = Math.max(0, G.cityDefAdd[ct.id] || 0);
      if (curEx > cap) {
        G.cityDefAdd[ct.id] = Math.max(cap, curEx - 25);
      }
    });

    if (inTaxDebuff) return;

    const budget = myCities.reduce((sum, c) => sum + (c.tax || 1), 0);
    const upkeepCost = 1.4 + Math.pow(ownedCnt, 1.55) * 0.55;
    const fortifyChance = Math.min(0.55, Math.max(0.08, (budget / upkeepCost) * 0.55));
    if (Math.random() < fortifyChance) {
      const borderTargets = myCities.filter((ct) => {
        const cap = getNpcCityExtraDefCap(getCityBaseMaxDef(G, ct), ownedCnt);
        const curEx = Math.max(0, G.cityDefAdd[ct.id] || 0);
        return curEx < cap && ct.adj.some((nid) => G.cityOwner[nid] !== sc.id);
      });
      if (borderTargets.length > 0) {
        borderTargets.sort((a, b) => (G.cityDefAdd[a.id] || 0) - (G.cityDefAdd[b.id] || 0));
        const pick = borderTargets[Math.floor(Math.random() * Math.min(2, borderTargets.length))];
        const cap = getNpcCityExtraDefCap(getCityBaseMaxDef(G, pick), ownedCnt);
        const curEx = Math.max(0, G.cityDefAdd[pick.id] || 0);
        const step = ownedCnt <= 3 ? 100 : ownedCnt <= 7 ? 75 : 50;
        G.cityDefAdd[pick.id] = Math.min(cap, curEx + step);
      }
    }
  });
}

/** 結算區間內所有經過的奇數整點 NPC 門派固防判定 */
export function settleOddHourFortifies(
  db: GameDB,
  G: GameState,
  fromMs: number,
  toMs: number
): number {
  const maxRounds = Math.max(12, Math.ceil((24 + (G.offCapAdd || 0)) / 2));
  const anchorMs =
    typeof G.lastNpcFortifyAt === 'number' && G.lastNpcFortifyAt > 0
      ? G.lastNpcFortifyAt
      : getLastOddHourMs(fromMs);
  const oddSlots = getOddHoursBetween(anchorMs, toMs, maxRounds);
  oddSlots.forEach((slotMs) => {
    executeNpcFortifyRound(db, G, slotMs);
  });
  if (oddSlots.length > 0) {
    G.lastNpcFortifyAt = getLastOddHourMs(toMs);
  }
  return oddSlots.length;
}

export interface SectRecruitInfo {
  popCap: number;
  rawRecSum: number;
  effectiveRec: number;
  normalGain: number;
  lowGain: number;
  isLowThreshold: number;
}

/** 依宗門佔領據點數量與各城募兵加成計算編制上限與每 2 小時募兵速率（含遞減平衡） */
export function getSectRecruitInfo(ownedCities: CityConfig[]): SectRecruitInfo {
  const ownedCnt = ownedCities.length;
  // 領地編制上限：1~6 城每城 +35、7~12 城每城 +20、13~18 城每城 +10，最高封頂 650 人
  const tier1 = Math.min(6, ownedCnt) * 35;
  const tier2 = Math.max(0, Math.min(12, ownedCnt) - 6) * 20;
  const tier3 = Math.max(0, Math.min(18, ownedCnt) - 12) * 10;
  const popCap = Math.min(650, 260 + tier1 + tier2 + tier3);

  // 各城募兵屬性 (city.rec) 採分段遞減加總：前 10 點全額、10~22 折半、22 以上四分之一，上限 +20
  const rawRecSum = ownedCities.reduce((sum, c) => sum + (c.rec || 1), 0);
  const recEff1 = Math.min(10, rawRecSum);
  const recEff2 = Math.max(0, Math.min(22, rawRecSum) - 10) * 0.5;
  const recEff3 = Math.max(0, rawRecSum - 22) * 0.25;
  const effectiveRec = Math.min(20, Math.round(recEff1 + recEff2 + recEff3));

  const normalGain = 4 + effectiveRec; // 1城總壇≈6~9人，5城≈13人，8城≈16人，18城+封頂 24人
  const lowGain = normalGain + 5; // 低於上限 70% 時額外急募 +5 人（9 ~ 29 人/2時）

  return {
    popCap,
    rawRecSum,
    effectiveRec,
    normalGain,
    lowGain,
    isLowThreshold: Math.floor(popCap * 0.7),
  };
}

/** 執行單輪偶數整點攻城結算（只恢復基礎城防、不恢復額外固防；總壇攻破減稅 2 小時） */
export function executeSiegeRound(
  db: GameDB,
  G: GameState,
  orders: PendingSiegeOrder[],
  slotMs: number,
  stoneSec: number,
  refMs?: number
): SiegeBattleReportItem[] {
  if (!G.cityBaseDefDmg) G.cityBaseDefDmg = {};
  if (!G.baseTaxDebuffEnd) G.baseTaxDebuffEnd = {};

  const ownedBySect = new Map<string, CityConfig[]>();
  db.sects.forEach((sc) => ownedBySect.set(sc.id, []));
  db.cities.forEach((ct) => {
    const own = G.cityOwner[ct.id];
    if (own && ownedBySect.has(own)) ownedBySect.get(own)!.push(ct);
  });

  // 每輪偶數整點：各派依佔領領地編制上限與城池募兵加成自然募兵（收斂至 260 ~ 650 人）
  db.sects.forEach((sc) => {
    const ownedCities = ownedBySect.get(sc.id) || [];
    const { popCap, normalGain, lowGain, isLowThreshold } = getSectRecruitInfo(ownedCities);
    const curPop = G.sectPop[sc.id] || sc.pop;
    if (curPop < popCap) {
      const gain = curPop < isLowThreshold ? lowGain : normalGain;
      G.sectPop[sc.id] = Math.min(popCap, curPop + gain);
    }
  });

  // 僅自動恢復「基礎城防」，額外固防不自動恢復
  db.cities.forEach((ct) => {
    const curDmg = G.cityBaseDefDmg![ct.id] || 0;
    if (curDmg > 0) {
      const baseMax = getCityBaseMaxDef(G, ct);
      G.cityBaseDefDmg![ct.id] = Math.max(0, curDmg - Math.max(30, Math.floor(baseMax * 0.1)));
    }
  });

  const timeLabel = formatClockHM(slotMs, refMs);
  const reports: SiegeBattleReportItem[] = [];

  orders.forEach((ord) => {
    const target = db.cities.find((c) => c.id === ord.targetCityId);
    const sectInfo = db.sects.find((s) => s.id === ord.attackerSectId);
    if (!target || !sectInfo || G.cityOwner[target.id] === ord.attackerSectId) return;

    const prevOwner = G.cityOwner[target.id] || null;
    const prevSect = prevOwner ? db.sects.find((s) => s.id === prevOwner) : null;
    const prevOwnerName = prevSect
      ? prevSect.name
      : target.type === 'royal'
        ? '朝廷禁軍'
        : '無主之地';
    const isPlayerSect = Boolean(G.sect && ord.attackerSectId === G.sect);
    const isPlayerDefense = Boolean(G.sect && prevOwner === G.sect);
    const isBase = target.type === 'base';

    const armyPow = calcArmyPower(db, G, ord.attackerSectId);
    const def = getCityDefenseDetail(G, target).totalDef;
    const win = armyPow * (0.88 + Math.random() * 0.24) >= def;

    // 攻方兵員消耗（收斂戰損比例避免頻繁出征門派被抽乾）
    const attCurPop = G.sectPop[ord.attackerSectId] || sectInfo.pop;
    const attLoss = Math.max(4, Math.min(22, Math.round(attCurPop * (win ? 0.04 : 0.08))));
    G.sectPop[ord.attackerSectId] = Math.max(80, attCurPop - attLoss);

    // 守方宗門兵員消耗（守城成功僅小幅損耗 2.5%，避免多路聯軍時被動守城耗乾兵員；失城維持 8%）
    let defPopLoss = 0;
    if (prevOwner) {
      const defCurPop = G.sectPop[prevOwner] || prevSect?.pop || 260;
      const defMin = win ? 4 : 3;
      const defMax = win ? 22 : 14;
      const defRate = win ? 0.08 : 0.025;
      defPopLoss = Math.max(defMin, Math.min(defMax, Math.round(defCurPop * defRate)));
      G.sectPop[prevOwner] = Math.max(80, defCurPop - defPopLoss);
    }

    let dmgDef = 0;
    let contribGain = 0;
    let stoneGain = 0;
    let summary = '';
    let tone: SiegeBattleReportItem['tone'] = 'neutral';

    if (win) {
      applyCityBreachDamage(G, target);

      if (isBase) {
        // 總壇防守失敗：不失去控制權，但減少稅收 2 小時
        if (prevOwner) {
          G.baseTaxDebuffEnd![prevOwner] = Math.max(
            G.baseTaxDebuffEnd![prevOwner] || 0,
            slotMs + BASE_TAX_DEBUFF_MS
          );
        }

        if (isPlayerSect) {
          contribGain = 35;
          stoneGain = Math.max(
            35,
            Math.min(Math.floor(stoneSec * 5400), Math.floor(def * 0.12))
          );
          G.contrib += contribGain;
          G.stone += stoneGain;
          tone = 'gold';
          summary = `【奇襲總壇捷報】${sectInfo.name}長老率軍攻破【${target.name}】（攻方損兵 ${attLoss} 人）！敵宗祖庭根基未失，但府庫受創、未來 2 小時稅收減半！獲貢獻 +${contribGain}、靈石 +${fmt(stoneGain)}。`;
        } else if (isPlayerDefense) {
          tone = 'red';
          summary = `【${ord.isCoalition ? '聯軍' : ''}總壇告急】${sectInfo.name}${ord.isCoalition ? '聯軍' : ''}攻破了我宗總壇【${target.name}】（守軍折損 ${defPopLoss} 人）！祖庭控制權未失，但府庫受創，未來 2 小時全宗稅收減半！`;
        } else {
          tone = 'neutral';
          summary = `【九州戰報】${sectInfo.name}突襲攻破${prevOwnerName}總壇【${target.name}】（攻方損兵 ${attLoss} 人），雖未奪其根基，但使其稅收減半 2 小時。`;
        }
      } else {
        G.cityOwner[target.id] = ord.attackerSectId;

        if (isPlayerSect) {
          contribGain = 35;
          stoneGain = Math.max(
            35,
            Math.min(Math.floor(stoneSec * 5400), Math.floor(def * 0.12))
          );
          G.contrib += contribGain;
          G.stone += stoneGain;
          tone = 'gold';
          summary = `【宗門捷報】${sectInfo.name}長老率軍出擊，成功攻佔【${target.name}】（攻方損兵 ${attLoss} 人）！${
            G.sectRank < MIN_SIEGE_COMMAND_RANK
              ? `你隨軍征戰立功，獲貢獻 +${contribGain}、靈石 +${fmt(stoneGain)}。`
              : `獲戰功分紅貢獻 +${contribGain}、靈石 +${fmt(stoneGain)}。`
          }`;
        } else if (isPlayerDefense) {
          tone = 'red';
          summary = `【${ord.isCoalition ? '聯軍破城' : '邊關告急'}】${sectInfo.name}${ord.isCoalition ? '聯軍' : ''}攻陷了我宗駐守的【${target.name}】！激戰折損我方守軍 ${defPopLoss} 人。`;
        } else {
          tone = 'neutral';
          summary = `【九州戰報】${sectInfo.name}大軍壓境，從${prevOwnerName}手中奪下【${target.name}】（攻方損兵 ${attLoss} 人）。`;
        }
      }
    } else {
      dmgDef = Math.max(40, Math.floor(def * 0.2));
      const { extraLost, baseLost } = applyCityDefenseDamage(G, target, dmgDef);
      const defLossDetail =
        extraLost > 0 && baseLost > 0
          ? `固防 -${fmt(extraLost)}、基礎城防 -${fmt(baseLost)}`
          : extraLost > 0
            ? `固防 -${fmt(extraLost)}`
            : `基礎城防 -${fmt(baseLost || dmgDef)}`;

      if (isPlayerSect) {
        tone = 'red';
        summary = `【宗門戰報】${sectInfo.name}進攻【${target.name}】受挫退回，折損弟子 ${attLoss} 人（敵城防受創：${defLossDetail}）。`;
      } else if (isPlayerDefense) {
        tone = 'green';
        summary = `【${ord.isCoalition ? '聯軍擊退捷報' : '守城捷報'}】成功擊退${sectInfo.name}${ord.isCoalition ? '聯軍' : ''}對【${target.name}】的進犯！守軍損耗 ${defPopLoss} 人、${defLossDetail}。`;
      } else {
        tone = 'neutral';
        summary = `【九州戰報】${sectInfo.name}進攻${prevOwnerName}的【${target.name}】受挫退回，折損 ${attLoss} 人（${defLossDetail}）。`;
      }
    }

    reports.push({
      slotMs,
      timeLabel,
      attackerSectId: ord.attackerSectId,
      attackerName: sectInfo.name,
      targetCityId: target.id,
      targetCityName: target.name,
      prevOwnerId: prevOwner,
      prevOwnerName,
      isPlayerSect,
      isPlayerDefense,
      isBaseRaid: isBase,
      won: win,
      attLoss,
      defPopLoss,
      dmgDef,
      contribGain,
      stoneGain,
      summary,
      tone,
    });
  });

  return reports;
}

/** 結算離線（或分頁休眠）期間經過的所有偶數整點攻城與奇數整點門派固防動態（依時間先後交錯結算） */
export function settleOfflineSieges(
  db: GameDB,
  G: GameState,
  fromMs: number,
  toMs: number,
  stoneSec: number
): OfflineSiegeSummary {
  const maxRounds = Math.max(12, Math.ceil((24 + (G.offCapAdd || 0)) / 2));
  const siegeAnchorMs =
    typeof G.lastAutoSiegeAt === 'number' && G.lastAutoSiegeAt > 0
      ? G.lastAutoSiegeAt
      : getLastEvenHourMs(fromMs);
  const fortifyAnchorMs =
    typeof G.lastNpcFortifyAt === 'number' && G.lastNpcFortifyAt > 0
      ? G.lastNpcFortifyAt
      : getLastOddHourMs(fromMs);

  const siegeSlots = getEvenHoursBetween(siegeAnchorMs, toMs, maxRounds);
  const fortifySlots = getOddHoursBetween(fortifyAnchorMs, toMs, maxRounds);

  const timeline: Array<{ kind: 'siege' | 'fortify'; slotMs: number; siegeIdx?: number }> = [
    ...siegeSlots.map((slotMs, siegeIdx) => ({ kind: 'siege' as const, slotMs, siegeIdx })),
    ...fortifySlots.map((slotMs) => ({ kind: 'fortify' as const, slotMs })),
  ].sort((a, b) => a.slotMs - b.slotMs);

  const reports: SiegeBattleReportItem[] = [];
  const slotLabels: string[] = [];
  let totalContribGain = 0;
  let totalStoneGain = 0;
  const gainedSet = new Set<string>();
  const lostSet = new Set<string>();

  timeline.forEach((ev) => {
    if (ev.kind === 'fortify') {
      executeNpcFortifyRound(db, G, ev.slotMs);
      return;
    }

    const slotMs = ev.slotMs;
    const idx = ev.siegeIdx ?? 0;
    slotLabels.push(formatClockHM(slotMs, toMs));

    let orders: PendingSiegeOrder[];
    if (
      idx === 0 &&
      G.pendingSiege &&
      typeof G.pendingSiege.executeAtMs === 'number' &&
      Math.abs(G.pendingSiege.executeAtMs - slotMs) < 60_000
    ) {
      orders = G.pendingSiege.orders;
    } else {
      orders = planSiegeOrders(db, G);
    }

    const roundReports = executeSiegeRound(db, G, orders, slotMs, stoneSec, toMs);
    roundReports.forEach((rep) => {
      reports.push(rep);
      totalContribGain += rep.contribGain;
      totalStoneGain += rep.stoneGain;
      if (!rep.isBaseRaid) {
        if (rep.isPlayerSect && rep.won) {
          gainedSet.add(rep.targetCityName);
          lostSet.delete(rep.targetCityName);
        } else if (rep.isPlayerDefense && rep.won) {
          lostSet.add(rep.targetCityName);
          gainedSet.delete(rep.targetCityName);
        }
      }
    });
  });

  if (siegeSlots.length > 0) {
    G.pendingSiege = null;
    G.lastAutoSiegeAt = getLastEvenHourMs(toMs);
    G.lastAutoSiegeSec = G.elapsedSec || 0;
  }
  if (fortifySlots.length > 0) {
    G.lastNpcFortifyAt = getLastOddHourMs(toMs);
  }

  return {
    roundsCount: siegeSlots.length,
    slotLabels,
    reports,
    totalContribGain,
    totalStoneGain,
    citiesGained: Array.from(gainedSet),
    citiesLost: Array.from(lostSet),
  };
}
