import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { BattleModal } from './components/BattleModal';
import { BottomNav } from './components/BottomNav';
import { DesktopSideNav } from './components/DesktopSideNav';
import {
  GameModals,
  type ConfirmPromptState,
  type DungeonReport,
  type EventOutcomeEffect,
  type EventOutcomeReport,
  type OfflineReward,
} from './components/GameModals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StartModal } from './components/StartModal';
import { ToastBar, type ToastMessage } from './components/ToastBar';
import { TopHud } from './components/TopHud';
import { TutorialModal } from './components/TutorialModal';
import { AchPage } from './components/pages/AchPage';
import { AdventurePage } from './components/pages/AdventurePage';
import { AlchemyPage } from './components/pages/AlchemyPage';
import { BagPage } from './components/pages/BagPage';
import { CultPage } from './components/pages/CultPage';
import { DungeonPage } from './components/pages/DungeonPage';
import { FarmPage } from './components/pages/FarmPage';
import { GearPage } from './components/pages/GearPage';
import { HomePage } from './components/pages/HomePage';
import { MapPage } from './components/pages/MapPage';
import { PartnerPage } from './components/pages/PartnerPage';
import { PetPage } from './components/pages/PetPage';
import { RankPage } from './components/pages/RankPage';
import { SectPage } from './components/pages/SectPage';
import { SectTaskPage } from './components/pages/SectTaskPage';
import { ShopPage, type ShopMode } from './components/pages/ShopPage';
import { SkillPage } from './components/pages/SkillPage';
import { TourneyPage } from './components/pages/TourneyPage';
import { TowerPage } from './components/pages/TowerPage';
import { CSV_FILES, loadAllCSVs } from './game/csvLoader';
import {
  applyOriginStarter,
  AUTO_DUAL_EFFICIENCY,
  calcArmyPower,
  calcPower,
  calcRates,
  calcStats,
  checkAchievements,
  decodeSaveCode,
  encodeSaveCode,
  fmt,
  fmtTime,
  formatPlayerDisplayName,
  getAll1000Ranks,
  getBtChance,
  getDemonDurationMs,
  getDualCdSec,
  getEqForgeLevel,
  getForgeStoneCost,
  getFortifyCost,
  getMaxAlchemyQueue,
  getReqQi,
  getTowerBossExtraStone,
  getTowerSweepStoneReward,
  loadMeta,
  loadSavedGame,
  MAX_PARTNER_AFFINITY,
  MIN_SIEGE_COMMAND_RANK,
  newDefaultState,
  parseMatReq,
  resolvePartnerFavoriteGift,
  saveGame,
  saveMeta,
  sendGameNotification,
  simulateBattleReplay,
} from './game/engine';
import type {
  BattleReplayData,
  BattleRewardItem,
  GameDB,
  GameState,
  LogEntry,
  MetaState,
  OriginConfig,
  PageTab,
  PendingSiegeOrder,
  RankEntry,
  RootConfig,
  ShopItemConfig,
} from './game/types';
import { triggerHaptic } from './utils/haptics';

const VALID_TABS: PageTab[] = [
  'cult',
  'bag',
  'gear',
  'skill',
  'pet',
  'partner',
  'home',
  'farm',
  'alchemy',
  'sect',
  'sectTask',
  'tourney',
  'map',
  'adventure',
  'tower',
  'dungeon',
  'shop',
  'rank',
  'ach',
];

