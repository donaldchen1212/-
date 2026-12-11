export type EffectKey =
  | 'none'
  | 'crit'
  | 'critDmg'
  | 'lifesteal'
  | 'dodge'
  | 'reflect'
  | 'qiBonus'
  | 'stoneBonus'
  | 'dualBonus'
  | 'offlineBonus'
  | 'armorBreak'
  | 'btBonus'
  | 'failReduce'
  | 'herbBonus'
  | 'ageBonus'
  | 'regen'
  | 'alchemyBonus'
  | 'bondBonus'
  | 'homeBonus'
  | 'sectBonus'
  | 'allLuck'
  | 'allStat';

export interface RealmConfig {
  id: number;
  name: string;
  baseQi: number;
  qiMult: number;
  age: number;
  basePow: number;
  peakMult: number;
  btRate: number;
  btDecay: number;
  btMin: number;
}

export interface RootConfig {
  id: string;
  name: string;
  w: number;
  qi: number;
  eff: EffectKey;
  val: number;
  bonuses?: Array<{ eff: EffectKey; val: number }>;
  desc: string;
}

export interface OriginConfig {
  id: string;
  name: string;
  raw: string;
  eff: EffectKey;
  val: number;
  bonuses: Array<{ eff: EffectKey; val: number }>;
  desc: string;
}

export interface EquipmentConfig {
  id: string;
  name: string;
  slot: 'weapon' | 'armor' | 'relic';
  eff: EffectKey;
  val: number;
  r: number;
  pow: number;
  price: number;
}

export interface SkillConfig {
  id: string;
  name: string;
  type: 'active' | 'passive';
  eff: EffectKey;
  r: number;
  req: string;
  reqId: string | null;
  reqLv: number;
  perR: number;
  max: number;
  b: number;
  inc: number;
  res: number;
  cost: number;
  mult: number;
  desc: string;
}

export interface BuildingConfig {
  id: string;
  name: string;
  coreCode: string;
  r: number;
  perR: number;
  max: number;
  b: number;
  inc: number;
  cost: number;
  mult: number;
  desc: string;
}

export interface SeedConfig {
  id: string;
  name: string;
  r: number;
  bldLv: number;
  cost: number;
  sec: number;
  herb: number;
  mat: string;
  sellPrice: number;
  desc: string;
}

export interface PillConfig {
  id: string;
  name: string;
  r: number;
  bldLv: number;
  herb: number;
  matRaw: string;
  stone: number;
  sec: number;
  rate: number;
  eff: string;
  val: number;
  capPerRealm: number;
  capLife: number;
  sellPrice: number;
  desc: string;
}

export interface PetConfig {
  id: string;
  name: string;
  tier: string;
  r: number;
  cost: number;
  perR: number;
  max: number;
  pEff: EffectKey;
  pb: number;
  pInc: number;
  pow: number;
  powM: number;
  aEff: EffectKey;
  ab: number;
  aInc: number;
  feed: number;
  fMult: number;
  desc: string;
}

export interface PartnerConfig {
  id: string;
  name: string;
  title: string;
  r: number;
  cost: number;
  gift: string;
  eff: EffectKey;
  b: number;
  inc: number;
  dualB: number;
  dur: number;
  cd: number;
  perk: string;
}

export interface SectConfig {
  id: string;
  name: string;
  r: number;
  pop: number;
  eff: EffectKey;
  val: number;
  bonuses: Array<{ eff: EffectKey; val: number }>;
  desc: string;
}

export interface SectRankConfig {
  id: string;
  name: string;
  r: number;
  cost: number;
  guard: number;
  sal: number;
  dailyMax: number;
  armyMult: number;
  auraMult: number;
  desc: string;
}

export interface SectTaskConfig {
  id: string;
  name: string;
  r: number;
  reqRank: number;
  reqRankName: string;
  lim: number;
  c: number;
  s: number;
  tag: string;
}

export interface TourneyConfig {
  id: string;
  name: string;
  r: number;
  reqRank: number;
  reqRankName: string;
  cd: number;
  pow: number;
  c: number;
  s: number;
  aura: number;
  desc: string;
}

export interface CityConfig {
  id: string;
  name: string;
  type: 'base' | 'royal' | 'city';
  owner: string | null;
  x: number;
  y: number;
  adj: string[];
  def: number;
  tax: number;
  rec: number;
  eff: EffectKey;
  val: number;
  siege: number;
  desc: string;
}

export interface AdventureConfig {
  id: string;
  name: string;
  r: number;
  recPow: number;
  cd: number;
  cost: number;
  ambush: number;
  minE: number;
  maxE: number;
  ePow: [number, number];
  s: [number, number];
  poolDesc: string;
}

export interface TowerTierConfig {
  r: number;
  name: string;
  minP: number;
  maxP: number;
  f5: string;
  f10: string;
  sweepS: number;
  sweepF: number;
  fMat: number;
}

export interface DungeonConfig {
  id: string;
  name: string;
  r: number;
  desc: string;
  reward: string;
}