function getInitialTab(): PageTab {
  const raw = window.location.hash.replace('#', '');
  if (raw === 'companion') return 'pet';
  if (raw === 'explore') return 'adventure';
  return VALID_TABS.includes(raw as PageTab) ? (raw as PageTab) : 'cult';
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('zh-TW', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function resetDailyCounters(g: GameState, today: string): void {
  g.dayStr = today;
  g.dailyTasksUsed = 0;
  g.taskCounts = {};
  g.dngUsed = 0;
  g.towerSwept = false;
  g.shopDaily = {};
  g.stats.duelDailyUsed = 0;
  g.stats.sparDailyUsed = 0;
  g.stats.mentorDailyUsed = 0;
  g.stats.worshipDailyUsed = 0;
}

export default function App() {
  const [db, setDb] = useState<GameDB | null>(null);
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number; file: string }>({
    done: 0,
    total: CSV_FILES.length,
    file: '',
  });
  const [G, setG] = useState<GameState | null>(null);
  const [meta, setMeta] = useState<MetaState>(() => loadMeta());
  const [needStart, setNeedStart] = useState(false);

  const [activeTab, setActiveTab] = useState<PageTab>(() => getInitialTab());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [selBtPill, setSelBtPill] = useState<string>('');
  const [useProtect, setUseProtect] = useState<boolean>(false);

  const [offlineReward, setOfflineReward] = useState<OfflineReward | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmPromptState | null>(null);
  const [dungeonReport, setDungeonReport] = useState<DungeonReport | null>(null);
  const [pendingDungeonReport, setPendingDungeonReport] = useState<DungeonReport | null>(null);
  const [eventOutcome, setEventOutcome] = useState<EventOutcomeReport | null>(null);
  const [activeBattle, setActiveBattle] = useState<BattleReplayData | null>(null);
  const [shopMode, setShopMode] = useState<ShopMode>('buy');

  const gameRef = useRef<GameState | null>(null);
  const metaRef = useRef<MetaState>(meta);
  const dbRef = useRef<GameDB | null>(null);
  const logIdRef = useRef(1);
  const toastIdRef = useRef(1);
  const battleSeqRef = useRef(1);

  gameRef.current = G;
  metaRef.current = meta;
  dbRef.current = db;

  const pushLog = useCallback((msg: string, tone: LogEntry['tone'] = 'normal') => {
    const id = logIdRef.current++;
    setLogs((prev) => [{ id, time: nowTimeStr(), msg, tone }, ...prev.slice(0, 59)]);
  }, []);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'normal') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const handleSelectTab = useCallback((tab: PageTab) => {
    setActiveTab(tab);
    try {
      window.history.replaceState(null, '', `#${tab}`);
    } catch {
      // ignore
    }
  }, []);

  // Register PWA Service Worker & Boot CSVs
  useEffect(() => {
    try {
      registerSW({
        immediate: true,
        onOfflineReady() {
          showToast('已就緒：全遊戲與 18 份數據表已快取，支援完全離線遊玩', 'green');
        },
        onNeedRefresh() {
          showToast('偵測到新版資源，下次重啟將自動更新', 'gold');
        },
      });
    } catch {
      // ignore in unsupported dev previews
    }

    let cancelled = false;
    loadAllCSVs((done, total, file) => {
      if (!cancelled) setLoadProgress({ done, total, file });
    }).then((loadedDb) => {
      if (cancelled) return;
      setDb(loadedDb);
      const saved = loadSavedGame(loadedDb);
      if (saved) {
        const now = Date.now();
        const today = new Date().toDateString();
        if (saved.dayStr !== today) {
          resetDailyCounters(saved, today);
        }
        const diff = Math.max(
          0,
          Math.min((24 + (saved.offCapAdd || 0)) * 3600, Math.floor((now - (saved.lastTick || now)) / 1000))
        );
        if (diff >= 10) {
          const stOff = calcStats(loadedDb, saved);
          const rtOff = calcRates(loadedDb, saved, stOff);
          const offMult = Math.min(1.5, stOff.offlineBonus + (now < saved.offBuffEnd ? 0.25 : 0));
          let autoDualOffMult = 1;
          if (saved.autoDual && saved.mainPartner) {
            const mp = loadedDb.partners.find((x) => x.id === saved.mainPartner);
            if (mp && mp.cd > 0) {
              const duty = Math.min(1, mp.dur / Math.max(mp.dur, mp.cd));
              autoDualOffMult = 1 + (0.35 + stOff.dualBonus) * AUTO_DUAL_EFFICIENCY * duty;
            }
          }
          const addQi = rtOff.qiSec * diff * offMult * autoDualOffMult;
          const addStone = rtOff.stoneSec * diff * offMult;
          const addHerb = rtOff.herbSec * diff * offMult;
          saved.qi += addQi;
          saved.stone += addStone;
          saved.herb += addHerb;
          saved.elapsedSec = (saved.elapsedSec || 0) + diff;
          saved.age = 16 + Math.floor(saved.elapsedSec / 86400);
          saved.lastTick = now;
          if (diff >= 60) {
            setOfflineReward({ sec: diff, qi: addQi, stone: addStone, herb: addHerb });
          }
        }
        setG(saved);
        saveGame(saved);
        pushLog('歡迎回到《修仙錄》，靈脈正穩健運轉中。', 'gold');
      } else {
        setNeedStart(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pushLog, showToast]);

  // Save immediately when backgrounded/closed on mobile
  useEffect(() => {
    const flushSave = () => {
      if (gameRef.current) saveGame(gameRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSave();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushSave);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushSave);
    };
  }, []);

  // Main 1-second simulation & live countdown tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDb = dbRef.current;
      const prevG = gameRef.current;
      if (!currentDb || !prevG) return;

      const now = Date.now();
      setNowMs(now);

      const nextG: GameState = {
        ...prevG,
        stats: { ...prevG.stats },
        pills: { ...prevG.pills },
        alchemyQueue: [...prevG.alchemyQueue],
        inbox: [...prevG.inbox],
        cityOwner: { ...prevG.cityOwner },
        cityDefAdd: { ...prevG.cityDefAdd },
        sectPop: { ...prevG.sectPop },
        partnerGiftCd: { ...(prevG.partnerGiftCd || {}) },
      };

      const today = new Date().toDateString();
      if (nextG.dayStr !== today) {
        resetDailyCounters(nextG, today);
      }

      // 自動雙修：開啟後冷卻一結束自動啟動（收益降為手動的 60%）
      if (nextG.dualIsAuto && now >= nextG.dualEnd) {
        nextG.dualIsAuto = false;
      }
      if (nextG.autoDual && nextG.mainPartner && now >= nextG.dualCdEnd) {
        const mp = currentDb.partners.find((x) => x.id === nextG.mainPartner);
        if (mp) {
          const effCd = getDualCdSec(mp.cd, nextG.blds.bld_08 || 0);
          nextG.dualEnd = now + mp.dur * 1000;
          nextG.dualCdEnd = now + effCd * 1000;
          nextG.dualIsAuto = true;
        }
      }

      const st = calcStats(currentDb, nextG);
      const rt = calcRates(currentDb, nextG, st);

      nextG.qi += rt.qiSec;
      nextG.stone += rt.stoneSec;
      nextG.herb += rt.herbSec;
      nextG.elapsedSec = (nextG.elapsedSec || 0) + 1;
      nextG.age = 16 + Math.floor(nextG.elapsedSec / 86400);
      nextG.lastTick = now;

      // Process completed alchemy queue items
      let alchemyDone = false;
      while (nextG.alchemyQueue.length > 0 && now >= nextG.alchemyQueue[0].end) {
        const job = nextG.alchemyQueue.shift()!;
        const pill = currentDb.pills.find((x) => x.id === job.id);
        if (pill) {
          const bLv = nextG.blds.bld_04 || 0;
          const rate = Math.min(0.98, pill.rate + st.alchemyBonus + bLv * 0.01);
          if (Math.random() <= rate) {
            const qty = Math.random() < st.alchemyBonus ? 2 : 1;
            nextG.pills[pill.id] = (nextG.pills[pill.id] || 0) + qty;
            nextG.stats.refine += 1;
            pushLog(`丹成！成功煉製【${pill.name}】×${qty}`, 'green');
            showToast(`成丹！【${pill.name}】×${qty}`, 'green');
            triggerHaptic('success');
          } else {
            pushLog(`地火失控，煉製【${pill.name}】炸爐損毀！`, 'red');
            showToast(`煉丹炸爐！【${pill.name}】失敗`, 'red');
            triggerHaptic('danger');
          }
          alchemyDone = true;
        }
      }

      // Every 10 seconds: auto-save & achievement check
      if (nextG.elapsedSec % 10 === 0 || alchemyDone) {
        const nextMeta: MetaState = { ...metaRef.current, ach: { ...metaRef.current.ach } };
        const achChanged = checkAchievements(currentDb, nextG, nextMeta, (name, title) => {
          pushLog(`達成大道成就【${name}】！永久稱號：[${title}]`, 'gold');
          showToast(`成就解鎖：${name}`, 'gold');
          triggerHaptic('ascend');
        });
        if (achChanged) setMeta(nextMeta);
        saveGame(nextG);
      }

      // Every 720 seconds (12 min): Random event to Inbox
      if (nextG.elapsedSec > 0 && nextG.elapsedSec % 720 === 0 && currentDb.events.length > 0) {
        const eligible = currentDb.events.filter((ev) => {
          const c = ev.cond || '';
          if (c.includes('拜入宗門') && !nextG.sect) return false;
          if (c.includes('執事以上') && nextG.sectRank < 2) return false;
          if (c.includes('靈藥園') && (nextG.blds.bld_03 || 0) < 1) return false;
          if (c.includes('煉丹房') && (nextG.blds.bld_04 || 0) < 1) return false;
          if (c.includes('靈石礦脈') && (nextG.blds.bld_02 || 0) < 1) return false;
          if (c.includes('神兵煉器閣') && (nextG.blds.bld_05 || 0) < 1) return false;
          if (c.includes('擁有靈寵') && Object.keys(nextG.pets).length === 0) return false;
          if (c.includes('擁有道侶') && Object.keys(nextG.partners).length === 0) return false;
          if (c.includes('佔領至少1座城池') && (!nextG.sect || !currentDb.cities.some((ct) => nextG.cityOwner[ct.id] === nextG.sect))) return false;
          if (c.includes('渡劫期專屬') && nextG.r !== 8) return false;
          if (c.includes('大乘期以上') && nextG.r < 7) return false;
          if (c.includes('合體期以上') && nextG.r < 6) return false;
          if (c.includes('煉虛期以上') && nextG.r < 5) return false;
          if (c.includes('化神期以上') && nextG.r < 4) return false;
          if (c.includes('元嬰期以上') && nextG.r < 3) return false;
          if (c.includes('金丹期以上') && nextG.r < 2) return false;
          if (c.includes('築基期以上') && nextG.r < 1) return false;
          return true;
        });
        const pool = eligible.length > 0 ? eligible : currentDb.events;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        if (picked && nextG.inbox.length < 15) {
          nextG.inbox.unshift({
            type: 'event',
            id: picked.id,
            title: picked.title,
            text: picked.text,
            optA: picked.optA,
            optB: picked.optB,
            resA: picked.resA,
            resB: picked.resB,
            time: nowTimeStr(),
          });
          pushLog(`江湖傳書：收到新奇遇【${picked.title}】`, 'gold');
        }
      }

      // Every 7200 seconds (2 hr cooldown): 30-min advance siege notice + probabilistic siege with two-sided army attrition
      const lastSiegeSec =
        typeof nextG.lastAutoSiegeSec === 'number' ? nextG.lastAutoSiegeSec : 0;

      // 1) 提前 30 分鐘（+5400秒）抽樣決定本輪是否發兵，並建立待出征軍情
      if (!nextG.pendingSiege && nextG.elapsedSec - lastSiegeSec >= 5400) {
        const planOrders: PendingSiegeOrder[] = [];
        const planOrderForSect = (sectId: string, isPlayerSect: boolean) => {
          const sectInfo = currentDb.sects.find((s) => s.id === sectId);
          if (!sectInfo) return;
          const ownedCnt = currentDb.cities.filter((c) => nextG.cityOwner[c.id] === sectId).length;
          const candidates = currentDb.cities.filter(
            (ct) =>
              ct.type !== 'base' &&
              nextG.cityOwner[ct.id] !== sectId &&
              (ownedCnt === 0 || ct.adj.some((nid) => nextG.cityOwner[nid] === sectId))
          );
          if (candidates.length === 0) return;
          const armyPow = calcArmyPower(currentDb, nextG, sectId);
          const viable = candidates.filter(
            (ct) => armyPow >= (ct.def + (nextG.cityDefAdd[ct.id] || 0)) * 0.8
          );
          const pool = viable.length > 0 ? viable : candidates;
          const target = pool[Math.floor(Math.random() * pool.length)];
          const triggerChance = Math.min(0.6, Math.max(0.18, target.siege || 0.3));
          if (Math.random() > triggerChance) return;
          planOrders.push({
            attackerSectId: sectId,
            attackerName: sectInfo.name,
            targetCityId: target.id,
            targetCityName: target.name,
            isPlayerSect,
          });
        };

        if (nextG.sect) {
          planOrderForSect(nextG.sect, true);
        }

        const playerOwnedCities = nextG.sect
          ? currentDb.cities.filter((c) => nextG.cityOwner[c.id] === nextG.sect)
          : [];
        const playerOwnedCount = playerOwnedCities.length;
        const npcSects = currentDb.sects.filter((s) => s.id !== nextG.sect);

        // 我方據點超過 5 個（>=6）時，週邊門派警覺大增，大幅提高對我方據點的進攻機率（上限 82%，不會 100%）
        if (nextG.sect && playerOwnedCount >= 6 && npcSects.length > 0) {
          const playerNonBase = playerOwnedCities.filter((c) => c.type !== 'base');
          const overCount = playerOwnedCount - 5;
          const coalitionChance = Math.min(0.82, 0.58 + (overCount - 1) * 0.06);

          // 找出與我方非總壇據點接壤的敵對門派
          const borderPairs: Array<{ sectId: string; sectName: string; cityId: string; cityName: string }> = [];
          npcSects.forEach((sc) => {
            const scOwned = currentDb.cities.some((c) => nextG.cityOwner[c.id] === sc.id);
            const reachable = playerNonBase.filter(
              (ct) => !scOwned || ct.adj.some((nid) => nextG.cityOwner[nid] === sc.id)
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

          if (borderPairs.length > 0 && Math.random() < coalitionChance) {
            const first = borderPairs[Math.floor(Math.random() * borderPairs.length)];
            planOrders.push({
              attackerSectId: first.sectId,
              attackerName: first.sectName,
              targetCityId: first.cityId,
              targetCityName: first.cityName,
              isPlayerSect: false,
            });

            // 據點達 8 座以上時，有額外 35% 機率出現第二路門派響應夾擊（仍為機率觸發）
            if (playerOwnedCount >= 8 && Math.random() < 0.35) {
              const secondPool = borderPairs.filter(
                (bp) => bp.sectId !== first.sectId && bp.cityId !== first.cityId
              );
              if (secondPool.length > 0) {
                const second = secondPool[Math.floor(Math.random() * secondPool.length)];
                planOrders.push({
                  attackerSectId: second.sectId,
                  attackerName: second.sectName,
                  targetCityId: second.cityId,
                  targetCityName: second.cityName,
                  isPlayerSect: false,
                });
              }
            }
          } else {
            const pickedNpc = npcSects[Math.floor(Math.random() * npcSects.length)];
            planOrderForSect(pickedNpc.id, false);
          }
        } else if (npcSects.length > 0) {
          const pickedNpc = npcSects[Math.floor(Math.random() * npcSects.length)];
          planOrderForSect(pickedNpc.id, false);
        }

        nextG.pendingSiege = {
          executeAtSec: lastSiegeSec + 7200,
          notified: planOrders.length === 0,
          orders: planOrders,
        };
      }

      // 2) 發送攻城前 30 分鐘軍情通報（支援掛機時手機系統通知，可關閉）
      if (nextG.pendingSiege && !nextG.pendingSiege.notified) {
        const minsLeft = Math.max(
          1,
          Math.round((nextG.pendingSiege.executeAtSec - nextG.elapsedSec) / 60)
        );
        const notifyOn = metaRef.current.siegeNotify !== false;
        nextG.pendingSiege = { ...nextG.pendingSiege, notified: true };

        nextG.pendingSiege.orders.forEach((ord) => {
          const targetsPlayerCity =
            !ord.isPlayerSect &&
            Boolean(nextG.sect) &&
            nextG.cityOwner[ord.targetCityId] === nextG.sect;
          if (targetsPlayerCity) {
            const msg = `【邊關預警】${ord.attackerName}已調集大軍，約 ${minsLeft} 分鐘後將進犯我宗駐守的【${ord.targetCityName}】！`;
            pushLog(msg, 'red');
            if (notifyOn) {
              showToast(`預警：${ord.attackerName} ${minsLeft}分後將攻打【${ord.targetCityName}】！`, 'red');
              sendGameNotification('《修仙錄》邊關軍情預警', msg, true);
            }
          } else if (ord.isPlayerSect) {
            const msg = `【出征通報】本宗大軍整裝待發，約 ${minsLeft} 分鐘後將揮師攻打【${ord.targetCityName}】！`;
            pushLog(msg, 'gold');
            if (notifyOn) {
              showToast(`軍情：本宗 ${minsLeft}分後將進攻【${ord.targetCityName}】`, 'gold');
              sendGameNotification('《修仙錄》宗門出征通知', msg, true);
            }
          }
        });
      }

      // 3) 抵達攻城時刻：執行攻城結算與攻守雙方軍力折損
      if (nextG.pendingSiege && nextG.elapsedSec >= nextG.pendingSiege.executeAtSec) {
        // 每 2 小時自然休整補充少許兵員與修復破損城防
        currentDb.sects.forEach((sc) => {
          nextG.sectPop[sc.id] = Math.min(3000, (nextG.sectPop[sc.id] || sc.pop) + 4);
        });
        currentDb.cities.forEach((ct) => {
          const curAdd = nextG.cityDefAdd[ct.id] || 0;
          if (curAdd < 0) {
            nextG.cityDefAdd[ct.id] = Math.min(0, curAdd + Math.max(30, Math.floor(ct.def * 0.1)));
          }
        });

        nextG.pendingSiege.orders.forEach((ord) => {
          const target = currentDb.cities.find((c) => c.id === ord.targetCityId);
          const sectInfo = currentDb.sects.find((s) => s.id === ord.attackerSectId);
          if (!target || !sectInfo || nextG.cityOwner[target.id] === ord.attackerSectId) return;

          const prevOwner = nextG.cityOwner[target.id];
          const prevSect = prevOwner ? currentDb.sects.find((s) => s.id === prevOwner) : null;
          const armyPow = calcArmyPower(currentDb, nextG, ord.attackerSectId);
          const def = Math.max(
            Math.floor(target.def * 0.45),
            target.def + (nextG.cityDefAdd[target.id] || 0)
          );
          const win = armyPow * (0.9 + Math.random() * 0.22) >= def;

          // 攻方兵員消耗
          const attCurPop = nextG.sectPop[ord.attackerSectId] || sectInfo.pop;
          const attLoss = Math.max(
            6,
            Math.min(35, Math.round(attCurPop * (win ? 0.06 : 0.12)))
          );
          nextG.sectPop[ord.attackerSectId] = Math.max(60, attCurPop - attLoss);

          // 守方宗門兵員與城防消耗
          let defPopLoss = 0;
          if (prevOwner) {
            const defCurPop = nextG.sectPop[prevOwner] || prevSect?.pop || 250;
            defPopLoss = Math.max(
              6,
              Math.min(35, Math.round(defCurPop * (win ? 0.12 : 0.07)))
            );
            nextG.sectPop[prevOwner] = Math.max(60, defCurPop - defPopLoss);
          }

          if (win) {
            nextG.cityOwner[target.id] = ord.attackerSectId;
            nextG.cityDefAdd[target.id] = -Math.floor(target.def * 0.2);

            if (ord.isPlayerSect) {
              const contribShare = 35;
              const stoneShare = Math.max(
                35,
                Math.min(Math.floor(rt.stoneSec * 5400), Math.floor(def * 0.12))
              );
              nextG.contrib += contribShare;
              nextG.stone += stoneShare;
              pushLog(
                `【宗門捷報】${sectInfo.name}長老率軍出擊，成功攻佔【${target.name}】（攻方損兵 ${attLoss} 人）！${
                  nextG.sectRank < MIN_SIEGE_COMMAND_RANK
                    ? `你隨軍征戰立功，獲貢獻 +${contribShare}、靈石 +${fmt(stoneShare)}。`
                    : `獲戰功分紅貢獻 +${contribShare}、靈石 +${fmt(stoneShare)}。`
                }`,
                'gold'
              );
            } else if (prevOwner && prevOwner === nextG.sect) {
              pushLog(
                `【邊關告急】${sectInfo.name}攻陷了我宗駐守的【${target.name}】！激戰折損我方守軍 ${defPopLoss} 人。`,
                'red'
              );
            }
          } else {
            const dmgDef = Math.max(40, Math.floor(def * 0.2));
            const nextAdd = (nextG.cityDefAdd[target.id] || 0) - dmgDef;
            nextG.cityDefAdd[target.id] = Math.max(-Math.floor(target.def * 0.55), nextAdd);

            if (ord.isPlayerSect) {
              pushLog(
                `【宗門戰報】${sectInfo.name}進攻【${target.name}】受挫退回，折損弟子 ${attLoss} 人（敵城防亦受創 -${fmt(dmgDef)}）。`,
                'red'
              );
            } else if (prevOwner && prevOwner === nextG.sect) {
              pushLog(
                `【守城捷報】成功擊退${sectInfo.name}對【${target.name}】的進犯！守軍損耗 ${defPopLoss} 人、城防下降 ${fmt(dmgDef)}。`,
                'green'
              );
            }
          }
        });

        nextG.pendingSiege = null;
        nextG.lastAutoSiegeSec = nextG.elapsedSec;
      }

      // Every 7200 seconds (2 hr): Rival Revenge Letters
      if (nextG.elapsedSec > 0 && nextG.elapsedSec % 7200 === 0) {
        if (nextG.rivalList.length > 0 && nextG.inbox.length < 15 && Math.random() < 0.35) {
          const ranks = getAll1000Ranks(currentDb, nextG);
          const myPow = calcPower(currentDb, nextG, st);
          const strongerRivalId = nextG.rivalList.find((rid) => {
            const npc = ranks.find((x) => x.id === rid);
            return npc && npc.pow > myPow;
          });
          if (strongerRivalId) {
            const npc = ranks.find((x) => x.id === strongerRivalId);
            if (npc) {
              nextG.inbox.unshift({
                type: 'rival',
                id: `rival_${now}`,
                title: `昔日敗將雪恥戰書：${npc.name}`,
                text: `${npc.name}（戰力 ${fmt(npc.pow)}）發奮圖強修為已反超於你，特送來雪恥戰書約戰！`,
                optA: '拔劍應戰（勝得豐厚彩頭與貢獻；敗僅 2 分鐘調息吐納 -15%）',
                optB: '高掛免戰牌（移出恩怨錄，但心境受損 5 分鐘吐納 -30%）',
                npcId: npc.id,
                npcName: npc.name,
                npcPow: npc.pow,
                time: nowTimeStr(),
              });
            }
          }
        }
      }

      setG(nextG);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [pushLog, showToast]);

  const mutateGame = useCallback((fn: (draft: GameState, db: GameDB) => boolean | void) => {
    const currentDb = dbRef.current;
    const prev = gameRef.current;
    if (!currentDb || !prev) return;
    const draft: GameState = structuredClone(prev);
    const ok = fn(draft, currentDb);
    if (ok === false) return;
    const nextMeta: MetaState = { ...metaRef.current, ach: { ...metaRef.current.ach } };
    const achChanged = checkAchievements(currentDb, draft, nextMeta, (name, title) => {
      pushLog(`達成大道成就【${name}】！永久稱號：[${title}]`, 'gold');
      showToast(`成就解鎖：${name}`, 'gold');
      triggerHaptic('ascend');
    });
    if (achChanged) setMeta(nextMeta);
    setG(draft);
    saveGame(draft);
  }, [pushLog, showToast]);

  // Computed current stats / rates / power
  const computed = useMemo(() => {
    if (!db || !G) return null;
    const st = calcStats(db, G);
    const rt = calcRates(db, G, st);
    const pow = calcPower(db, G, st);
    return { st, rt, pow };
  }, [db, G, nowMs]);

  // Handlers
  const handleStartNewGame = (playerName: string, root: RootConfig, origin: OriginConfig) => {
    if (!db) return;
    const cleanName = playerName.trim() || '道友';
    const next = newDefaultState(db, root, origin, cleanName);
    applyOriginStarter(next, origin.id);
    setG(next);
    setNeedStart(false);
    setActiveTab('cult');
    setTutorialOpen(true);
    saveGame(next);
    triggerHaptic('ascend');
    pushLog(`道友【${cleanName}】踏入仙途！覺醒【${root.name}】，出身【${origin.name}】。`, 'gold');
    showToast(`${cleanName}，仙途已啟！`, 'gold');
  };

  const handleEquipTitle = (titleId: string | null) => {
    mutateGame((d, currentDb) => {
      d.equippedTitle = titleId || null;
      const displayName = formatPlayerDisplayName(currentDb, d);
      if (titleId) {
        showToast(`已佩戴稱號：${displayName}`, 'gold');
        pushLog(`更換名號為【${displayName}】。`, 'gold');
      } else {
        showToast('已卸下稱號');
      }
      triggerHaptic('tap');
    });
  };

  const handleAttemptBreakthrough = () => {
    mutateGame((d, currentDb) => {
      const req = getReqQi(currentDb, d);
      if (d.qi < req) {
        showToast('靈氣尚未盈滿，無法突破！', 'red');
        return false;
      }
      const st = calcStats(currentDb, d);
      const ch = getBtChance(currentDb, d, st, selBtPill);
      if (selBtPill && (d.pills[selBtPill] || 0) > 0) {
        d.pills[selBtPill] -= 1;
        setSelBtPill('');
      }
      const protActive = useProtect && (d.mats['護道符'] || 0) > 0;
      if (protActive) {
        d.mats['護道符'] -= 1;
        setUseProtect(false);
      }

      if (Math.random() <= ch) {
        d.qi -= req;
        if (d.lv < 10) {
          d.lv += 1;
          pushLog(`突破成功！晉升至【${currentDb.realms[d.r].name}${d.lv}層】！`, 'gold');
          showToast(`突破成功！${currentDb.realms[d.r].name}${d.lv}層`, 'gold');
          triggerHaptic('success');
        } else if (d.r < currentDb.realms.length - 1) {
          d.r += 1;
          d.lv = 1;
          const nextRm = currentDb.realms[d.r];
          d.basePow = nextRm.basePow;
          d.maxAge = Math.max(d.maxAge, Math.floor(nextRm.age * (1 + st.ageBonus)));
          pushLog(`渡劫飛昇大境界！踏入【${nextRm.name}初期】！`, 'gold');
          showToast(`大境界突破！踏入【${nextRm.name}】`, 'gold');
          triggerHaptic('ascend');
        } else {
          d.basePow = Math.floor(d.basePow * 1.15);
          pushLog('真仙圓滿再淬道果，基礎戰力大幅暴漲！', 'gold');
          triggerHaptic('ascend');
        }
      } else {
        d.stats.failBt += 1;
        const lossRate = protActive ? 0.1 : Math.max(0.05, 0.25 - st.failReduce);
        d.qi = Math.max(0, Math.floor(d.qi * (1 - lossRate)));
        if (!protActive && Math.random() < Math.max(0.1, 0.45 - st.failReduce)) {
          const demonMs = getDemonDurationMs(300000, d.blds.bld_07 || 0);
          d.demonEnd = Date.now() + demonMs;
          pushLog(`突破失敗！不幸走火入魔，未來 ${fmtTime(Math.round(demonMs / 1000))} 吐納減半！`, 'red');
          showToast('突破失敗 · 走火入魔！', 'red');
        } else {
          pushLog(`突破失敗，損耗 ${Math.round(lossRate * 100)}% 靈氣。`, 'red');
          showToast('衝境受阻，再接再厲', 'red');
        }
        triggerHaptic('danger');
      }
    });
  };

  const handleForgeSlot = (slot: 'weapon' | 'armor' | 'relic') => {
    mutateGame((d, currentDb) => {
      const eqId = d.eq[slot];
      const eq = currentDb.equipments.find((e) => e.id === eqId);
      if (!eq) return false;
      const flv = getEqForgeLevel(d, eq.id);
      const cost = getForgeStoneCost(eq, flv, d.blds.bld_05 || 0);
      if (flv >= 20 || d.stone < cost) return false;
      d.stone -= cost;
      d.eqForge = { ...(d.eqForge || {}), [eq.id]: flv + 1 };
      d.stats.forge += 1;
      pushLog(`煉器成功！【${eq.name}】強化至 +${flv + 1}（消耗 ${fmt(cost)} 靈石）！`, 'green');
      triggerHaptic('success');
    });
  };

  const handleEquipOrBuy = (eqId: string) => {
    mutateGame((d, currentDb) => {
      const eq = currentDb.equipments.find((e) => e.id === eqId);
      if (!eq) return false;
      if (!d.ownedEq.includes(eqId)) {
        if (d.stone < eq.price) return false;
        d.stone -= eq.price;
        d.ownedEq.push(eqId);
        pushLog(`於坊市購得神兵【${eq.name}】並裝備！`, 'gold');
      } else {
        pushLog(`已換裝【${eq.name}】。`);
      }
      d.eq[eq.slot] = eq.id;
    });
  };

  const handleUpgradeSkill = (skillId: string) => {
    mutateGame((d, currentDb) => {
      const sk = currentDb.skills.find((s) => s.id === skillId);
      if (!sk) return false;
      const lv = d.skills[skillId] || 0;
      const maxCap = Math.min(sk.max, (d.r - sk.r + 1) * sk.perR);
      if (lv >= maxCap) return false;
      if (sk.reqId && (d.skills[sk.reqId] || 0) < sk.reqLv) return false;
      const discount = Math.min(0.4, (d.blds.bld_07 || 0) * 0.01);
      const cost = Math.floor(sk.cost * Math.pow(sk.mult, lv) * (1 - discount));
      if (d.stone < cost) return false;
      d.stone -= cost;
      d.skills[skillId] = lv + 1;
      if (lv === 0) {
        if (sk.type === 'active' && !d.activeSkill) d.activeSkill = sk.id;
        if (sk.type === 'passive' && d.passiveSkills.length < 2) d.passiveSkills.push(sk.id);
      }
      pushLog(`參悟功法【${sk.name}】至 Lv.${lv + 1}！`, 'green');
      triggerHaptic('success');
    });
  };

  const handleToggleSkillSlot = (skillId: string) => {
    mutateGame((d, currentDb) => {
      const sk = currentDb.skills.find((s) => s.id === skillId);
      if (!sk) return false;
      if (sk.type === 'active') {
        d.activeSkill = d.activeSkill === skillId ? null : skillId;
      } else {
        if (d.passiveSkills.includes(skillId)) {
          d.passiveSkills = d.passiveSkills.filter((id) => id !== skillId);
        } else {
          if (d.passiveSkills.length >= 2) d.passiveSkills.shift();
          d.passiveSkills.push(skillId);
        }
      }
    });
  };

  const handleUpgradeBuilding = (bldId: string) => {
    mutateGame((d, currentDb) => {
      const b = currentDb.buildings.find((x) => x.id === bldId);
      if (!b) return false;
      const lv = d.blds[bldId] || 0;
      const maxCap = Math.min(b.max, (d.r - b.r + 1) * b.perR);
      const cost = Math.floor(b.cost * Math.pow(b.mult, lv));
      if (lv >= maxCap || d.stone < cost) return false;
      d.stone -= cost;
      d.blds[bldId] = lv + 1;
      pushLog(`擴建【${b.name}】至 Lv.${lv + 1}！`, 'green');
      triggerHaptic('success');
    });
  };

  const handlePlantPlot = (plotIdx: number, seedId: string) => {
    mutateGame((d, currentDb) => {
      const sd = currentDb.seeds.find((s) => s.id === seedId);
      if (!sd) return false;
      if ((d.mats[seedId] || 0) > 0) {
        d.mats[seedId] -= 1;
      } else if (d.stone >= sd.cost) {
        d.stone -= sd.cost;
      } else {
        return false;
      }
      while (d.farmPlots.length <= plotIdx) d.farmPlots.push({ seed: null, end: 0 });
      d.farmPlots[plotIdx] = { seed: seedId, end: Date.now() + sd.sec * 1000 };
    });
  };

  const handleHarvestPlot = (plotIdx: number) => {
    mutateGame((d, currentDb) => {
      const p = d.farmPlots[plotIdx];
      if (!p || !p.seed || Date.now() < p.end) return false;
      const sd = currentDb.seeds.find((s) => s.id === p.seed);
      const st = calcStats(currentDb, d);
      const qty = Math.floor((sd?.herb || 15) * (1 + st.herbBonus));
      d.herb += qty;
      if (sd && sd.mat !== '無') {
        d.mats[sd.mat] = (d.mats[sd.mat] || 0) + 1;
      }
      d.stats.harvest += 1;
      d.farmPlots[plotIdx] = { seed: null, end: 0 };
      pushLog(`採收靈田：獲得 ${qty} 靈草${sd && sd.mat !== '無' ? ` + 1 ${sd.mat}` : ''}！`, 'green');
      triggerHaptic('success');
    });
  };

  const handleQueuePill = (pillId: string, count: number) => {
    mutateGame((d, currentDb) => {
      const p = currentDb.pills.find((x) => x.id === pillId);
      if (!p) return false;
      const bLv = d.blds.bld_04 || 0;
      if (bLv < p.bldLv) return false;
      const maxQ = getMaxAlchemyQueue(bLv);
      const reqs = parseMatReq(p.matRaw);
      let queued = 0;
      for (let i = 0; i < count; i++) {
        if (d.alchemyQueue.length >= maxQ) break;
        if (d.herb < p.herb || d.stone < p.stone) break;
        if (!reqs.every((rq) => (d.mats[rq.name] || 0) >= rq.count)) break;
        d.herb -= p.herb;
        d.stone -= p.stone;
        reqs.forEach((rq) => {
          d.mats[rq.name] -= rq.count;
        });
        const lastEnd =
          d.alchemyQueue.length > 0 ? d.alchemyQueue[d.alchemyQueue.length - 1].end : Date.now();
        d.alchemyQueue.push({ id: p.id, end: Math.max(Date.now(), lastEnd) + p.sec * 1000 });
        queued++;
      }
      if (queued === 0) return false;
      pushLog(`已將 ${queued} 爐【${p.name}】加入地火丹爐排程。`);
      showToast(`已排入 ${queued} 爐【${p.name}】`, 'gold');
      triggerHaptic('tap');
    });
  };

  const handleUsePill = (pillId: string) => {
    mutateGame((d, currentDb) => {
      const p = currentDb.pills.find((x) => x.id === pillId);
      if (!p || (d.pills[pillId] || 0) <= 0) return false;
      if (p.eff === 'clearDemon') {
        if (Date.now() >= d.demonEnd) {
          showToast('道友道心澄明，未受心魔困擾！');
          return false;
        }
        d.demonEnd = 0;
        d.pills[pillId] -= 1;
        pushLog(`服下【${p.name}】，心魔盡消！`, 'green');
        triggerHaptic('success');
        return true;
      }
      if (p.eff === 'basePow') {
        const key = `${d.r}_${p.id}`;
        const used = d.pillUsedR[key] || 0;
        if (p.capPerRealm > 0 && used >= p.capPerRealm) {
          showToast(`本境界已服滿 ${p.capPerRealm} 顆${p.name}！`, 'red');
          return false;
        }
        d.pillUsedR[key] = used + 1;
        d.basePow += p.val;
        d.pills[pillId] -= 1;
        pushLog(`服下【${p.name}】，基礎戰力永久 +${fmt(p.val)}！`, 'gold');
        triggerHaptic('success');
        return true;
      }
      if (p.eff === 'ageBonus') {
        const used = d.pillUsedLife[p.id] || 0;
        if (p.capLife > 0 && used >= p.capLife) {
          showToast(`此生已服滿 ${p.capLife} 顆${p.name}！`, 'red');
          return false;
        }
        d.pillUsedLife[p.id] = used + 1;
        d.maxAge += p.val;
        d.pills[pillId] -= 1;
        pushLog(`服下【${p.name}】，壽元上限永久 +${p.val} 歲！`, 'gold');
        triggerHaptic('success');
        return true;
      }
      return false;
    });
  };

  const handleTamePet = (petId: string) => {
    mutateGame((d, currentDb) => {
      const p = currentDb.pets.find((x) => x.id === petId);
      if (!p || (d.pets[petId] || 0) > 0 || d.stone < p.cost) return false;
      d.stone -= p.cost;
      d.pets[petId] = 1;
      if (!d.activePet) d.activePet = petId;
      pushLog(`馴服靈寵【${p.name}】！`, 'gold');
      triggerHaptic('success');
    });
  };

  const handleFeedPet = (petId: string) => {
    mutateGame((d, currentDb) => {
      const p = currentDb.pets.find((x) => x.id === petId);
      if (!p) return false;
      const lv = d.pets[petId] || 0;
      const maxCap = Math.min(p.max, (d.r - p.r + 1) * p.perR);
      if (lv <= 0 || lv >= maxCap) return false;
      const fCost = Math.floor(p.feed * Math.pow(p.fMult, lv));
      const petExpPills = d.mats['mat_pet_exp'] || 0;
      if (petExpPills > 0 && fCost <= 1800) {
        d.mats['mat_pet_exp'] = petExpPills - 1;
        pushLog(`使用靈獸精元丹餵養【${p.name}】至 Lv.${lv + 1}！`, 'green');
      } else {
        const discount = petExpPills > 0 ? 1800 : 0;
        const needStone = Math.max(0, fCost - discount);
        if (d.stone < needStone) return false;
        if (petExpPills > 0) d.mats['mat_pet_exp'] = petExpPills - 1;
        d.stone -= needStone;
        pushLog(`餵養【${p.name}】進階至 Lv.${lv + 1}！`, 'green');
      }
      d.pets[petId] = lv + 1;
      triggerHaptic('success');
    });
  };

  const handleWooPartner = (ptId: string) => {
    mutateGame((d, currentDb) => {
      const pt = currentDb.partners.find((x) => x.id === ptId);
      if (!pt || (d.partners[ptId] || 0) > 0 || d.stone < pt.cost) return false;
      d.stone -= pt.cost;
      d.partners[ptId] = 10;
      if (!d.mainPartner) d.mainPartner = ptId;
      pushLog(`與道侶【${pt.name}】喜結連理！`, 'gold');
      triggerHaptic('ascend');
    });
  };

  const handleGiftPartner = (ptId: string, method: 'favorite' | 'jade' | 'stone' = 'stone') => {
    mutateGame((d, currentDb) => {
      const pt = currentDb.partners.find((x) => x.id === ptId);
      if (!pt) return false;
      const curAff = d.partners[ptId] || 0;
      if (curAff <= 0) return false;
      if (curAff >= MAX_PARTNER_AFFINITY) {
        showToast(`【${pt.name}】好感度已達上限（${MAX_PARTNER_AFFINITY}），無需再贈禮！`, 'gold');
        return false;
      }
      const now = Date.now();
      const cdEnd = d.partnerGiftCd?.[ptId] || 0;
      if (now < cdEnd) {
        const left = Math.max(1, Math.ceil((cdEnd - now) / 1000));
        showToast(`【${pt.name}】贈禮冷卻中，尚餘 ${fmtTime(left)}`, 'red');
        return false;
      }

      if (method === 'favorite') {
        const fav = resolvePartnerFavoriteGift(currentDb, d, pt.gift);
        if (fav.owned < fav.costQty) {
          showToast(`偏好禮物【${fav.label}】不足（需 ${fav.costQty}${fav.unit}）`, 'red');
          return false;
        }
        if (fav.kind === 'herb') {
          d.herb -= fav.costQty;
        } else if (fav.kind === 'pill') {
          d.pills[fav.key] = Math.max(0, (d.pills[fav.key] || 0) - fav.costQty);
        } else {
          d.mats[fav.key] = Math.max(0, (d.mats[fav.key] || 0) - fav.costQty);
        }
        const nextAff = Math.min(MAX_PARTNER_AFFINITY, curAff + fav.gain);
        const actualGain = nextAff - curAff;
        const maxTag = nextAff >= MAX_PARTNER_AFFINITY ? '（已達上限）' : '';
        d.partners[ptId] = nextAff;
        pushLog(
          `投其所好！贈與【${pt.name}】偏好珍品【${fav.label}】×${fav.costQty}，好感大增 +${actualGain}${maxTag}！`,
          'gold'
        );
        showToast(`【${pt.name}】欣喜收下【${fav.label}】，好感 +${actualGain}${maxTag}！`, 'gold');
      } else if (method === 'jade') {
        if ((d.mats['sh_gift'] || 0) <= 0) {
          showToast('尚未持有姻緣同心玉佩（可於坊市購得）', 'red');
          return false;
        }
        d.mats['sh_gift'] -= 1;
        const nextAff = Math.min(MAX_PARTNER_AFFINITY, curAff + 50);
        const actualGain = nextAff - curAff;
        const maxTag = nextAff >= MAX_PARTNER_AFFINITY ? '（已達上限）' : '';
        d.partners[ptId] = nextAff;
        pushLog(`贈與【${pt.name}】姻緣同心玉佩，好感 +${actualGain}${maxTag}！`, 'gold');
        showToast(`贈與【${pt.name}】同心玉佩，好感 +${actualGain}${maxTag}！`, 'gold');
      } else {
        if (d.stone < 200) {
          showToast('靈石不足（需 200 靈石）', 'red');
          return false;
        }
        d.stone -= 200;
        const nextAff = Math.min(MAX_PARTNER_AFFINITY, curAff + 10);
        const actualGain = nextAff - curAff;
        const maxTag = nextAff >= MAX_PARTNER_AFFINITY ? '（已達上限）' : '';
        d.partners[ptId] = nextAff;
        pushLog(`贈與【${pt.name}】修煉禮品，好感 +${actualGain}${maxTag}！`, 'green');
        showToast(`贈與【${pt.name}】靈石禮品，好感 +${actualGain}${maxTag}`, 'green');
      }

      d.partnerGiftCd = { ...(d.partnerGiftCd || {}), [ptId]: now + 300000 };
      triggerHaptic('success');
    });
  };

  const handleSetMainPartner = (ptId: string) => {
    const curG = gameRef.current;
    const curDb = dbRef.current;
    if (!curG || !curDb) return;
    if (curG.mainPartner === ptId) return;
    const newPt = curDb.partners.find((x) => x.id === ptId);
    if (!newPt) return;

    const oldPt = curG.mainPartner
      ? curDb.partners.find((x) => x.id === curG.mainPartner)
      : null;

    if (!oldPt) {
      setConfirmState({
        title: `確認冊封【${newPt.name}】為本命道侶？`,
        message: `冊封本命道侶後，【${newPt.name}】的常駐光環將翻倍並可開啟雙修。日後若執意更換本命道侶，將會受到道心反噬與好感重創懲罰。`,
        confirmLabel: '冊封本命',
        onConfirm: () => {
          mutateGame((d) => {
            d.mainPartner = ptId;
            pushLog(`已與【${newPt.name}】結下本命仙緣！`, 'gold');
            triggerHaptic('ascend');
          });
        },
      });
      return;
    }

    const oldAff = curG.partners[oldPt.id] || 10;
    const affDrop = Math.min(oldAff - 1, Math.max(25, Math.floor(oldAff * 0.5)));
    const nextOldAff = Math.max(1, oldAff - affDrop);
    const qiLoss = Math.floor(curG.qi * 0.05);

    setConfirmState({
      title: `確認更改本命道侶？`,
      message: `將本命道侶由【${oldPt.name}】更改為【${newPt.name}】將觸發以下懲罰：\n1. 原道侶【${oldPt.name}】好感度大幅下降 ${affDrop} 點（${oldAff} → ${nextOldAff}）\n2. 道心震盪損耗 5% 修為靈氣（-${fmt(qiLoss)}）\n3. 若正在雙修將立即中斷，並進入 10 分鐘雙修調息冷卻。`,
      confirmLabel: '承受懲罰並更換',
      danger: true,
      onConfirm: () => {
        mutateGame((d) => {
          if (d.mainPartner && d.mainPartner !== ptId) {
            const curOldAff = d.partners[d.mainPartner] || 10;
            const drop = Math.min(curOldAff - 1, Math.max(25, Math.floor(curOldAff * 0.5)));
            d.partners[d.mainPartner] = Math.max(1, curOldAff - drop);
          }
          d.qi = Math.max(0, Math.floor(d.qi * 0.95));
          d.dualEnd = 0;
          d.dualIsAuto = false;
          d.dualCdEnd = Math.max(d.dualCdEnd, Date.now() + 600000);
          d.mainPartner = ptId;
          pushLog(
            `改封【${newPt.name}】為本命道侶，負了舊約遭反噬：【${oldPt.name}】好感大減、靈氣損耗 5% 並進入 10 分鐘雙修冷卻！`,
            'red'
          );
          triggerHaptic('danger');
        });
      },
    });
  };

  const handleStartDualCult = () => {
    mutateGame((d, currentDb) => {
      if (!d.mainPartner || Date.now() < d.dualCdEnd) return false;
      const pt = currentDb.partners.find((x) => x.id === d.mainPartner);
      if (!pt) return false;
      const now = Date.now();
      const effCd = getDualCdSec(pt.cd, d.blds.bld_08 || 0);
      d.dualEnd = now + pt.dur * 1000;
      d.dualCdEnd = now + effCd * 1000;
      d.dualIsAuto = false;
      pushLog(`與本命道侶【${pt.name}】展開手動雙修（滿額 100% 收益），戰力與吐納大幅提升！`, 'gold');
      triggerHaptic('success');
    });
  };

  const handleToggleAutoDual = () => {
    mutateGame((d, currentDb) => {
      if (!d.mainPartner) {
        showToast('請先冊封一位本命道侶！', 'red');
        return false;
      }
      const nextOn = !d.autoDual;
      d.autoDual = nextOn;
      const pct = Math.round(AUTO_DUAL_EFFICIENCY * 100);
      if (nextOn) {
        const now = Date.now();
        if (now >= d.dualCdEnd) {
          const mp = currentDb.partners.find((x) => x.id === d.mainPartner);
          if (mp) {
            const effCd = getDualCdSec(mp.cd, d.blds.bld_08 || 0);
            d.dualEnd = now + mp.dur * 1000;
            d.dualCdEnd = now + effCd * 1000;
            d.dualIsAuto = true;
          }
        }
        showToast(`已開啟全自動雙修（掛機收益為手動的 ${pct}%）`, 'gold');
        pushLog(`已開啟本命道侶全自動雙修（收益為手動的 ${pct}%）。`, 'green');
      } else {
        showToast('已關閉全自動雙修（手動雙修享 100% 收益）');
        pushLog('已關閉全自動雙修。');
      }
      triggerHaptic('tap');
    });
  };

  const handleJoinSect = (sectId: string) => {
    mutateGame((d, currentDb) => {
      const sc = currentDb.sects.find((x) => x.id === sectId);
      if (!sc) return false;
      d.sect = sectId;
      d.sectRank = 0;
      pushLog(`正式拜入【${sc.name}】門下！`, 'gold');
      triggerHaptic('success');
    });
  };

  const handlePromoteSect = () => {
    mutateGame((d, currentDb) => {
      const nextRank = currentDb.sectRanks[d.sectRank + 1];
      if (!nextRank || d.r < nextRank.r || d.contrib < nextRank.cost) return false;
      const sectName = currentDb.sects.find((s) => s.id === d.sect)?.name || '本宗';
      const st = calcStats(currentDb, d);
      const myPow = calcPower(currentDb, d, st);

      if (nextRank.guard > 0) {
        const activeSkillName = d.activeSkill
          ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
          : undefined;
        const petName = d.activePet
          ? currentDb.pets.find((p) => p.id === d.activePet)?.name
          : undefined;
        const guardTitle =
          d.sectRank + 1 <= 2
            ? '外門考核執事'
            : d.sectRank + 1 <= 4
              ? '護山劍陣守衛'
              : d.sectRank + 1 <= 6
                ? '真傳守擂師兄'
                : '護宗長老法相';
        const res = simulateBattleReplay({
          title: `宗門晉升考核 · ${nextRank.name}`,
          subtitle: `${sectName} · 職位試煉戰`,
          arenaTheme: 'sect',
          playerName: formatPlayerDisplayName(currentDb, d),
          playerTitle: currentDb.realms[d.r]?.name,
          activeSkillName,
          petName,
          myPow,
          st,
          enemies: [
            {
              name: guardTitle,
              title: `${nextRank.name}守關者`,
              power: nextRank.guard,
              isBoss: true,
              spriteKind: 'guard',
              skillPool: ['門規試煉劍', '鎮嶽掌印', '考核雷法'],
            },
          ],
        });

        const rewards: BattleRewardItem[] = [];
        if (res.win) {
          d.contrib -= nextRank.cost;
          d.sectRank += 1;
          rewards.push({ label: '晉升職位', value: nextRank.name, tone: 'gold' });
          rewards.push({ label: '消耗貢獻', value: `-${fmt(nextRank.cost)}`, tone: 'neutral' });
          rewards.push({ label: '每日任務上限', value: `${nextRank.dailyMax} 次`, tone: 'green' });
          pushLog(`戰勝守關考官！晉升為【${nextRank.name}】！`, 'gold');
        } else {
          rewards.push({ label: '門派貢獻', value: '考核失利未扣除', tone: 'neutral' });
          pushLog(`挑戰【${nextRank.name}】晉升考核失敗，請提升戰力後再試！`, 'red');
        }

        setActiveBattle({
          ...res,
          id: `battle_${battleSeqRef.current++}`,
          outcomeTitle: res.win
            ? `考核通過！榮升【${nextRank.name}】`
            : `【${nextRank.name}】考核失利`,
          outcomeSummary: res.win
            ? `道友力克${guardTitle}，正式受封為${sectName}【${nextRank.name}】！`
            : `${guardTitle}（守關戰力 ${fmt(nextRank.guard)}）實力強勁，待修為與裝備精進後再戰。`,
          rewards,
        });
        return true;
      }

      d.contrib -= nextRank.cost;
      d.sectRank += 1;
      pushLog(`通過宗門考核！晉升為【${nextRank.name}】！`, 'gold');
      triggerHaptic('ascend');
    });
  };

  const handleBetraySect = () => {
    setConfirmState({
      title: '確認叛離宗門？',
      message: '叛離宗門將清空現有職位與門派貢獻，並累計 1 次叛門紀錄，確定執行？',
      confirmLabel: '決意叛離',
      danger: true,
      onConfirm: () => {
        mutateGame((d) => {
          d.sect = null;
          d.sectRank = 0;
          d.contrib = 0;
          if (d.equippedTitle === 'role_sect_rank') d.equippedTitle = null;
          d.stats.betray += 1;
          pushLog('你已叛離原有宗門，成為江湖散修！', 'red');
          triggerHaptic('danger');
        });
      },
    });
  };

  const handleRunSectTask = (taskId: string) => {
    mutateGame((d, currentDb) => {
      const t = currentDb.sectTasks.find((x) => x.id === taskId);
      const rk = currentDb.sectRanks[d.sectRank] || currentDb.sectRanks[0];
      if (!t || !d.sect || d.r < t.r || d.sectRank < t.reqRank) return false;
      if (d.dailyTasksUsed >= (rk?.dailyMax || 3)) return false;
      const used = d.taskCounts[taskId] || 0;
      if (used >= t.lim) return false;
      const st = calcStats(currentDb, d);
      const gainC = Math.floor(t.c * (1 + st.sectBonus));
      const gainS = Math.floor(t.s * (1 + st.stoneBonus));
      d.contrib += gainC;
      d.stone += gainS;
      d.dailyTasksUsed += 1;
      d.taskCounts[taskId] = used + 1;
      d.stats.taskDone += 1;
      pushLog(`完成宗門任務【${t.name}】，貢獻 +${gainC}、靈石 +${fmt(gainS)}。`, 'green');
      triggerHaptic('success');
    });
  };

  const handleRunTourney = (tourneyId: string) => {
    mutateGame((d, currentDb) => {
      const tr = currentDb.tourneys.find((x) => x.id === tourneyId);
      if (!tr || !d.sect || d.r < tr.r || d.sectRank < tr.reqRank) return false;
      if (Date.now() < (d.tourneyCd[tourneyId] || 0)) return false;
      const st = calcStats(currentDb, d);
      const myPow = calcPower(currentDb, d, st);
      const activeSkillName = d.activeSkill
        ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
        : undefined;
      const petName = d.activePet
        ? currentDb.pets.find((p) => p.id === d.activePet)?.name
        : undefined;
      const res = simulateBattleReplay({
        title: `宗門歷練 · ${tr.name}`,
        subtitle: '三關車輪戰',
        arenaTheme: 'sect',
        playerName: formatPlayerDisplayName(currentDb, d),
        playerTitle: currentDb.realms[d.r]?.name,
        activeSkillName,
        petName,
        myPow,
        st,
        enemies: [
          { name: '門內初試弟子', title: '第一關', power: Math.max(10, Math.floor(tr.pow * 0.28)), spriteKind: 'npc', skillPool: ['靈劍初試', '護身劍氣'] },
          { name: '內門精英修士', title: '第二關', power: Math.max(12, Math.floor(tr.pow * 0.38)), spriteKind: 'npc', skillPool: ['流雲劍陣', '破空突刺'] },
          { name: '擂台守關強敵', title: '決戰首領', power: Math.max(15, Math.floor(tr.pow * 0.56)), isBoss: true, spriteKind: 'boss', skillPool: ['鎮宗殺招', '天罡斬'] },
        ],
      });

      d.tourneyCd[tourneyId] = Date.now() + tr.cd * 1000;
      const rewards: BattleRewardItem[] = [];
      if (res.win) {
        d.contrib += tr.c;
        d.stone += tr.s;
        d.stats.winMulti += 1;
        rewards.push({ label: '門派貢獻', value: `+${tr.c}`, tone: 'gold' });
        rewards.push({ label: '靈石獎勵', value: `+${fmt(tr.s)}`, tone: 'gold' });
        pushLog(`過關斬將奪得【${tr.name}】榜首！貢獻 +${tr.c}、靈石 +${fmt(tr.s)}！`, 'gold');
      } else {
        const consC = Math.floor(tr.c * 0.25);
        d.contrib += consC;
        rewards.push({ label: '鼓勵貢獻', value: `+${consC}`, tone: 'green' });
        pushLog(`惜敗於【${tr.name}】決戰，獲鼓勵貢獻 +${consC}。`, 'red');
      }

      setActiveBattle({
        ...res,
        id: `battle_${battleSeqRef.current++}`,
        outcomeTitle: res.win ? `${tr.name} · 奪魁勝出` : `${tr.name} · 惜敗收場`,
        outcomeSummary: res.win
          ? '道友連破三關強敵，技壓群雄奪得榜首！'
          : '雖未竟全功，但實戰歷練仍有所獲，整裝再戰即可登頂。',
        rewards,
      });
    });
  };

  const handleAskMentor = (npcId: string, npcName: string, isChief: boolean) => {
    mutateGame((d, currentDb) => {
      const st = calcStats(currentDb, d);
      const rt = calcRates(currentDb, d, st);
      if (!isChief) {
        if ((d.stats.mentorDailyUsed || 0) >= 1) return false;
        d.stats.mentorDailyUsed = 1;
        const qiGain = Math.max(500, Math.floor(rt.qiSec * 900));
        d.qi += qiGain;
        d.contrib += 30;
        pushLog(`向同門前輩【${npcName}】躬身請教，獲靈氣 +${fmt(qiGain)}、貢獻 +30！`, 'green');
        triggerHaptic('success');
      } else {
        const npc = getAll1000Ranks(currentDb, d).find((x) => x.id === npcId);
        const enemyPow = npc?.pow || 1000;
        const myPow = calcPower(currentDb, d, st);
        const activeSkillName = d.activeSkill
          ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
          : undefined;
        const petName = d.activePet
          ? currentDb.pets.find((p) => p.id === d.activePet)?.name
          : undefined;
        const res = simulateBattleReplay({
          title: `挑戰本派首席 · ${npcName}`,
          subtitle: '首席爭奪戰',
          arenaTheme: 'sect',
          playerName: formatPlayerDisplayName(currentDb, d),
          playerTitle: currentDb.realms[d.r]?.name,
          activeSkillName,
          petName,
          myPow,
          st,
          enemies: [
            { name: npcName, title: '本派首席', power: enemyPow, isBoss: true, spriteKind: 'npc', skillPool: ['首席秘傳', '凌雲劍訣', '護宗法印'] },
          ],
        });

        const rewards: BattleRewardItem[] = [];
        if (res.win) {
          d.tempBuffs = d.tempBuffs || {};
          d.tempBuffs.allStatEnd = Date.now() + 86400000;
          d.tempBuffs.allStatBonus = 0.05;
          d.contrib += 100;
          rewards.push({ label: '首席光環', value: '24時全戰力 +5%', tone: 'gold' });
          rewards.push({ label: '門派貢獻', value: '+100', tone: 'green' });
          pushLog(`擊敗本派首席【${npcName}】！獲「本派第一天驕」光環(24時全戰力+5%)！`, 'gold');
        } else {
          pushLog(`挑戰本派首席【${npcName}】惜敗，請再接再厲！`, 'red');
        }

        setActiveBattle({
          ...res,
          id: `battle_${battleSeqRef.current++}`,
          outcomeTitle: res.win ? '技壓首席 · 榮登天驕' : '首席深不可測 · 惜敗退場',
          outcomeSummary: res.win
            ? `你成功擊敗【${npcName}】，獲得「本派第一天驕」光環加持！`
            : `【${npcName}】根基渾厚，待修為精進後再來領教。`,
          rewards,
        });
      }
    });
  };

  const handleAttackCity = (cityId: string) => {
    mutateGame((d, currentDb) => {
      const city = currentDb.cities.find((c) => c.id === cityId);
      if (!city || !d.sect) return false;
      if (d.sectRank < MIN_SIEGE_COMMAND_RANK) {
        const reqRank = currentDb.sectRanks[MIN_SIEGE_COMMAND_RANK]?.name || '內門執事';
        showToast(`需晉升至【${reqRank}】以上方可親自帶隊攻城！`, 'red');
        return false;
      }
      const sectName = currentDb.sects.find((s) => s.id === d.sect)?.name || '本宗';
      const myArmy = calcArmyPower(currentDb, d, d.sect);
      const def = city.def + (d.cityDefAdd[cityId] || 0);
      const st = calcStats(currentDb, d);
      const res = simulateBattleReplay({
        title: `九州攻城戰 · ${city.name}`,
        subtitle: `${sectName}遠征軍 vs ${city.name}守軍`,
        arenaTheme: 'city',
        playerName: `${sectName}征伐軍`,
        playerSpriteKind: 'sect_army',
        myPow: myArmy,
        st,
        enemies: [
          {
            name: `${city.name}守軍`,
            title: city.type === 'royal' ? '朝廷重鎮' : '城池守備',
            power: def,
            isBoss: city.type === 'royal',
            spriteKind: 'garrison',
            skillPool: ['護城箭雨', '玄鐵城防', '守軍反撲'],
          },
        ],
      });

      const rewards: BattleRewardItem[] = [];
      const prevOwner = d.cityOwner[cityId];
      const attSectInfo = currentDb.sects.find((s) => s.id === d.sect);
      const attPop = d.sectPop[d.sect] || attSectInfo?.pop || 250;
      const attLoss = Math.max(8, Math.min(45, Math.round(attPop * (res.win ? 0.08 : 0.15))));
      d.sectPop[d.sect] = Math.max(60, attPop - attLoss);

      let defPopLoss = 0;
      if (prevOwner) {
        const defSectInfo = currentDb.sects.find((s) => s.id === prevOwner);
        const defPop = d.sectPop[prevOwner] || defSectInfo?.pop || 250;
        defPopLoss = Math.max(8, Math.min(45, Math.round(defPop * (res.win ? 0.14 : 0.08))));
        d.sectPop[prevOwner] = Math.max(60, defPop - defPopLoss);
      }

      if (res.win) {
        d.cityOwner[cityId] = d.sect;
        d.cityDefAdd[cityId] = -Math.floor(city.def * 0.2);
        const rtCity = calcRates(currentDb, d, st);
        const captureStone = Math.max(
          60,
          Math.min(Math.floor(rtCity.stoneSec * 7200), Math.floor(def * 0.25))
        );
        d.stone += captureStone;
        rewards.push({ label: '攻佔領地', value: city.name, tone: 'gold' });
        rewards.push({ label: '戰利品靈石', value: `+${fmt(captureStone)}`, tone: 'gold' });
        rewards.push({ label: '我方軍力損耗', value: `-${attLoss} 人`, tone: 'red' });
        rewards.push({
          label: '守軍戰損',
          value: prevOwner ? `-${defPopLoss} 人（城防折損 20%）` : '城防折損 20%',
          tone: 'neutral',
        });
        pushLog(
          `大捷！成功攻佔【${city.name}】，奪得 ${fmt(captureStone)} 靈石（雙方激戰我方損兵 ${attLoss} 人）！`,
          'gold'
        );
      } else {
        const dmgDef = Math.max(40, Math.floor(def * 0.2));
        const nextAdd = (d.cityDefAdd[cityId] || 0) - dmgDef;
        d.cityDefAdd[cityId] = Math.max(-Math.floor(city.def * 0.55), nextAdd);
        rewards.push({ label: '我方軍力損耗', value: `-${attLoss} 人`, tone: 'red' });
        rewards.push({
          label: '敵方守軍消耗',
          value: prevOwner ? `-${defPopLoss} 人 · 城防 -${fmt(dmgDef)}` : `城防 -${fmt(dmgDef)}`,
          tone: 'green',
        });
        pushLog(
          `攻打【${city.name}】受挫，我宗損失 ${attLoss} 名兵員，守軍城防亦折損 ${fmt(dmgDef)}。`,
          'red'
        );
      }

      setActiveBattle({
        ...res,
        id: `battle_${battleSeqRef.current++}`,
        outcomeTitle: res.win ? `大捷！攻克【${city.name}】` : `攻打【${city.name}】受挫`,
        outcomeSummary: res.win
          ? `${sectName}大旗已插上城頭，雙方皆付出血戰代價（我方折損 ${attLoss} 人），全宗享此城靈脈光環！`
          : `城防堅固難以強攻（我方折損 ${attLoss} 人、守軍城防亦遭消耗），待重整軍勢再行攻克。`,
        rewards,
      });
    });
  };

  const handleFortifyCity = (cityId: string) => {
    mutateGame((d, currentDb) => {
      const city = currentDb.cities.find((c) => c.id === cityId);
      if (!city) return false;
      const cost = getFortifyCost(city.def, d.cityDefAdd[cityId] || 0);
      if (d.stone < cost) {
        showToast(`靈石不足，加固需 ${fmt(cost)} 靈石`, 'red');
        return false;
      }
      d.stone -= cost;
      d.cityDefAdd[cityId] = (d.cityDefAdd[cityId] || 0) + 100;
      d.contrib += 20;
      pushLog(`鞏固【${city.name}】城防，消耗 ${fmt(cost)} 靈石，守軍戰力 +100、貢獻 +20！`, 'green');
      triggerHaptic('success');
    });
  };

  const handleToggleSiegeNotify = () => {
    const curOn = metaRef.current.siegeNotify !== false;
    const nextOn = !curOn;
    const nextMeta: MetaState = { ...metaRef.current, siegeNotify: nextOn };
    setMeta(nextMeta);
    saveMeta(nextMeta);

    if (nextOn) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'default') {
          Notification.requestPermission()
            .then((perm) => {
              if (perm === 'granted') {
                showToast('已開啟手機掛機推播與戰情預警（提前 30 分鐘）', 'gold');
              } else {
                showToast('已開啟站內戰情預警（瀏覽器推播未授權）', 'gold');
              }
            })
            .catch(() => {
              showToast('已開啟站內攻城預警', 'gold');
            });
          return;
        }
        if (Notification.permission === 'denied') {
          showToast('已開啟站內預警（瀏覽器推播權限已封鎖）', 'gold');
          return;
        }
      }
      showToast('已開啟攻城前 30 分鐘通知', 'gold');
    } else {
      showToast('已關閉攻城通知與推播提醒');
    }
  };

  const handleRunAdventure = (advId: string) => {
    mutateGame((d, currentDb) => {
      const a = currentDb.adventures.find((x) => x.id === advId);
      if (!a || Date.now() < (d.advCd[advId] || 0) || d.stone < a.cost) return false;
      d.stone -= a.cost;
      d.advCd[advId] = Date.now() + a.cd * 1000;
      const st = calcStats(currentDb, d);
      const myPow = calcPower(currentDb, d, st);
      const activeSkillName = d.activeSkill
        ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
        : undefined;
      const petName = d.activePet
        ? currentDb.pets.find((p) => p.id === d.activePet)?.name
        : undefined;

      let battleSim: ReturnType<typeof simulateBattleReplay> | null = null;
      let ambushCount = 0;

      if (Math.random() <= a.ambush) {
        ambushCount = a.minE + Math.floor(Math.random() * (a.maxE - a.minE + 1));
        const packScale =
          ambushCount <= 1 ? 1 : ambushCount === 2 ? 0.72 : ambushCount === 3 ? 0.56 : 0.46;
        const foes = Array.from(
          { length: ambushCount },
          (_, i) => ({
            name: ambushCount > 1 ? `秘境妖邪·${i + 1}` : '秘境護寶妖獸',
            title: '荒野伏兵',
            power: Math.max(
              5,
              Math.floor(
                (a.ePow[0] + Math.random() * (a.ePow[1] - a.ePow[0])) * packScale
              )
            ),
            isBoss: ambushCount === 1,
            spriteKind: 'beast' as const,
            skillPool: ['妖爪撕裂', '毒霧侵襲', '狂獸衝撞'],
          })
        );
        battleSim = simulateBattleReplay({
          title: `秘境遇襲 · ${a.name}`,
          subtitle: `遭遇 ${ambushCount} 名秘境敵手伏擊`,
          arenaTheme: 'wild',
          playerName: formatPlayerDisplayName(currentDb, d),
          playerTitle: currentDb.realms[d.r]?.name,
          activeSkillName,
          petName,
          myPow,
          st,
          enemies: foes,
        });

        if (!battleSim.win) {
          pushLog(`探索【${a.name}】遭遇 ${ambushCount} 名強敵伏擊惜敗。`, 'red');
          setActiveBattle({
            ...battleSim,
            id: `battle_${battleSeqRef.current++}`,
            outcomeTitle: `秘境歷練受挫 · 撤離【${a.name}】`,
            outcomeSummary: `探索途中遭遇 ${ambushCount} 名強敵伏擊不敵，狼狽撤離秘境。`,
            rewards: [],
          });
          return true;
        }
        if (ambushCount >= 2) d.stats.winMulti += 1;
      }

      const stoneGain = Math.floor(
        (a.s[0] + Math.random() * (a.s[1] - a.s[0])) * (1 + st.stoneBonus)
      );
      const herbGain = Math.max(4, Math.floor(stoneGain * 0.08));
      d.stone += stoneGain;
      d.herb += herbGain;
      d.stats.advDone = (d.stats.advDone || 0) + 1;

      const rewards: BattleRewardItem[] = [
        { label: '秘境靈石', value: `+${fmt(stoneGain)}`, tone: 'gold' },
        { label: '基礎靈草', value: `+${fmt(herbGain)}`, tone: 'green' },
      ];

      let bonusText = '';
      if (Math.random() < 0.3) {
        const extraStone = Math.max(10, Math.floor(a.s[0] * 0.25 * (1 + st.stoneBonus)));
        d.stone += extraStone;
        bonusText += ` + 奇珍靈石 ${fmt(extraStone)}`;
        rewards.push({ label: '奇珍靈石', value: `+${fmt(extraStone)}`, tone: 'gold' });
      }
      if (Math.random() < 0.25) {
        const seeds = currentDb.seeds.filter((s) => s.r <= d.r);
        if (seeds.length > 0) {
          const sd = seeds[Math.floor(Math.random() * seeds.length)];
          d.mats[sd.id] = (d.mats[sd.id] || 0) + 1;
          bonusText += ` + ${sd.name}`;
          rewards.push({ label: '稀有種子', value: `${sd.name} ×1`, tone: 'green' });
        }
      }
      pushLog(`完成秘境【${a.name}】！獲得 ${fmt(stoneGain)} 靈石、${fmt(herbGain)} 靈草${bonusText}。`, 'green');

      if (battleSim) {
        setActiveBattle({
          ...battleSim,
          id: `battle_${battleSeqRef.current++}`,
          outcomeTitle: `擊退伏兵 · 【${a.name}】滿載而歸`,
          outcomeSummary: `道友殺出 ${ambushCount} 名妖邪重圍，順利採得秘境珍寶！`,
          rewards,
        });
      } else {
        showToast(`秘境順利探索：靈石 +${fmt(stoneGain)}、靈草 +${fmt(herbGain)}`, 'green');
        triggerHaptic('success');
      }
    });
  };

  const handleFightTower = () => {
    mutateGame((d, currentDb) => {
      if (d.towerFloor > 100) return false;
      const curFloor = d.towerFloor;
      const tierIdx = Math.min(currentDb.towers.length - 1, Math.floor((curFloor - 1) / 10));
      const tw = currentDb.towers[tierIdx] || currentDb.towers[0];
      const floorInTier = ((curFloor - 1) % 10) + 1;
      const baseEnemy = Math.floor(tw.minP + ((tw.maxP - tw.minP) * (floorInTier - 1)) / 9);
      const foes =
        floorInTier === 10
          ? [
              { name: `鎮塔魔尊·${curFloor}層`, title: '守層妖王', power: Math.floor(baseEnemy * 0.62), isBoss: true, spriteKind: 'boss' as const, skillPool: ['魔尊滅世斬', '煞氣震盪', '血煞掌'] },
              { name: '左翼妖靈', title: '護衛', power: Math.floor(baseEnemy * 0.2), spriteKind: 'beast' as const },
              { name: '右翼妖靈', title: '護衛', power: Math.floor(baseEnemy * 0.2), spriteKind: 'beast' as const },
            ]
          : floorInTier === 5
            ? [
                { name: '鎮塔玄衛·甲', title: '精英守衛', power: Math.floor(baseEnemy * 0.34), spriteKind: 'guard' as const },
                { name: '鎮塔玄衛·乙', title: '精英守衛', power: Math.floor(baseEnemy * 0.34), spriteKind: 'guard' as const },
                { name: '鎮塔玄衛·丙', title: '精英守衛', power: Math.floor(baseEnemy * 0.34), spriteKind: 'guard' as const },
              ]
            : [{ name: `鎮妖靈將·${curFloor}層`, title: tw.name, power: baseEnemy, spriteKind: 'beast' as const }];

      const st = calcStats(currentDb, d);
      const myPow = calcPower(currentDb, d, st);
      const activeSkillName = d.activeSkill
        ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
        : undefined;
      const petName = d.activePet
        ? currentDb.pets.find((p) => p.id === d.activePet)?.name
        : undefined;

      const res = simulateBattleReplay({
        title: `鎮妖塔 · 第 ${curFloor} 層`,
        subtitle: foes.length > 1 ? `1 對 ${foes.length} 激戰` : tw.name,
        arenaTheme: 'tower',
        playerName: formatPlayerDisplayName(currentDb, d),
        playerTitle: currentDb.realms[d.r]?.name,
        activeSkillName,
        petName,
        myPow,
        st,
        enemies: foes,
      });

      const rewards: BattleRewardItem[] = [];
      if (res.win) {
        const stoneRw = Math.floor(tw.sweepS * (0.14 + floorInTier * 0.06));
        d.stone += stoneRw;
        rewards.push({ label: '破關靈石', value: `+${fmt(stoneRw)}`, tone: 'gold' });
        if (foes.length >= 2) d.stats.winMulti += 1;
        let extra = '';
        if (floorInTier === 10) {
          const bossExtraStone = getTowerBossExtraStone(tw);
          d.stone += bossExtraStone;
          const btPillId = tw.r >= 4 ? 'pill_03' : tw.r >= 2 ? 'pill_02' : 'pill_01';
          const pillName = currentDb.pills.find((p) => p.id === btPillId)?.name || '破境丹';
          d.pills[btPillId] = (d.pills[btPillId] || 0) + 2;
          extra = ` + 鎮塔靈石 ${fmt(bossExtraStone)} + 破境丹×2`;
          rewards.push({ label: '鎮塔額外靈石', value: `+${fmt(bossExtraStone)}`, tone: 'gold' });
          rewards.push({ label: pillName, value: '+2 顆', tone: 'green' });
        }
        pushLog(`鎮妖塔第 ${curFloor} 層破關成功！靈石 +${fmt(stoneRw)}${extra}`, 'gold');
        d.towerFloor += 1;
      } else {
        pushLog(`鎮妖塔第 ${curFloor} 層惜敗，請再提升戰力！`, 'red');
      }

      setActiveBattle({
        ...res,
        id: `battle_${battleSeqRef.current++}`,
        outcomeTitle: res.win ? `鎮妖塔第 ${curFloor} 層破關！` : `止步鎮妖塔第 ${curFloor} 層`,
        outcomeSummary: res.win
          ? `斬盡本層妖邪，已開通通往第 ${curFloor + 1} 層的階梯！`
          : '守塔妖靈凶悍異常，建議提升裝備強化或修為後再戰。',
        rewards,
      });
    });
  };

  const handleSweepTower = () => {
    mutateGame((d, currentDb) => {
      if (d.towerSwept || d.towerFloor <= 1) return false;
      const tierIdx = Math.min(currentDb.towers.length - 1, Math.floor((d.towerFloor - 2) / 10));
      const tw = currentDb.towers[tierIdx] || currentDb.towers[0];
      const sweepTotal = getTowerSweepStoneReward(tw);
      d.stone += sweepTotal;
      d.towerSwept = true;
      pushLog(`一鍵掃蕩鎮妖塔！獲得 ${fmt(sweepTotal)} 靈石。`, 'green');
      triggerHaptic('success');
    });
  };

  const handleEnterDungeon = (dngId: string) => {
    mutateGame((d, currentDb) => {
      const dng = currentDb.dungeons.find((x) => x.id === dngId);
      const remain = 2 + d.dngExtra - d.dngUsed;
      if (!dng || remain <= 0) return false;

      d.dngUsed += 1;
      const st = calcStats(currentDb, d);
      const myPow = calcPower(currentDb, d, st);
      const activeSkillName = d.activeSkill
        ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
        : undefined;
      const petName = d.activePet
        ? currentDb.pets.find((p) => p.id === d.activePet)?.name
        : undefined;
      const scale = Math.pow(7.25, Math.max(0, dng.r - 1));
      const steps: string[] = [];
      let totalStone = 0;
      let won = true;
      let lastBattle: ReturnType<typeof simulateBattleReplay> | null = null;
      const rewards: BattleRewardItem[] = [];

      for (let step = 1; step <= 10; step++) {
        if (step < 10) {
          const roll = Math.random();
          if (roll < 0.35) {
            const s = Math.floor((65 + Math.random() * 55) * scale);
            totalStone += s;
            steps.push(`第 ${step} 步：發現古修遺箱，獲得 ${fmt(s)} 靈石。`);
          } else if (roll < 0.55) {
            const s = Math.floor((45 + dng.r * 18) * scale);
            totalStone += s;
            steps.push(`第 ${step} 步：石碑悟道並拾獲古修靈石袋 ${fmt(s)} 靈石。`);
          } else if (roll < 0.72) {
            if (Math.random() < st.dodge + 0.3) {
              steps.push(`第 ${step} 步：觸發機關暗箭，身法靈巧無傷避開！`);
            } else {
              steps.push(`第 ${step} 步：踏入禁制陣法，氣血微震但仍繼續前行。`);
            }
          } else {
            const enemy = Math.floor(150 * Math.pow(7.2, Math.max(0, dng.r - 1)));
            const sim = simulateBattleReplay({
              title: `${dng.name} · 第 ${step} 步巡邏戰`,
              subtitle: '遭遇地宮護衛攔路',
              arenaTheme: 'dungeon',
              playerName: formatPlayerDisplayName(currentDb, d),
              playerTitle: currentDb.realms[d.r]?.name,
              activeSkillName,
              petName,
              myPow,
              st,
              enemies: [
                { name: '地宮護衛甲', title: '巡衛', power: enemy, spriteKind: 'guard' },
                { name: '地宮護衛乙', title: '巡衛', power: enemy, spriteKind: 'guard' },
              ],
            });
            lastBattle = sim;
            if (!sim.win) {
              steps.push(`第 ${step} 步：遭遇巡邏護衛圍攻不敵，被迫傳送撤離！`);
              won = false;
              break;
            }
            const s = Math.floor(85 * scale);
            totalStone += s;
            steps.push(`第 ${step} 步：擊退巡邏守衛小隊，掠奪 ${fmt(s)} 靈石。`);
          }
        } else {
          const enemyScale = Math.pow(7.2, Math.max(0, dng.r - 1));
          const boss = Math.floor(420 * enemyScale);
          const guard = Math.floor(125 * enemyScale);
          const sim = simulateBattleReplay({
            title: `${dng.name} · 秘殿決戰`,
            subtitle: '鎮宮首領與機關護衛',
            arenaTheme: 'dungeon',
            playerName: formatPlayerDisplayName(currentDb, d),
            playerTitle: currentDb.realms[d.r]?.name,
            activeSkillName,
            petName,
            myPow,
            st,
            enemies: [
              { name: '鎮宮古修魔靈', title: '地宮首領', power: boss, isBoss: true, spriteKind: 'boss', skillPool: ['玄陰古陣', '秘殿重壓', '蝕魂斬'] },
              { name: '玄石機關人·左', title: '守陣傀儡', power: guard, spriteKind: 'guard' },
              { name: '玄石機關人·右', title: '守陣傀儡', power: guard, spriteKind: 'guard' },
            ],
          });
          lastBattle = sim;
          if (!sim.win) {
            steps.push('第 10 步：未能擊敗鎮守首領，重傷撤出地宮！');
            won = false;
          } else {
            const bossStone = Math.floor((760 + (2 + dng.r) * 35) * scale);
            totalStone += bossStone;
            d.stats.dngWin += 1;
            d.stats.winMulti += 1;
            const pillId = dng.r >= 4 ? 'pill_03' : dng.r >= 2 ? 'pill_02' : 'pill_01';
            const pillName = currentDb.pills.find((p) => p.id === pillId)?.name || '破境丹';
            d.pills[pillId] = (d.pills[pillId] || 0) + 1;
            rewards.push({ label: '首領破境丹', value: `${pillName} ×1`, tone: 'green' });
            steps.push(`第 10 步：斬殺鎮宮首領！開啟密室獲得 ${fmt(bossStone)} 靈石與秘寶破境丹！`);
          }
        }
      }

      d.stone += totalStone;
      if (totalStone > 0) {
        rewards.unshift({ label: '本次地宮靈石', value: `+${fmt(totalStone)}`, tone: 'gold' });
      }
      const summary = `總收穫：${fmt(totalStone)} 靈石${won ? ' + 首領丹藥' : ''}`;
      const report: DungeonReport = { name: dng.name, won, steps, summary };
      pushLog(`地宮【${dng.name}】${won ? '通關' : '撤離'}：${summary}`, won ? 'gold' : 'red');

      if (lastBattle) {
        setPendingDungeonReport(report);
        setActiveBattle({
          ...lastBattle,
          id: `battle_${battleSeqRef.current++}`,
          outcomeTitle: won ? `${dng.name} · 斬將凱旋` : `${dng.name} · 遭遇不敵撤離`,
          outcomeSummary: `${summary}（關閉此視窗後將顯示十步地宮詳報）`,
          rewards,
        });
      } else {
        setDungeonReport(report);
        triggerHaptic(won ? 'ascend' : 'danger');
      }
    });
  };

  const handleBuyShopItem = (item: ShopItemConfig, unitPrice: number) => {
    mutateGame((d, currentDb) => {
      const used = item.lifeLim ? d.shopLife[item.id] || 0 : d.shopDaily[item.id] || 0;
      if (item.lim > 0 && used >= item.lim) return false;
      if (d.stone < unitPrice) return false;

      d.stone -= unitPrice;
      d.stats.shopSpent += unitPrice;
      if (item.lifeLim) d.shopLife[item.id] = used + 1;
      else d.shopDaily[item.id] = used + 1;

      const ref = item.refId;
      if (ref.startsWith('seed_')) {
        d.mats[ref] = (d.mats[ref] || 0) + 1;
      } else if (ref === 'mat_forge_1') {
        d.stone += 120;
      } else if (ref === 'mat_forge_2') {
        d.stone += 18000;
      } else if (ref === 'mat_pet_exp') {
        d.mats['mat_pet_exp'] = (d.mats['mat_pet_exp'] || 0) + 1;
      } else if (ref === 'mat_partner_gift') {
        d.mats['sh_gift'] = (d.mats['sh_gift'] || 0) + 1;
      } else if (ref === 'item_qi_pack') {
        const st = calcStats(currentDb, d);
        const rt = calcRates(currentDb, d, st);
        const gain = Math.floor(rt.qiSec * 600);
        d.qi += gain;
        d.stats.boughtPill = true;
        pushLog(`服下百年聚靈丹，靈氣暴漲 +${fmt(gain)}！`, 'gold');
      } else if (ref === 'item_instant_1h') {
        const st = calcStats(currentDb, d);
        const rt = calcRates(currentDb, d, st);
        const gainQ = Math.floor(rt.qiSec * 3600);
        const gainS = Math.floor(rt.stoneSec * 3600);
        d.qi += gainQ;
        d.stone += gainS;
        pushLog(`飲用天道悟道茶！立即結算 1 小時靈氣 +${fmt(gainQ)}、靈石 +${fmt(gainS)}！`, 'gold');
      } else if (ref === 'item_dng_ticket') {
        d.dngExtra += 1;
      } else if (ref === 'item_offline_buff') {
        d.offBuffEnd = Math.max(Date.now(), d.offBuffEnd) + 8 * 3600 * 1000;
      } else if (ref === 'item_offline_cap') {
        d.offCapAdd += 6;
      } else if (ref === 'item_clear_demon') {
        d.demonEnd = 0;
      } else if (ref === 'item_protect_bt') {
        d.mats['護道符'] = (d.mats['護道符'] || 0) + 1;
      } else if (ref.startsWith('pill_')) {
        d.pills[ref] = (d.pills[ref] || 0) + 1;
        d.stats.boughtPill = true;
      }

      showToast(`購得【${item.name}】`, 'gold');
      triggerHaptic('success');
    });
  };

  const handleSellItem = (
    kind: 'herb' | 'mat' | 'pill' | 'eq',
    key: string,
    qty: number,
    unitPrice: number,
    displayName: string
  ) => {
    if (qty <= 0 || unitPrice <= 0) return;
    mutateGame((d) => {
      let sold = 0;
      if (kind === 'herb') {
        sold = Math.min(Math.floor(d.herb), qty);
        if (sold <= 0) return false;
        d.herb -= sold;
      } else if (kind === 'mat') {
        const have = Math.floor(d.mats[key] || 0);
        sold = Math.min(have, qty);
        if (sold <= 0) return false;
        d.mats[key] = have - sold;
        if (d.mats[key] <= 0) delete d.mats[key];
      } else if (kind === 'pill') {
        const have = Math.floor(d.pills[key] || 0);
        sold = Math.min(have, qty);
        if (sold <= 0) return false;
        d.pills[key] = have - sold;
        if (d.pills[key] <= 0) delete d.pills[key];
      } else if (kind === 'eq') {
        if (
          !d.ownedEq.includes(key) ||
          d.eq.weapon === key ||
          d.eq.armor === key ||
          d.eq.relic === key
        ) {
          return false;
        }
        sold = 1;
        d.ownedEq = d.ownedEq.filter((id) => id !== key);
        if (d.eqForge && key in d.eqForge) {
          delete d.eqForge[key];
        }
      }
      const totalGain = sold * unitPrice;
      d.stone += totalGain;
      pushLog(`於坊市出售【${displayName}】×${fmt(sold)}，獲得 ${fmt(totalGain)} 靈石。`, 'green');
      showToast(`售出【${displayName}】+${fmt(totalGain)} 靈石`, 'gold');
      triggerHaptic('success');
    });
  };

  const handleDuelNpc = (npc: RankEntry, isGamble: boolean) => {
    mutateGame((d, currentDb) => {
      const ranks = getAll1000Ranks(currentDb, d);
      const me = ranks.find((r) => r.isPlayer);
      if (me && npc.rank < me.rank - 5) {
        showToast('僅限切磋名次低於自己或高於 5 名以內的修士！', 'red');
        return false;
      }

      const st = calcStats(currentDb, d);
      const rt = calcRates(currentDb, d, st);
      const myPow = calcPower(currentDb, d, st);
      const maxGambleBet = Math.max(200, Math.floor(rt.stoneSec * 7200));
      const bet = isGamble ? Math.max(100, Math.min(Math.floor(d.stone * 0.2), maxGambleBet)) : 0;

      if (isGamble) {
        if ((d.stats.duelDailyUsed || 0) >= 3) {
          showToast('今日賭鬥次數已滿 3 次！', 'red');
          return false;
        }
        if (d.stone < bet) {
          showToast('靈石不足以支付賭注！', 'red');
          return false;
        }
        d.stats.duelDailyUsed = (d.stats.duelDailyUsed || 0) + 1;
      }

      const activeSkillName = d.activeSkill
        ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
        : undefined;
      const petName = d.activePet
        ? currentDb.pets.find((p) => p.id === d.activePet)?.name
        : undefined;

      const res = simulateBattleReplay({
        title: `${isGamble ? '擂台賭鬥' : '仙榜切磋'} · ${npc.name}`,
        subtitle: `第 ${npc.rank} 名 · ${npc.sect}`,
        arenaTheme: 'duel',
        playerName: formatPlayerDisplayName(currentDb, d),
        playerTitle: currentDb.realms[d.r]?.name,
        activeSkillName,
        petName,
        myPow,
        st,
        enemies: [
          { name: npc.name, title: npc.sect, power: npc.pow, spriteKind: 'npc', skillPool: ['仙法突襲', '靈劍交鋒', '真元震盪'] },
        ],
      });

      const rewards: BattleRewardItem[] = [];
      let gainedInsight = false;

      if (res.win) {
        const sparUsed = d.stats.sparDailyUsed || 0;
        let rewardStone = 0;
        if (isGamble) {
          rewardStone = bet;
          d.stone += rewardStone;
          rewards.push({ label: '賭鬥彩頭', value: `+${fmt(rewardStone)}`, tone: 'gold' });
        } else if (sparUsed < 5) {
          d.stats.sparDailyUsed = sparUsed + 1;
          rewardStone = Math.max(15, Math.floor(rt.stoneSec * 600));
          d.stone += rewardStone;
          rewards.push({ label: '切磋靈石', value: `+${fmt(rewardStone)}`, tone: 'gold' });
        } else {
          rewards.push({ label: '切磋心得', value: '今日切磋靈石已滿 5 次', tone: 'neutral' });
        }

        if (!d.defeatedNpcs.includes(npc.id)) d.defeatedNpcs.push(npc.id);
        if (!d.rivalList.includes(npc.id)) {
          if (d.rivalList.length >= 10) d.rivalList.shift();
          d.rivalList.push(npc.id);
        }
        if (isGamble && Math.random() < 0.25 && (d.permBtBonus || 0) < 0.02) {
          d.permBtBonus = Math.min(0.02, (d.permBtBonus || 0) + 0.002);
          gainedInsight = true;
          rewards.push({ label: '生死悟道', value: '永久突破率 +0.2%', tone: 'green' });
          pushLog(`擂台賭鬥激戰【${npc.name}】大勝並頓悟！靈石 +${fmt(rewardStone)}、永久突破率 +0.2%`, 'gold');
        } else {
          pushLog(
            `${isGamble ? '擂台賭鬥' : '切磋'}擊敗【${npc.name}】${rewardStone > 0 ? `！獲得 ${fmt(rewardStone)} 靈石！` : '（純論道切磋）。'}`,
            'gold'
          );
        }
      } else {
        if (isGamble) {
          d.stone = Math.max(0, d.stone - bet);
          rewards.push({ label: '損失賭注', value: `-${fmt(bet)}`, tone: 'red' });
        }
        pushLog(
          `${isGamble ? '擂台賭鬥' : '切磋'}惜敗於【${npc.name}】${isGamble ? `，損失賭注 ${fmt(bet)} 靈石` : ''}。`,
          'red'
        );
      }

      setActiveBattle({
        ...res,
        id: `battle_${battleSeqRef.current++}`,
        outcomeTitle: res.win
          ? gainedInsight
            ? `大勝且臨陣悟道！`
            : `擊敗【${npc.name}】！`
          : `惜敗於【${npc.name}】`,
        outcomeSummary: res.win
          ? gainedInsight
            ? `與【${npc.name}】生死博弈間靈光乍現，永久突破悟性微幅提升！`
            : `憑藉精湛修為力克強敵，揚名九州仙榜！`
          : '對方招式精妙略勝半籌，回洞府勤修後再邀切磋。',
        rewards,
      });
    });
  };

  const handleWorshipNpc = (npc: RankEntry) => {
    mutateGame((d, currentDb) => {
      const used = d.stats.worshipDailyUsed || 0;
      if (used >= 3) {
        showToast('今日膜拜次數已達上限 3 次！', 'red');
        return false;
      }
      d.stats.worshipDailyUsed = used + 1;
      const st = calcStats(currentDb, d);
      const rt = calcRates(currentDb, d, st);
      const rankQiSec = npc.rank <= 10 ? 540 : npc.rank <= 100 ? 420 : 300;
      const rankStoneSec = npc.rank <= 10 ? 1500 : npc.rank <= 100 ? 1100 : 750;
      const qiGain = Math.max(100, Math.floor(rt.qiSec * rankQiSec));
      const stoneGain = Math.max(25, Math.floor(rt.stoneSec * rankStoneSec));
      d.qi += qiGain;
      d.stone += stoneGain;
      pushLog(
        `虔誠膜拜仙榜第 ${npc.rank} 名【${npc.name}】！獲前輩賜福：靈氣 +${fmt(qiGain)}、靈石 +${fmt(stoneGain)}（今日 ${used + 1}/3）`,
        'green'
      );
      showToast(`膜拜【${npc.name}】靈氣 +${fmt(qiGain)} · 靈石 +${fmt(stoneGain)}`, 'gold');
      triggerHaptic('success');
    });
  };

  const handleClaimTop100 = (myRank: number) => {
    mutateGame((d, currentDb) => {
      const today = new Date().toDateString();
      if (myRank > 100 || d.stats.lastTop100Day === today) return false;
      d.stats.lastTop100Day = today;
      const st = calcStats(currentDb, d);
      const rt = calcRates(currentDb, d, st);
      const secMult = 1800 + (101 - myRank) * 30 + (myRank <= 10 ? 1200 : 0);
      const stoneRw = Math.max(80, Math.floor(rt.stoneSec * secMult));
      d.stone += stoneRw;
      pushLog(`領取仙榜百強津貼（第 ${myRank} 名）：靈石 +${fmt(stoneRw)}！`, 'gold');
      triggerHaptic('ascend');
    });
  };

  const handleResolveInbox = (idx: number, choice: 'A' | 'B') => {
    mutateGame((d, currentDb) => {
      const item = d.inbox[idx];
      if (!item) return false;
      d.inbox.splice(idx, 1);

      const choiceLabel = choice === 'A' ? item.optA : item.optB;
      const st = calcStats(currentDb, d);
      const rt = calcRates(currentDb, d, st);
      const myPow = calcPower(currentDb, d, st);

      if (item.type === 'rival') {
        if (choice === 'A') {
          const activeSkillName = d.activeSkill
            ? currentDb.skills.find((s) => s.id === d.activeSkill)?.name
            : undefined;
          const petName = d.activePet
            ? currentDb.pets.find((p) => p.id === d.activePet)?.name
            : undefined;
          const enemyName = item.npcName || '江湖宿敵';
          const res = simulateBattleReplay({
            title: `宿敵雪恥之戰 · ${enemyName}`,
            subtitle: '江湖恩怨了斷',
            arenaTheme: 'duel',
            playerName: formatPlayerDisplayName(currentDb, d),
            playerTitle: currentDb.realms[d.r]?.name,
            activeSkillName,
            petName,
            myPow,
            st,
            enemies: [
              { name: enemyName, title: '宿敵來犯', power: item.npcPow || myPow, isBoss: true, spriteKind: 'npc', skillPool: ['復仇殺招', '宿怨一擊', '凌厲攻勢'] },
            ],
          });

          const rewards: BattleRewardItem[] = [];
          if (res.win) {
            const reward = Math.max(
              100,
              Math.min(Math.floor(rt.stoneSec * 5400), Math.floor((item.npcPow || 500) * 0.3))
            );
            d.stone += reward;
            d.contrib += 60;
            rewards.push({ label: '靈石彩頭', value: `+${fmt(reward)}`, tone: 'gold' });
            rewards.push({ label: '門派貢獻', value: '+60', tone: 'green' });
            pushLog(`雪恥戰勝宿敵【${enemyName}】！奪得彩頭 ${fmt(reward)} 靈石與 60 貢獻！`, 'gold');
          } else {
            d.tempBuffs = d.tempBuffs || {};
            const curEnd = d.tempBuffs.mindDebuffEnd || 0;
            const curVal = d.tempBuffs.mindDebuffVal || 0;
            const nowMs = Date.now();
            // 若身上沒有更重的避戰心境懲罰，則套用較輕的 2 分鐘調息（-15% 吐納）
            if (curEnd <= nowMs || curVal <= 0.15) {
              d.tempBuffs.mindDebuffEnd = Math.max(curEnd, nowMs + 120_000);
              d.tempBuffs.mindDebuffVal = 0.15;
            }
            rewards.push({ label: '氣血調息', value: '2 分鐘吐納效率 -15%', tone: 'red' });
            pushLog(`拔劍迎戰宿敵【${enemyName}】惜敗，未損戰力但需調息 2 分鐘（吐納 -15%）。`, 'red');
          }

          setActiveBattle({
            ...res,
            id: `battle_${battleSeqRef.current++}`,
            outcomeTitle: res.win ? `再敗宿敵【${enemyName}】` : `惜敗宿敵【${enemyName}】`,
            outcomeSummary: res.win
              ? `你迎戰宿敵【${enemyName}】並將其徹底擊敗，奪回道途氣運！`
              : `你拔劍迎戰【${enemyName}】雖略遜半籌，未損戰力與既有靈氣，只需調息 2 分鐘（吐納效率 -15%）。`,
            rewards,
          });
        } else {
          d.rivalList = d.rivalList.filter((id) => id !== item.npcId);
          d.tempBuffs = d.tempBuffs || {};
          d.tempBuffs.mindDebuffEnd = Math.max(d.tempBuffs.mindDebuffEnd || 0, Date.now() + 300_000);
          d.tempBuffs.mindDebuffVal = 0.3;
          pushLog(`對【${item.npcName}】高掛免戰牌，雖化解恩怨但道心微瑕，5 分鐘內吐納效率 -30%。`, 'red');
          setEventOutcome({
            title: item.title,
            choiceLabel,
            tone: 'red',
            headline: '避戰傷心境',
            detail: `你對【${item.npcName}】高掛免戰牌，對方已移出恩怨錄；但畏戰之念擾動道心，接下來 5 分鐘內自動吐納修煉進度降低 30%。`,
            effects: [
              { label: '心境狀態', value: '5 分鐘吐納效率 -30%', tone: 'red' },
              { label: '江湖關係', value: '已移出恩怨錄', tone: 'neutral' },
            ],
          });
        }
        return true;
      }

      // Random event settlement
      d.stats.evtDone += 1;
      const rawRes = (choice === 'A' ? item.resA : item.resB) || '';
      let outcomeText = rawRes;
      if (rawRes.includes('/')) {
        const branches = rawRes
          .split('/')
          .map((s) => s.trim())
          .filter(Boolean);
        const weighted = branches.map((b) => {
          const m = b.match(/^(\d+)%/);
          return { text: b, w: m ? parseInt(m[1], 10) : Math.floor(100 / Math.max(1, branches.length)) };
        });
        const totalW = weighted.reduce((acc, b) => acc + b.w, 0);
        let roll = Math.random() * Math.max(1, totalW);
        let picked = weighted[0];
        for (const b of weighted) {
          roll -= b.w;
          if (roll <= 0) {
            picked = b;
            break;
          }
        }
        outcomeText = (picked?.text || rawRes).replace(/^\d+%/, '').trim();
      }

      const effects: EventOutcomeEffect[] = [];
      const isNothing =
        outcomeText === '無事發生' ||
        outcomeText.startsWith('無事發生(') ||
        outcomeText.includes('無事發生') ||
        outcomeText.includes('普通石頭') ||
        outcomeText.includes('廢銅爐') ||
        outcomeText.includes('捷足先登') ||
        outcomeText.includes('百思不得其解');

      const isNegative =
        !isNothing &&
        (outcomeText.includes('損耗') ||
          outcomeText.includes('損失') ||
          outcomeText.includes('入魔') ||
          outcomeText.includes('受輕傷') ||
          outcomeText.includes('休養') ||
          outcomeText.includes('小損') ||
          outcomeText.includes('小塌方') ||
          outcomeText.includes('休息片刻'));

      if (isNothing) {
        pushLog(`應對奇遇【${item.title}】：${outcomeText}。`);
        setEventOutcome({
          title: item.title,
          choiceLabel,
          tone: 'neutral',
          headline: '風平浪靜',
          detail: `結果：${outcomeText}`,
          effects: [],
        });
        return true;
      }

      if (isNegative) {
        if (outcomeText.includes('靈氣') || outcomeText.includes('反噬')) {
          const pct = outcomeText.includes('3%') ? 0.03 : 0.02;
          const lostQi = Math.floor(d.qi * pct);
          d.qi = Math.max(0, d.qi - lostQi);
          if (lostQi > 0) effects.push({ label: '損耗修為靈氣', value: `-${fmt(lostQi)}`, tone: 'red' });
        }
        if (outcomeText.includes('入魔')) {
          d.demonEnd = Math.max(d.demonEnd, Date.now() + 300000);
          effects.push({ label: '心魔狀態', value: '走火入魔 5 分鐘', tone: 'red' });
        }
        if (outcomeText.includes('靈石') || outcomeText.includes('塌方')) {
          const lostStone = Math.min(d.stone, Math.max(30, Math.floor(rt.stoneSec * 90)));
          d.stone = Math.max(0, d.stone - lostStone);
          if (lostStone > 0) effects.push({ label: '修繕花費靈石', value: `-${fmt(lostStone)}`, tone: 'red' });
        }
        if (effects.length === 0) {
          const lostQi = Math.floor(d.qi * 0.02);
          d.qi = Math.max(0, d.qi - lostQi);
          if (lostQi > 0) {
            effects.push({ label: '氣血震盪損耗', value: `-${fmt(lostQi)} 靈氣`, tone: 'red' });
          } else {
            effects.push({ label: '身體狀況', value: '氣血微損，已調息穩住', tone: 'neutral' });
          }
        }
        pushLog(`處置奇遇【${item.title}】遇險：${outcomeText}。`, 'red');
        triggerHaptic('danger');
        setEventOutcome({
          title: item.title,
          choiceLabel,
          tone: 'red',
          headline: '遭遇波折',
          detail: `結果：${outcomeText}`,
          effects,
        });
        return true;
      }

      // Positive outcome
      if (outcomeText.includes('強化石')) {
        const m = outcomeText.match(/強化石×(\d+)/);
        const cnt = m ? parseInt(m[1], 10) : 2;
        const extraStone = Math.max(45 * cnt, Math.floor(rt.stoneSec * 90 * cnt));
        d.stone += extraStone;
        effects.push({ label: '煉器資材靈石', value: `+${fmt(extraStone)}`, tone: 'gold' });
      }
      if (outcomeText.includes('壽元')) {
        const m = outcomeText.match(/(\d+)\s*歲/);
        const yrs = m ? parseInt(m[1], 10) : 2;
        d.maxAge += yrs;
        effects.push({ label: '自然壽元上限', value: `+${yrs} 歲`, tone: 'green' });
      }
      if (outcomeText.includes('貢獻')) {
        const m = outcomeText.match(/(\d+)\s*點?門派貢獻/);
        const pts = m ? parseInt(m[1], 10) : 60;
        d.contrib += pts;
        effects.push({ label: '門派貢獻', value: `+${pts}`, tone: 'gold' });
      }
      if (outcomeText.includes('永久突破')) {
        const m = outcomeText.match(/\+?([\d.]+)%/);
        const delta = m ? parseFloat(m[1]) / 100 : 0.002;
        const prev = d.permBtBonus || 0;
        d.permBtBonus = Math.min(0.02, prev + delta);
        const gained = d.permBtBonus - prev;
        if (gained > 0) {
          effects.push({
            label: '永久突破率',
            value: `+${(gained * 100).toFixed(1)}%`,
            tone: 'gold',
          });
        }
      }
      if (outcomeText.includes('分鐘')) {
        const m = outcomeText.match(/(\d+)\s*分鐘/);
        const mins = m ? parseInt(m[1], 10) : 12;
        const qiGain = Math.max(200, Math.floor(rt.qiSec * mins * 60));
        d.qi += qiGain;
        effects.push({ label: `修為靈氣（${mins}分鐘吐納）`, value: `+${fmt(qiGain)}`, tone: 'blue' });
      }
      if (outcomeText.includes('每秒礦脈×')) {
        const m = outcomeText.match(/每秒礦脈×(\d+)/);
        const mult = m ? parseInt(m[1], 10) : 150;
        const stoneGain = Math.max(45, Math.floor(rt.stoneSec * mult));
        d.stone += stoneGain;
        effects.push({ label: '靈石', value: `+${fmt(stoneGain)}`, tone: 'gold' });
      } else if (outcomeText.includes('靈石')) {
        const stoneGain = Math.max(45, Math.floor(rt.stoneSec * 150));
        d.stone += stoneGain;
        effects.push({ label: '靈石', value: `+${fmt(stoneGain)}`, tone: 'gold' });
      }
      if (outcomeText.includes('基礎靈草') || outcomeText.includes('靈草')) {
        const m = outcomeText.match(/基礎靈草×(\d+)/);
        const herbGain = m ? parseInt(m[1], 10) : Math.max(20, Math.floor(rt.herbSec * 240));
        d.herb += herbGain;
        effects.push({ label: '基礎靈草', value: `+${fmt(herbGain)}`, tone: 'green' });
      }
      (['聚靈花', '清心草', '紫金芝', '月華草'] as const).forEach((herbName) => {
        if (outcomeText.includes(herbName)) {
          const qty = outcomeText.includes(`2朵${herbName}`) ? 2 : 1;
          d.mats[herbName] = (d.mats[herbName] || 0) + qty;
          effects.push({ label: herbName, value: `+${qty}`, tone: 'green' });
        }
      });
      if (outcomeText.includes('下品破境丹')) {
        d.pills['pill_01'] = (d.pills['pill_01'] || 0) + 1;
        effects.push({ label: '下品破境丹', value: '+1', tone: 'gold' });
      } else if (outcomeText.includes('上品破境丹')) {
        d.pills['pill_03'] = (d.pills['pill_03'] || 0) + 1;
        effects.push({ label: '上品破境丹', value: '+1', tone: 'gold' });
      } else if (outcomeText.includes('高階丹藥') || outcomeText.includes('破境丹') || outcomeText.includes('丹藥')) {
        const pid = d.r >= 3 ? 'pill_02' : 'pill_01';
        const pName = currentDb.pills.find((p) => p.id === pid)?.name || '破境丹';
        d.pills[pid] = (d.pills[pid] || 0) + 1;
        effects.push({ label: pName, value: '+1', tone: 'gold' });
      }
      if (outcomeText.includes('隨機種子') || outcomeText.includes('高階種子')) {
        const unlockedSeeds = currentDb.seeds.filter((s) => s.r <= d.r);
        const poolSeeds = unlockedSeeds.length > 0 ? unlockedSeeds : currentDb.seeds;
        if (poolSeeds.length > 0) {
          const sd = poolSeeds[Math.floor(Math.random() * poolSeeds.length)];
          d.mats[sd.id] = (d.mats[sd.id] || 0) + 1;
          effects.push({ label: sd.name, value: '+1', tone: 'green' });
        }
      }
      if (outcomeText.includes('基礎戰力')) {
        const powGain = Math.max(15, Math.floor(d.basePow * 0.03));
        d.basePow += powGain;
        effects.push({ label: '永久基礎戰力', value: `+${fmt(powGain)}`, tone: 'gold' });
      }
      if (outcomeText.includes('好感') && d.mainPartner) {
        const curAff = d.partners[d.mainPartner] || 0;
        const nextAff = Math.min(MAX_PARTNER_AFFINITY, curAff + 25);
        const actualGain = nextAff - curAff;
        d.partners[d.mainPartner] = nextAff;
        if (actualGain > 0) {
          effects.push({
            label: '道侶好感度',
            value:
              nextAff >= MAX_PARTNER_AFFINITY
                ? `+${actualGain}（已達上限）`
                : `+${actualGain}`,
            tone: 'green',
          });
        } else {
          effects.push({
            label: '道侶好感度',
            value: `已達上限（${MAX_PARTNER_AFFINITY}）`,
            tone: 'gold',
          });
        }
      }
      if (outcomeText.includes('雙修冷卻')) {
        d.dualCdEnd = 0;
        effects.push({ label: '雙修冷卻', value: '已立即重置', tone: 'gold' });
      }
      if (outcomeText.includes('剩餘成熟時間立即縮短25%')) {
        const now = Date.now();
        let spedUp = 0;
        d.farmPlots = d.farmPlots.map((p) => {
          if (p.seed && p.end > now) {
            spedUp++;
            return { ...p, end: now + Math.floor((p.end - now) * 0.75) };
          }
          return p;
        });
        effects.push({
          label: '靈田加速催熟',
          value: spedUp > 0 ? `${spedUp} 塊靈田剩餘時間 -25%` : '目前無種植中作物',
          tone: 'green',
        });
      }
      if (outcomeText.includes('吐納效率')) {
        const m = outcomeText.match(/(\d+)\s*秒/);
        const dur = (m ? parseInt(m[1], 10) : 600) * 1000;
        d.tempBuffs = d.tempBuffs || {};
        d.tempBuffs.qiEnd = Date.now() + dur;
        d.tempBuffs.qiBonus = Math.max(d.tempBuffs.qiBonus || 0, 0.4);
        effects.push({ label: '吐納效率增益', value: `臨時 +40%（${Math.round(dur / 60000)} 分鐘）`, tone: 'blue' });
      }
      if (outcomeText.includes('煉丹成功率')) {
        d.tempBuffs = d.tempBuffs || {};
        d.tempBuffs.alchemyEnd = Date.now() + 600000;
        d.tempBuffs.alchemyBonus = Math.max(d.tempBuffs.alchemyBonus || 0, 0.1);
        effects.push({ label: '煉丹成功率增益', value: '臨時 +10%（10 分鐘）', tone: 'gold' });
      }
      if (outcomeText.includes('閃避率')) {
        d.tempBuffs = d.tempBuffs || {};
        d.tempBuffs.dodgeEnd = Date.now() + 600000;
        d.tempBuffs.dodgeBonus = Math.max(d.tempBuffs.dodgeBonus || 0, 0.08);
        effects.push({ label: '戰鬥閃避率', value: '臨時 +8%（10 分鐘）', tone: 'green' });
      }
      if (outcomeText.includes('暴擊率')) {
        d.tempBuffs = d.tempBuffs || {};
        d.tempBuffs.critEnd = Date.now() + 600000;
        d.tempBuffs.critBonus = Math.max(d.tempBuffs.critBonus || 0, 0.06);
        effects.push({ label: '戰鬥暴擊率', value: '臨時 +6%（10 分鐘）', tone: 'gold' });
      }
      if (outcomeText.includes('突破成功率臨時')) {
        d.tempBuffs = d.tempBuffs || {};
        d.tempBuffs.btEnd = Date.now() + 600000;
        d.tempBuffs.btBonus = Math.max(d.tempBuffs.btBonus || 0, 0.03);
        effects.push({ label: '突破成功率', value: '臨時 +3%（10 分鐘）', tone: 'gold' });
      }

      if (effects.length === 0) {
        const qiGain = Math.max(120, Math.floor(rt.qiSec * 480));
        const stoneGain = Math.max(30, Math.floor(rt.stoneSec * 600));
        d.qi += qiGain;
        d.stone += stoneGain;
        effects.push({ label: '修為靈氣', value: `+${fmt(qiGain)}`, tone: 'blue' });
        effects.push({ label: '靈石', value: `+${fmt(stoneGain)}`, tone: 'gold' });
      }

      const summary = effects.map((e) => `${e.label} ${e.value}`).join('、');
      pushLog(`處置奇遇【${item.title}】：${summary}。`, 'gold');
      triggerHaptic('success');
      setEventOutcome({
        title: item.title,
        choiceLabel,
        tone: choice === 'A' ? 'gold' : 'green',
        headline: '奇遇結算',
        detail: `結果：${outcomeText}`,
        effects,
      });
    });
  };

  const handleImportSaveCode = (raw: string) => {
    if (!db) return;
    try {
      const parsed = decodeSaveCode(raw, db);
      if (!parsed || typeof parsed.r !== 'number') {
        showToast('存檔碼格式無效！', 'red');
        return;
      }
      saveGame(parsed);
      const reloaded = loadSavedGame(db);
      if (reloaded) {
        setG(reloaded);
        setSaveModalOpen(false);
        setNeedStart(false);
        pushLog('已成功匯入並載入存檔進度！', 'gold');
        showToast('存檔讀取成功！', 'gold');
        triggerHaptic('success');
      }
    } catch {
      showToast('存檔碼解碼失敗，請檢查內容是否完整。', 'red');
    }
  };

  const handleRequestReincarnate = () => {
    setConfirmState({
      title: '確定轉世重修？',
      message: '將保留所有已點亮的成就圖鑑與稱號，並以新靈根與新出身開啟全新一輪九十載修仙！',
      confirmLabel: '轉世重修',
      danger: true,
      onConfirm: () => {
        localStorage.removeItem('xiuxian_save_v1');
        const nextMeta: MetaState = { ...meta, runs: meta.runs + 1 };
        setMeta(nextMeta);
        saveMeta(nextMeta);
        setSaveModalOpen(false);
        setG(null);
        setNeedStart(true);
        triggerHaptic('ascend');
      },
    });
  };

  // Boot Loading Overlay
  if (!db) {
    const pct = Math.round((loadProgress.done / Math.max(1, loadProgress.total)) * 100);
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-[#0b0f14] px-6 text-[#e2e8f0]">
        <h1 className="text-3xl font-bold tracking-[0.35em] text-[#f3d473]">修仙錄</h1>
        <p className="mt-2 text-xs text-[#8b9bb0]">正在載入本機修仙數據庫 ({pct}%)</p>
        <div className="mt-4 h-2 w-60 overflow-hidden rounded-full border border-[#283342] bg-[#141a22]">
          <div
            className="h-full bg-gradient-to-r from-[#b8860b] to-[#f3d473] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 text-[11px] text-[#64748b] tabular-nums">{loadProgress.file}</div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#0b0f14] text-[#e2e8f0]">
      {G && computed && (
        <>
          <TopHud
            db={db}
            G={G}
            power={computed.pow}
            onOpenInbox={() => setInboxOpen(true)}
            onManualSave={() => {
              saveGame(G);
              showToast('進度已妥善保存至本機！', 'gold');
            }}
            onOpenSaveModal={() => setSaveModalOpen(true)}
          />

          <div className="flex flex-1 min-h-0 overflow-hidden">
            <DesktopSideNav activeTab={activeTab} onSelectTab={handleSelectTab} />

            <main className="flex-1 min-w-0 min-h-0 overflow-y-auto scroll-stage">
              <div className="mx-auto max-w-6xl px-3 py-3.5 pb-6">
                {activeTab === 'cult' && (
                  <CultPage
                    db={db}
                    G={G}
                    meta={meta}
                    st={computed.st}
                    rt={computed.rt}
                    logs={logs}
                    selBtPill={selBtPill}
                    useProtect={useProtect}
                    onChangeBtPill={setSelBtPill}
                    onChangeProtect={setUseProtect}
                    onAttemptBreakthrough={handleAttemptBreakthrough}
                    onEquipTitle={handleEquipTitle}
                  />
                )}

                {activeTab === 'bag' && (
                  <BagPage
                    db={db}
                    G={G}
                    onUsePill={handleUsePill}
                    onUseBtPill={(pillId) => {
                      setSelBtPill(pillId);
                      handleSelectTab('cult');
                      showToast('已預選破境丹，點擊突破即可使用', 'gold');
                    }}
                    onUseProtectCharm={() => {
                      setUseProtect(true);
                      handleSelectTab('cult');
                      showToast('已預先勾選護道符', 'gold');
                    }}
                    onFeedActivePet={() => {
                      if (G.activePet) {
                        handleFeedPet(G.activePet);
                      } else {
                        handleSelectTab('pet');
                      }
                    }}
                    onGiftMainPartnerJade={() => {
                      if (
                        G.mainPartner &&
                        (G.partners[G.mainPartner] || 0) < MAX_PARTNER_AFFINITY
                      ) {
                        handleGiftPartner(G.mainPartner, 'jade');
                      } else {
                        handleSelectTab('partner');
                      }
                    }}
                    onPlantSeedFromBag={(seedId) => {
                      const emptyIdx = G.farmPlots.findIndex((p) => !p.seed);
                      if (emptyIdx >= 0) {
                        handlePlantPlot(emptyIdx, seedId);
                        showToast('已成功播種至空閒靈田！', 'green');
                      } else {
                        handleSelectTab('farm');
                      }
                    }}
                    onGoTab={handleSelectTab}
                    onRequestConfirm={setConfirmState}
                  />
                )}

                {activeTab === 'gear' && (
                  <GearPage
                    db={db}
                    G={G}
                    onForgeSlot={handleForgeSlot}
                    onEquipGear={handleEquipOrBuy}
                    onGoBuyGear={() => {
                      setShopMode('gear');
                      handleSelectTab('shop');
                    }}
                  />
                )}

                {activeTab === 'skill' && (
                  <SkillPage
                    db={db}
                    G={G}
                    onUpgradeSkill={handleUpgradeSkill}
                    onToggleSkillSlot={handleToggleSkillSlot}
                  />
                )}

                {activeTab === 'pet' && (
                  <PetPage
                    db={db}
                    G={G}
                    onTamePet={handleTamePet}
                    onSetActivePet={(petId) =>
                      mutateGame((d) => {
                        d.activePet = petId;
                      })
                    }
                    onFeedPet={handleFeedPet}
                  />
                )}

                {activeTab === 'partner' && (
                  <PartnerPage
                    db={db}
                    G={G}
                    nowMs={nowMs}
                    onWooPartner={handleWooPartner}
                    onGiftPartner={handleGiftPartner}
                    onSetMainPartner={handleSetMainPartner}
                    onStartDualCult={handleStartDualCult}
                    onToggleAutoDual={handleToggleAutoDual}
                  />
                )}

                {activeTab === 'home' && (
                  <HomePage
                    db={db}
                    G={G}
                    st={computed.st}
                    rt={computed.rt}
                    onUpgradeBuilding={handleUpgradeBuilding}
                  />
                )}

                {activeTab === 'farm' && (
                  <FarmPage
                    db={db}
                    G={G}
                    nowMs={nowMs}
                    onPlantPlot={handlePlantPlot}
                    onHarvestPlot={handleHarvestPlot}
                    onGoSell={() => {
                      setShopMode('sell');
                      handleSelectTab('shop');
                    }}
                    onGoHome={() => handleSelectTab('home')}
                  />
                )}

                {activeTab === 'alchemy' && (
                  <AlchemyPage
                    db={db}
                    G={G}
                    st={computed.st}
                    nowMs={nowMs}
                    onQueuePill={handleQueuePill}
                    onUsePill={handleUsePill}
                    onGoSell={() => {
                      setShopMode('sell');
                      handleSelectTab('shop');
                    }}
                    onGoHome={() => handleSelectTab('home')}
                  />
                )}

                {activeTab === 'sect' && (
                  <SectPage
                    db={db}
                    G={G}
                    power={computed.pow}
                    onJoinSect={handleJoinSect}
                    onPromoteSect={handlePromoteSect}
                    onBetraySect={handleBetraySect}
                    onAskMentor={handleAskMentor}
                  />
                )}

                {activeTab === 'sectTask' && (
                  <SectTaskPage
                    db={db}
                    G={G}
                    onRunSectTask={handleRunSectTask}
                    onGoSect={() => handleSelectTab('sect')}
                  />
                )}

                {activeTab === 'tourney' && (
                  <TourneyPage
                    db={db}
                    G={G}
                    nowMs={nowMs}
                    onRunTourney={handleRunTourney}
                    onGoSect={() => handleSelectTab('sect')}
                  />
                )}

                {activeTab === 'map' && (
                  <MapPage
                    db={db}
                    G={G}
                    siegeNotify={meta.siegeNotify !== false}
                    onToggleSiegeNotify={handleToggleSiegeNotify}
                    onAttackCity={handleAttackCity}
                    onFortifyCity={handleFortifyCity}
                  />
                )}

                {activeTab === 'adventure' && (
                  <AdventurePage
                    db={db}
                    G={G}
                    nowMs={nowMs}
                    onRunAdventure={handleRunAdventure}
                  />
                )}

                {activeTab === 'tower' && (
                  <TowerPage
                    db={db}
                    G={G}
                    onFightTower={handleFightTower}
                    onSweepTower={handleSweepTower}
                  />
                )}

                {activeTab === 'dungeon' && (
                  <DungeonPage
                    db={db}
                    G={G}
                    onEnterDungeon={handleEnterDungeon}
                  />
                )}

                {activeTab === 'shop' && (
                  <ShopPage
                    db={db}
                    G={G}
                    rates={computed.rt}
                    mode={shopMode}
                    onChangeMode={setShopMode}
                    onBuyShopItem={handleBuyShopItem}
                    onBuyOrEquipGear={handleEquipOrBuy}
                    onSellItem={handleSellItem}
                  />
                )}

                {activeTab === 'rank' && (
                  <RankPage
                    db={db}
                    G={G}
                    onDuelNpc={handleDuelNpc}
                    onWorshipNpc={handleWorshipNpc}
                    onClaimTop100={handleClaimTop100}
                  />
                )}

                {activeTab === 'ach' && (
                  <AchPage db={db} G={G} meta={meta} onEquipTitle={handleEquipTitle} />
                )}
              </div>
            </main>
          </div>

          <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
        </>
      )}

      {needStart && <StartModal db={db} onConfirm={handleStartNewGame} />}

      <OfflineIndicator />
      <ToastBar toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />

      <GameModals
        offlineReward={offlineReward}
        onCloseOffline={() => setOfflineReward(null)}
        inboxOpen={inboxOpen}
        inbox={G?.inbox || []}
        onCloseInbox={() => setInboxOpen(false)}
        onResolveInbox={handleResolveInbox}
        eventOutcome={eventOutcome}
        onCloseEventOutcome={() => setEventOutcome(null)}
        saveModalOpen={saveModalOpen}
        saveCode={G && db && saveModalOpen ? encodeSaveCode(G, db) : ''}
        onCloseSaveModal={() => setSaveModalOpen(false)}
        onCopySaveCode={() => {
          if (!G || !db) return;
          navigator.clipboard?.writeText(encodeSaveCode(G, db)).then(
            () => showToast('精簡存檔碼已複製到剪貼簿！', 'gold'),
            () => showToast('請手動全選上方存檔碼複製')
          );
        }}
        onImportSaveCode={handleImportSaveCode}
        onRequestReincarnate={handleRequestReincarnate}
        siegeNotify={meta.siegeNotify !== false}
        onToggleSiegeNotify={handleToggleSiegeNotify}
        onOpenTutorial={() => setTutorialOpen(true)}
        confirmState={confirmState}
        onCloseConfirm={() => setConfirmState(null)}
        dungeonReport={dungeonReport}
        onCloseDungeon={() => setDungeonReport(null)}
      />

      <TutorialModal
        open={tutorialOpen && !needStart && Boolean(G)}
        playerName={G?.playerName || '道友'}
        rootName={G?.root.name || ''}
        originName={G?.origin.name || ''}
        onPreviewTab={handleSelectTab}
        onFinish={() => setTutorialOpen(false)}
      />

      <BattleModal
        battle={activeBattle}
        onBattleEndReached={(b) => {
          triggerHaptic(b.win ? (b.hadCrit ? 'crit' : 'success') : 'danger');
          showToast(b.outcomeTitle, b.win ? 'gold' : 'red');
        }}
        onClose={() => {
          setActiveBattle(null);
          if (pendingDungeonReport) {
            setDungeonReport(pendingDungeonReport);
            setPendingDungeonReport(null);
          }
        }}
      />
    </div>
  );
}