export interface ShopItemConfig {
  cat: string;
  id: string;
  name: string;
  r: number;
  priceRaw: string;
  price: number;
  lim: number;
  lifeLim: boolean;
  refId: string;
  desc: string;
}

export interface RankTopConfig {
  rank: number;
  id: string;
  name: string;
  sect: string;
  initPow: number;
  maxPow: number;
  desc: string;
}

export interface RandomEventConfig {
  id: string;
  title: string;
  cond: string;
  text: string;
  optA: string;
  resA: string;
  optB: string;
  resB: string;
}

export interface AchievementConfig {
  cat: string;
  id: string;
  name: string;
  cond: string;
  title: string;
  eff: EffectKey;
  val: number;
  bonuses: Array<{ eff: EffectKey; val: number }>;
  desc: string;
}

export interface RivalRuleConfig {
  id: string;
  name: string;
  cond: string;
  freq: string;
  optA: string;
  resA: string;
  optB: string;
  resB: string;
  desc: string;
}

export interface GameDB {
  realms: RealmConfig[];
  roots: RootConfig[];
  origins: OriginConfig[];
  equipments: EquipmentConfig[];
  skills: SkillConfig[];
  buildings: BuildingConfig[];
  seeds: SeedConfig[];
  pills: PillConfig[];
  pets: PetConfig[];
  partners: PartnerConfig[];
  sects: SectConfig[];
  sectRanks: SectRankConfig[];
  sectTasks: SectTaskConfig[];
  tourneys: TourneyConfig[];
  cities: CityConfig[];
  adventures: AdventureConfig[];
  towers: TowerTierConfig[];
  dungeons: DungeonConfig[];
  shop: ShopItemConfig[];
  rankTop: RankTopConfig[];
  events: RandomEventConfig[];
  achievements: AchievementConfig[];
  rivalRules: RivalRuleConfig[];
}

export interface FarmPlot {
  seed: string | null;
  end: number;
  lastSeed?: string | null;
}

export interface AlchemyQueueItem {
  id: string;
  end: number;
}

export interface InboxItem {
  type: 'event' | 'rival';
  id: string;
  title: string;
  text: string;
  optA: string;
  optB: string;
  resA?: string;
  resB?: string;
  npcId?: string;
  npcName?: string;
  npcPow?: number;
  time: string;
}

export interface GameStats {
  harvest: number;
  refine: number;
  forge: number;
  winMulti: number;
  dngWin: number;
  taskDone: number;
  failBt: number;
  betray: number;
  evtDone: number;
  shopSpent: number;
  boughtPill: boolean;
  advDone?: number;
  duelDailyUsed?: number;
  sparDailyUsed?: number;
  mentorDailyUsed?: number;
  worshipDailyUsed?: number;
  worshippedToday?: string[];
  lastTop100Day?: string;
}

export interface GameState {
  ver: number;
  playerName: string;
  equippedTitle?: string | null;
  startTime: number;
  lastTick: number;
  elapsedSec: number;
  dayStr: string;
  r: number;
  lv: number;
  qi: number;
  stone: number;
  herb: number;
  basePow: number;
  bonusPow?: number;
  age: number;
  maxAge: number;
  root: RootConfig;
  origin: OriginConfig;
  demonEnd: number;
  offBuffEnd: number;
  offCapAdd: number;
  eq: { weapon: string; armor: string; relic: string };
  ownedEq: string[];
  forge: { weapon: number; armor: number; relic: number };
  eqForge?: Record<string, number>;
  forgeMat: number;
  skills: Record<string, number>;
  activeSkill: string | null;
  passiveSkills: string[];
  blds: Record<string, number>;
  farmPlots: FarmPlot[];
  lastFarmSeed?: string | null;
  mats: Record<string, number>;
  pills: Record<string, number>;
  pillUsedR: Record<string, number>;
  pillUsedLife: Record<string, number>;
  alchemyQueue: AlchemyQueueItem[];
  pets: Record<string, number>;
  activePet: string | null;
  partners: Record<string, number>;
  mainPartner: string | null;
  partnerGiftCd?: Record<string, number>;
  dualEnd: number;
  dualCdEnd: number;
  autoDual?: boolean;
  dualIsAuto?: boolean;
  sect: string | null;
  sectRank: number;
  contrib: number;
  dailyTasksUsed: number;
  taskCounts: Record<string, number>;
  tourneyCd: Record<string, number>;
  sectPop: Record<string, number>;
  cityOwner: Record<string, string | null>;
  cityDefAdd: Record<string, number>;
  cityBaseDefDmg?: Record<string, number>;
  baseTaxDebuffEnd?: Record<string, number>;
  lastAutoSiegeSec?: number;
  lastAutoSiegeAt?: number;
  lastNpcFortifyAt?: number;
  manualSiegeCdEnd?: number;
  pendingSiege?: PendingSiegePlan | null;
  advCd: Record<string, number>;
  towerFloor: number;
  towerSwept: boolean;
  dngUsed: number;
  dngExtra: number;
  shopDaily: Record<string, number>;
  shopLife: Record<string, number>;
  inbox: InboxItem[];
  rivalList: string[];
  friendsList?: string[];
  defeatedNpcs: string[];
  runAch: Record<string, boolean>;
  permBtBonus?: number;
  tempBuffs?: {
    qiEnd?: number;
    qiBonus?: number;
    alchemyEnd?: number;
    alchemyBonus?: number;
    critEnd?: number;
    critBonus?: number;
    dodgeEnd?: number;
    dodgeBonus?: number;
    btEnd?: number;
    btBonus?: number;
    allStatEnd?: number;
    allStatBonus?: number;
    mindDebuffEnd?: number;
    mindDebuffVal?: number;
  };
  npcSeed?: number;
  stats: GameStats;
}

export interface PendingSiegeOrder {
  attackerSectId: string;
  attackerName: string;
  targetCityId: string;
  targetCityName: string;
  isPlayerSect: boolean;
  isCoalition?: boolean;
}

export interface PendingSiegePlan {
  executeAtSec: number;
  executeAtMs?: number;
  notified: boolean;
  orders: PendingSiegeOrder[];
}

export interface SiegeBattleReportItem {
  slotMs: number;
  timeLabel: string;
  attackerSectId: string;
  attackerName: string;
  targetCityId: string;
  targetCityName: string;
  prevOwnerId: string | null;
  prevOwnerName: string;
  isPlayerSect: boolean;
  isPlayerDefense: boolean;
  isBaseRaid?: boolean;
  won: boolean;
  attLoss: number;
  defPopLoss: number;
  dmgDef: number;
  contribGain: number;
  stoneGain: number;
  summary: string;
  tone: 'gold' | 'green' | 'red' | 'neutral';
}

export interface OfflineSiegeSummary {
  roundsCount: number;
  slotLabels: string[];
  reports: SiegeBattleReportItem[];
  totalContribGain: number;
  totalStoneGain: number;
  citiesGained: string[];
  citiesLost: string[];
}

export interface MetaState {
  ach: Record<string, string>;
  runs: number;
  siegeNotify?: boolean;
}

export interface ComputedStats {
  qiBonus: number;
  stoneBonus: number;
  herbBonus: number;
  allStat: number;
  crit: number;
  critDmg: number;
  lifesteal: number;
  dodge: number;
  reflect: number;
  armorBreak: number;
  regen: number;
  btBonus: number;
  failReduce: number;
  offlineBonus: number;
  ageBonus: number;
  alchemyBonus: number;
  dualBonus: number;
  bondBonus: number;
  homeBonus: number;
  sectBonus: number;
  allLuck: number;
}

export interface ComputedRates {
  qiSec: number;
  stoneSec: number;
  herbSec: number;
}

export interface LogEntry {
  id: number;
  time: string;
  msg: string;
  tone?: 'normal' | 'gold' | 'green' | 'red';
}

export interface RankEntry {
  rank: number;
  id: string;
  name: string;
  sect: string;
  sectTitle?: string;
  pow: number;
  powPerSec?: number;
  initPow?: number;
  breakingThrough?: boolean;
  isPlayer: boolean;
}

export type PageTab =
  | 'cult'
  | 'bag'
  | 'gear'
  | 'skill'
  | 'pet'
  | 'partner'
  | 'home'
  | 'farm'
  | 'alchemy'
  | 'sect'
  | 'sectTask'
  | 'tourney'
  | 'map'
  | 'adventure'
  | 'tower'
  | 'dungeon'
  | 'shop'
  | 'rank'
  | 'ach';

export type BattleSpriteKind =
  | 'player'
  | 'sect_army'
  | 'npc'
  | 'beast'
  | 'guard'
  | 'boss'
  | 'garrison';

export type BattleArenaTheme =
  | 'tower'
  | 'duel'
  | 'sect'
  | 'city'
  | 'wild'
  | 'dungeon';

export interface BattleCombatant {
  id: string;
  name: string;
  title?: string;
  power: number;
  maxHp: number;
  isBoss?: boolean;
  spriteKind: BattleSpriteKind;
}

export interface BattleActionEvent {
  round: number;
  actorSide: 'player' | 'enemy';
  actorIndex: number;
  actorName: string;
  targetSide: 'player' | 'enemy';
  targetIndex: number;
  targetName: string;
  skillName: string;
  dmg: number;
  isCrit: boolean;
  isDodged: boolean;
  heal: number;
  reflectDmg: number;
  playerHpAfter: number;
  enemyHpsAfter: number[];
  killedTarget?: boolean;
  logText: string;
}

export interface BattleRewardItem {
  label: string;
  value: string;
  tone?: 'gold' | 'green' | 'blue' | 'red' | 'neutral';
}

export interface BattleReplayData {
  id: string;
  title: string;
  subtitle: string;
  arenaTheme: BattleArenaTheme;
  player: BattleCombatant;
  enemies: BattleCombatant[];
  activeSkillName?: string;
  petName?: string;
  win: boolean;
  hadCrit: boolean;
  rounds: number;
  events: BattleActionEvent[];
  outcomeTitle: string;
  outcomeSummary: string;
  rewards: BattleRewardItem[];
}
