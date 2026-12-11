import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Coins,
  Compass,
  Maximize2,
  Minimize2,
  Swords,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  calcArmyPower,
  calcRates,
  fmt,
  fmtTime,
  formatClockHM,
  getCityDefenseDetail,
  getCoalitionExpectedCount,
  getFortifyCost,
  getMaxExtraDef,
  getNextEvenHourMs,
  getSectCityTaxBonus,
  getSectRecruitInfo,
  MANUAL_SIEGE_CD_SEC,
  MIN_MANUAL_SIEGE_POP,
  MIN_SIEGE_COMMAND_RANK,
} from '../../game/engine';
import type { CityConfig, GameDB, GameState } from '../../game/types';
import { GameBtn } from '../ui';

interface MapPageProps {
  db: GameDB;
  G: GameState;
  nowMs: number;
  siegeNotify: boolean;
  onToggleSiegeNotify: () => void;
  onAttackCity: (cityId: string) => void;
  onFortifyCity: (cityId: string) => void;
}

const GRID_COLS = 16;
const GRID_ROWS = 9;

function getShortCityName(city: CityConfig): string {
  if (city.id === 'sect_base_03') return '少林';
  if (city.id === 'sect_base_08') return '唐門';
  return city.name.slice(0, 2);
}

export const MapPage: React.FC<MapPageProps> = ({
  db,
  G,
  nowMs,
  siegeNotify,
  onToggleSiegeNotify,
  onAttackCity,
  onFortifyCity,
}) => {
  const isNarrowViewport = () =>
    typeof window !== 'undefined' && window.innerWidth < 768;

  const myCitiesCount = useMemo(
    () => (G.sect ? db.cities.filter((c) => G.cityOwner[c.id] === G.sect).length : 0),
    [db.cities, G.cityOwner, G.sect]
  );

  const attackableIds = useMemo(() => {
    const set = new Set<string>();
    if (!G.sect) return set;
    db.cities.forEach((c) => {
      if (G.cityOwner[c.id] === G.sect) return;
      if (myCitiesCount === 0 || c.adj.some((nid) => G.cityOwner[nid] === G.sect)) {
        set.add(c.id);
      }
    });
    return set;
  }, [db.cities, G.cityOwner, G.sect, myCitiesCount]);

  // 預設優先選中「第一個可攻打城池」，若未入宗則選第一座無主城池
  const initialCityId = useMemo(() => {
    if (G.sect) {
      const atk = db.cities.find((c) => attackableIds.has(c.id));
      if (atk) return atk.id;
      const owned = db.cities.find((c) => G.cityOwner[c.id] === G.sect);
      if (owned) return owned.id;
    }
    return db.cities.find((c) => c.type === 'city')?.id || db.cities[0]?.id || 'city_01';
  }, [attackableIds, db.cities, G.cityOwner, G.sect]);

  const [selectedCityId, setSelectedCityId] = useState<string>(initialCityId);
  const [cityListOpen, setCityListOpen] = useState<boolean>(false);
  const [cityListFilter, setCityListFilter] = useState<
    'owned' | 'all' | 'attackable' | 'base' | 'royal' | 'neutral'
  >('owned');
  const [citySearch, setCitySearch] = useState<string>('');
  // 手機／窄螢幕（與底部導覽列相同 < 768px 斷點）預設開啟全景無須滑動模式
  const [overviewMode, setOverviewMode] = useState<boolean>(() => isNarrowViewport());
  const userToggledMode = useRef<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const didInitialCenter = useRef<boolean>(false);

  useEffect(() => {
    const onResize = () => {
      if (!userToggledMode.current) {
        setOverviewMode(isNarrowViewport());
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dragState = useRef<{
    active: boolean;
    moved: boolean;
    sx: number;
    sy: number;
    sl: number;
    st: number;
  }>({
    active: false,
    moved: false,
    sx: 0,
    sy: 0,
    sl: 0,
    st: 0,
  });

  const selectedCity = db.cities.find((c) => c.id === selectedCityId) || db.cities[0];

  // Map (x: 1..12, y: 1..6) lookup
  const { cellMap, cityById, edges } = useMemo(() => {
    const cMap = new Map<string, CityConfig>();
    const idMap = new Map<string, CityConfig>();
    db.cities.forEach((c) => {
      cMap.set(`${c.x},${c.y}`, c);
      idMap.set(c.id, c);
    });

    const edgeList: Array<{ from: CityConfig; to: CityConfig }> = [];
    const seen = new Set<string>();
    db.cities.forEach((a) => {
      a.adj.forEach((bId) => {
        const b = idMap.get(bId);
        if (!b) return;
        const key = a.id < b.id ? `${a.id}__${b.id}` : `${b.id}__${a.id}`;
        if (seen.has(key)) return;
        seen.add(key);
        edgeList.push({ from: a, to: b });
      });
    });

    return { cellMap: cMap, cityById: idMap, edges: edgeList };
  }, [db.cities]);

  const ownerId = selectedCity ? G.cityOwner[selectedCity.id] : null;
  const ownerName = ownerId
    ? db.sects.find((s) => s.id === ownerId)?.name || '朝廷/強敵'
    : selectedCity?.type === 'royal'
      ? '朝廷禁軍駐守'
      : '無主之地';
  const defDetail = selectedCity ? getCityDefenseDetail(G, selectedCity) : null;
  const stoneSecNow = useMemo(() => calcRates(db, G).stoneSec, [db, G]);
  const maxExtraDef = defDetail ? getMaxExtraDef(defDetail.baseMax) : 500;
  const fortifyMaxed = Boolean(defDetail && defDetail.extraDef >= maxExtraDef);
  const fortifyCost =
    selectedCity && defDetail
      ? getFortifyCost(defDetail.baseMax, defDetail.extraDef, stoneSecNow)
      : 1200;
  const myTaxDebuffEnd = G.sect ? G.baseTaxDebuffEnd?.[G.sect] || 0 : 0;
  const myTaxDebuffLeftSec =
    myTaxDebuffEnd > nowMs ? Math.ceil((myTaxDebuffEnd - nowMs) / 1000) : 0;
  const selectedOwnerDebuffEnd = ownerId ? G.baseTaxDebuffEnd?.[ownerId] || 0 : 0;
  const selectedOwnerDebuffLeftSec =
    selectedOwnerDebuffEnd > nowMs ? Math.ceil((selectedOwnerDebuffEnd - nowMs) / 1000) : 0;
  const myArmy = calcArmyPower(db, G, G.sect);
  const mySectPop = G.sect
    ? G.sectPop[G.sect] || db.sects.find((s) => s.id === G.sect)?.pop || 260
    : 0;
  const manualCdLeftSec =
    G.manualSiegeCdEnd && G.manualSiegeCdEnd > nowMs
      ? Math.ceil((G.manualSiegeCdEnd - nowMs) / 1000)
      : 0;
  const hasEnoughTroops = mySectPop >= MIN_MANUAL_SIEGE_POP;
  const canLeadSiege = Boolean(G.sect) && G.sectRank >= MIN_SIEGE_COMMAND_RANK;
  const reqSiegeRankName = db.sectRanks[MIN_SIEGE_COMMAND_RANK]?.name || '內門執事';
  const mySectRankName = db.sectRanks[G.sectRank]?.name || '記名弟子';
  const canAttack =
    Boolean(selectedCity) &&
    canLeadSiege &&
    ownerId !== G.sect &&
    (selectedCity.adj.some((nid) => G.cityOwner[nid] === G.sect) || myCitiesCount === 0);
  const canLaunchAttack = canAttack && manualCdLeftSec === 0 && hasEnoughTroops;
  const nextEvenMs = getNextEvenHourMs(nowMs);
  const nextEvenLabel = formatClockHM(nextEvenMs, nowMs);
  const npcSiegeCdLeft = Math.max(0, Math.ceil((nextEvenMs - nowMs) / 1000));
  const pendingOrders = useMemo(() => {
    if (!G.pendingSiege || G.pendingSiege.orders.length === 0) return [];
    return G.pendingSiege.orders;
  }, [G.pendingSiege]);
  const pendingTargetMs = G.pendingSiege?.executeAtMs || nextEvenMs;
  const pendingTimeLabel = formatClockHM(pendingTargetMs, nowMs);
  const pendingCountdown = G.pendingSiege
    ? Math.max(0, Math.ceil((pendingTargetMs - nowMs) / 1000))
    : 0;

  const groupedCities = useMemo(() => {
    const attackable: CityConfig[] = [];
    const owned: CityConfig[] = [];
    const others: CityConfig[] = [];
    db.cities.forEach((c) => {
      if (G.sect && G.cityOwner[c.id] === G.sect) owned.push(c);
      else if (attackableIds.has(c.id)) attackable.push(c);
      else others.push(c);
    });
    return { attackable, owned, others };
  }, [attackableIds, db.cities, G.cityOwner, G.sect]);

  const nextAttackableCity = groupedCities.attackable[0] || null;

  const sectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    db.sects.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [db.sects]);

  const taxSummary = useMemo(() => {
    const owned = groupedCities.owned;
    const rawBonus = owned.reduce((acc, c) => acc + (c.tax || 1) * 0.02, 0);
    const effectiveBonus = getSectCityTaxBonus(db, G);
    const totalTaxMult = owned.reduce((acc, c) => acc + (c.tax || 1), 0);
    return {
      ownedCount: owned.length,
      totalTaxMult,
      rawBonusPct: rawBonus * 100,
      effectiveBonusPct: effectiveBonus * 100,
      capped: rawBonus > 0.6001,
    };
  }, [db, G, groupedCities.owned]);

  const recruitSummary = useMemo(() => {
    const info = getSectRecruitInfo(groupedCities.owned);
    const curGain = !G.sect
      ? 0
      : mySectPop >= info.popCap
        ? 0
        : mySectPop < info.isLowThreshold
          ? info.lowGain
          : info.normalGain;
    return {
      ...info,
      curGain,
    };
  }, [G.sect, groupedCities.owned, mySectPop]);

  const cityCounts = useMemo(() => {
    let base = 0;
    let royal = 0;
    let neutral = 0;
    db.cities.forEach((c) => {
      if (c.type === 'base') base += 1;
      if (c.type === 'royal') royal += 1;
      if (!G.cityOwner[c.id] && c.type !== 'royal') neutral += 1;
    });
    return {
      owned: groupedCities.owned.length,
      all: db.cities.length,
      attackable: groupedCities.attackable.length,
      base,
      royal,
      neutral,
    };
  }, [db.cities, G.cityOwner, groupedCities.attackable.length, groupedCities.owned.length]);

  const filteredModalCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    return db.cities.filter((c) => {
      const ownId = G.cityOwner[c.id];
      if (cityListFilter === 'owned' && (!G.sect || ownId !== G.sect)) return false;
      if (cityListFilter === 'attackable' && !attackableIds.has(c.id)) return false;
      if (cityListFilter === 'base' && c.type !== 'base') return false;
      if (cityListFilter === 'royal' && c.type !== 'royal') return false;
      if (cityListFilter === 'neutral' && (Boolean(ownId) || c.type === 'royal')) return false;

      if (!q) return true;
      const ownName = ownId
        ? sectNameMap.get(ownId) || ''
        : c.type === 'royal'
          ? '朝廷禁軍'
          : '無主之地';
      return (
        c.name.toLowerCase().includes(q) ||
        ownName.toLowerCase().includes(q) ||
        (c.desc || '').toLowerCase().includes(q)
      );
    });
  }, [attackableIds, cityListFilter, citySearch, db.cities, G.cityOwner, G.sect, sectNameMap]);

  const cellW = Math.round(86 * zoom);
  const cellH = Math.round(66 * zoom);
  const gapPx = Math.round(18 * zoom);
  const mapW = GRID_COLS * cellW + (GRID_COLS - 1) * gapPx;
  const mapH = GRID_ROWS * cellH + (GRID_ROWS - 1) * gapPx;

  const getCityCenter = useCallback(
    (c: CityConfig) => ({
      cx: (c.x - 1) * (cellW + gapPx) + cellW / 2,
      cy: (c.y - 1) * (cellH + gapPx) + cellH / 2,
    }),
    [cellW, cellH, gapPx]
  );

  const centerOnCity = useCallback(
    (city: CityConfig | undefined, smooth = true) => {
      const el = scrollRef.current;
      if (!el || !city) return;
      const { cx, cy } = getCityCenter(city);
      const targetLeft = Math.max(0, cx + 16 - el.clientWidth / 2);
      const targetTop = Math.max(0, cy + 16 - el.clientHeight / 2);
      el.scrollTo({
        left: targetLeft,
        top: targetTop,
        behavior: smooth ? 'smooth' : 'auto',
      });
    },
    [getCityCenter]
  );

  useEffect(() => {
    if (overviewMode || didInitialCenter.current) return;
    didInitialCenter.current = true;
    const city = cityById.get(selectedCityId) || db.cities[0];
    if (city) {
      window.requestAnimationFrame(() => centerOnCity(city, false));
    }
  }, [centerOnCity, cityById, db.cities, overviewMode, selectedCityId]);

  const handleSelectAndFocus = (city: CityConfig) => {
    setSelectedCityId(city.id);
    if (!overviewMode) {
      centerOnCity(city, true);
    }
  };

  return (
    <div className="space-y-2">
      {/* 頂部操作面板：置於最上方，滑到最上面即可直接選城並按下攻打或固防 */}
      <section className="rounded-2xl border border-[#242e3b] bg-[#121820]/95 shadow-lg overflow-hidden">
        {/* 第一列：標題與快捷切換 */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#202935] bg-[#151c26]">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2 className="text-sm font-bold text-[#f3d473]">九州輿圖</h2>
            <span className="text-[11px] text-[#94a3b8] tabular-nums">
              {myCitiesCount}/{db.cities.length}城
              {G.sect ? ` · 兵員${fmt(mySectPop)}/${fmt(recruitSummary.popCap)}人` : ''} · 軍力{fmt(myArmy)}點 · 下輪攻城{' '}
              {nextEvenLabel}（{fmtTime(npcSiegeCdLeft)}，偶數整點）
              {manualCdLeftSec > 0 ? ` · 親征冷卻 ${fmtTime(manualCdLeftSec)}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <GameBtn
              size="sm"
              variant="gold"
              onClick={() => {
                setCityListFilter(G.sect && myCitiesCount > 0 ? 'owned' : 'all');
                setCitySearch('');
                setCityListOpen(true);
              }}
              title="查看九州城池總覽與當前佔領城池稅收"
            >
              <Coins className="w-3.5 h-3.5 mr-0.5" />
              城池稅收
            </GameBtn>
            <GameBtn
              size="sm"
              variant={siegeNotify ? 'gold' : 'default'}
              onClick={onToggleSiegeNotify}
              title={siegeNotify ? '點擊關閉攻城前 30 分鐘手機推播提醒' : '點擊開啟攻城前 30 分鐘手機推播提醒'}
            >
              {siegeNotify ? (
                <>
                  <Bell className="w-3.5 h-3.5 mr-0.5" />
                  通知開
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5 mr-0.5" />
                  通知關
                </>
              )}
            </GameBtn>
            {G.sect && (
              <GameBtn
                size="sm"
                onClick={() => {
                  const mine = db.cities.find((c) => G.cityOwner[c.id] === G.sect);
                  if (mine) handleSelectAndFocus(mine);
                }}
                title="定位我宗領地"
              >
                <Compass className="w-3.5 h-3.5 mr-0.5" />
                我宗
              </GameBtn>
            )}
            {nextAttackableCity && (
              <GameBtn
                size="sm"
                variant="gold"
                onClick={() => handleSelectAndFocus(nextAttackableCity)}
                title="切換到可攻打據點"
              >
                <Swords className="w-3.5 h-3.5 mr-0.5" />
                可攻
              </GameBtn>
            )}
            <GameBtn
              size="sm"
              variant={overviewMode ? 'gold' : 'default'}
              onClick={() => {
                userToggledMode.current = true;
                const next = !overviewMode;
                setOverviewMode(next);
                if (!next && selectedCity) {
                  window.requestAnimationFrame(() => centerOnCity(selectedCity, false));
                }
              }}
              title={overviewMode ? '切換為放大詳圖' : '切換為全圖總覽（免滑動）'}
            >
              {overviewMode ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5 mr-0.5" />
                  詳圖
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5 mr-0.5" />
                  全景
                </>
              )}
            </GameBtn>
            {!overviewMode && (
              <>
                <GameBtn
                  size="sm"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                  aria-label="縮小地圖"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </GameBtn>
                <GameBtn
                  size="sm"
                  onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
                  aria-label="放大地圖"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </GameBtn>
              </>
            )}
          </div>
        </div>

        {/* 第二列：直選城池 + 當前城池狀態與攻打／固防按鈕（免往下滑即可操作） */}
        {selectedCity && (
          <div className="px-2.5 py-2 border-b border-[#1e2734] bg-[#0f151d] space-y-1.5">
            <div className="flex items-center gap-2">
              <select
                id="city-quick-pick"
                aria-label="直選九州據點"
                value={selectedCity.id}
                onChange={(e) => {
                  const ct = cityById.get(e.target.value);
                  if (ct) handleSelectAndFocus(ct);
                }}
                className="flex-1 min-w-0 rounded-lg border border-[#2a3647] bg-[#141c27] px-2 py-1.5 text-xs text-[#f3d473] font-bold"
              >
                {groupedCities.attackable.length > 0 && (
                  <optgroup label="可進軍攻打目標">
                    {groupedCities.attackable.map((c) => (
                      <option key={c.id} value={c.id}>
                        [可攻{c.type === 'base' ? '總壇' : ''}] {c.name}（守軍{' '}
                        {fmt(getCityDefenseDetail(G, c).totalDef)}）
                      </option>
                    ))}
                  </optgroup>
                )}
                {groupedCities.owned.length > 0 && (
                  <optgroup label="我宗已佔領據點">
                    {groupedCities.owned.map((c) => (
                      <option key={c.id} value={c.id}>
                        [我宗] {c.name}（守軍 {fmt(getCityDefenseDetail(G, c).totalDef)}）
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="其他九州據點">
                  {groupedCities.others.map((c) => {
                    const own = G.cityOwner[c.id];
                    const tag = own ? '[敵宗]' : c.type === 'royal' ? '[朝廷]' : '[無主]';
                    return (
                      <option key={c.id} value={c.id}>
                        {tag} {c.name}（守軍 {fmt(getCityDefenseDetail(G, c).totalDef)}）
                      </option>
                    );
                  })}
                </optgroup>
              </select>

              <div className="shrink-0">
                {G.sect ? (
                  ownerId === G.sect ? (
                    <GameBtn
                      size="sm"
                      variant="gold"
                      disabled={fortifyMaxed || G.stone < fortifyCost}
                      title={
                        fortifyMaxed
                          ? `本城額外固防已達上限（+${fmt(maxExtraDef)}）`
                          : `額外固防上限 +${fmt(maxExtraDef)}（目前 +${fmt(defDetail?.extraDef || 0)}）`
                      }
                      onClick={() => onFortifyCity(selectedCity.id)}
                    >
                      {fortifyMaxed
                        ? `固防已滿 (+${fmt(maxExtraDef)})`
                        : `額外固防 +100 (${fmt(fortifyCost)}石)`}
                    </GameBtn>
                  ) : (
                    <GameBtn
                      size="sm"
                      variant="gold"
                      disabled={!canLaunchAttack}
                      title={
                        !canLeadSiege
                          ? `需晉升【${reqSiegeRankName}】以上方可親自帶隊攻城`
                          : !canAttack
                            ? '僅可攻打與本宗領地實線相連的據點'
                            : manualCdLeftSec > 0
                              ? `大軍休整冷卻中（每次親征冷卻 ${fmtTime(MANUAL_SIEGE_CD_SEC)}，剩餘 ${fmtTime(manualCdLeftSec)}）`
                              : !hasEnoughTroops
                                ? `本宗兵員不足 ${MIN_MANUAL_SIEGE_POP} 人（目前 ${mySectPop} 人），需等待偶數整點募兵恢復`
                                : selectedCity.type === 'base'
                                  ? `奇襲敵宗總壇（消耗約 12%~18% 兵員，冷卻 ${fmtTime(MANUAL_SIEGE_CD_SEC)}）：攻破使敵宗減稅 2 小時並掠奪靈石`
                                  : `親率宗門大軍攻打此城（消耗約 12%~18% 兵員，冷卻 ${fmtTime(MANUAL_SIEGE_CD_SEC)}）`
                      }
                      onClick={() => onAttackCity(selectedCity.id)}
                    >
                      {!canLeadSiege
                        ? `需${reqSiegeRankName}`
                        : !canAttack
                          ? '未相連'
                          : manualCdLeftSec > 0
                            ? `休整 ${fmtTime(manualCdLeftSec)}`
                            : !hasEnoughTroops
                              ? `兵員不足 (${mySectPop})`
                              : selectedCity.type === 'base'
                                ? '奇襲總壇'
                                : '揮師攻打'}
                    </GameBtn>
                  )
                ) : (
                  <span className="text-[11px] text-[#f87171]">未入宗門</span>
                )}
              </div>
            </div>

            {myTaxDebuffLeftSec > 0 && (
              <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-2.5 py-1.5 text-[11px] text-rose-200 font-semibold tabular-nums">
                【總壇稅收受創】我宗總壇遭敵攻破，稅收減半（靈石收益 -50%），剩餘 {fmtTime(myTaxDebuffLeftSec)}
              </div>
            )}

            {G.sect && myCitiesCount >= 6 && (
              <div className="rounded-lg border border-amber-500/45 bg-amber-950/35 px-2.5 py-1.5 text-[11px] text-amber-200 font-semibold tabular-nums">
                【樹大招風】我宗佔領已達 {myCitiesCount} 座據點（超過 5 座），各派聯軍戒心大增：每輪平均約{' '}
                {getCoalitionExpectedCount(myCitiesCount).toFixed(1)} 路聯軍進犯我方（每多 3 城平均 +1 次）！
              </div>
            )}

            {G.pendingSiege && pendingCountdown > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-[#18151d] px-2.5 py-1.5 text-[11px] space-y-1">
                {pendingOrders.length === 0 ? (
                  <div className="text-[#94a3b8]">
                    【九州軍情】{pendingTimeLabel} 整點（{fmtTime(pendingCountdown)}後）各派按兵不動，本輪暫無出兵目標。
                  </div>
                ) : (
                  pendingOrders.map((ord, i) => {
                    const targetCity = cityById.get(ord.targetCityId);
                    const targetOwnerId = G.cityOwner[ord.targetCityId];
                    const targetOwnerName = targetOwnerId
                      ? db.sects.find((s) => s.id === targetOwnerId)?.name || '敵宗'
                      : targetCity?.type === 'royal'
                        ? '朝廷'
                        : '無主';
                    const isDefense =
                      !ord.isPlayerSect && Boolean(G.sect) && targetOwnerId === G.sect;
                    return (
                      <div
                        key={`${ord.attackerSectId}-${ord.targetCityId}-${i}`}
                        className="flex flex-wrap items-center justify-between gap-1"
                      >
                        <span
                          className={
                            isDefense
                              ? 'text-rose-200 font-semibold'
                              : ord.isPlayerSect
                                ? 'text-[#f3d473] font-semibold'
                                : 'text-sky-200'
                          }
                        >
                          {ord.isCoalition
                            ? `【聯軍來犯】${ord.attackerName}將於 ${pendingTimeLabel}（${fmtTime(pendingCountdown)}後）進攻我方【${ord.targetCityName}】！`
                            : isDefense
                              ? `【邊關警訊】${ord.attackerName}將於 ${pendingTimeLabel}（${fmtTime(pendingCountdown)}後）攻打我方【${ord.targetCityName}】！`
                              : ord.isPlayerSect
                                ? `【宗門出征】本宗大軍將於 ${pendingTimeLabel}（${fmtTime(pendingCountdown)}後）攻打【${ord.targetCityName}】。`
                                : `【NPC動向】${ord.attackerName}將於 ${pendingTimeLabel}（${fmtTime(pendingCountdown)}後）進攻（${targetOwnerName}）【${ord.targetCityName}】。`}
                        </span>
                        {targetCity && (
                          <button
                            type="button"
                            onClick={() => handleSelectAndFocus(targetCity)}
                            className="text-[10px] px-1.5 py-0.5 rounded border border-[#334155] bg-[#111827] text-[#cbd5e1] hover:text-[#f3d473]"
                          >
                            查看目標
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {defDetail && (
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-[#cbd5e1] tabular-nums">
                <span>
                  <b className="text-[#f3d473]">{selectedCity.name}</b> · {ownerName} · 守軍{' '}
                  <b className="text-[#60a5fa]">{fmt(defDetail.totalDef)}點</b>
                  <span className="text-[#94a3b8]">
                    （基礎 {fmt(defDetail.baseCur)}/{fmt(defDetail.baseMax)}
                    {defDetail.extraDef > 0 ? ` + 固防 ${fmt(defDetail.extraDef)}` : ' + 固防 0'}）
                  </span>
                </span>
                <span className="text-[#8b9bb0]">
                  稅收 {selectedCity.tax}x · 募兵 +{selectedCity.rec}/2時 · {selectedCity.desc}
                  {selectedCity.type === 'base' && ' · 總壇破防不易主（減稅2時）'}
                  {selectedCity.type === 'base' &&
                    selectedOwnerDebuffLeftSec > 0 &&
                    ` · 減稅中(${fmtTime(selectedOwnerDebuffLeftSec)})`}
                </span>
              </div>
            )}

            {G.sect && !canLeadSiege && (
              <div className="text-[11px] text-amber-300/90 leading-snug">
                目前為【{mySectRankName}】，個人戰力已併入本派軍陣（宗門會自動出征攻城）；晉升【{reqSiegeRankName}】解鎖親征帶隊
              </div>
            )}
          </div>
        )}

        {/* 第三區：全圖或放大詳圖 */}
        {overviewMode ? (
          <div className="bg-[#090e15] p-1.5 sm:p-2 select-none overflow-x-auto">
            <div className="relative w-full min-w-[540px] sm:min-w-0 aspect-[16/9] min-h-[240px] max-h-[420px]">
              <svg
                viewBox="0 0 1600 900"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-0"
              >
                {edges.map(({ from, to }) => {
                  const x1 = (from.x - 0.5) * 100;
                  const y1 = (from.y - 0.5) * 100;
                  const x2 = (to.x - 0.5) * 100;
                  const y2 = (to.y - 0.5) * 100;
                  const isSelEdge =
                    selectedCity && (from.id === selectedCity.id || to.id === selectedCity.id);
                  return (
                    <line
                      key={`${from.id}-${to.id}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isSelEdge ? '#f3d473' : 'rgba(212, 175, 55, 0.38)'}
                      strokeWidth={isSelEdge ? 9 : 4.5}
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              <div className="relative z-10 grid grid-cols-[repeat(16,minmax(0,1fr))] grid-rows-[repeat(9,minmax(0,1fr))] w-full h-full">
                {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, idx) => {
                  const gx = (idx % GRID_COLS) + 1;
                  const gy = Math.floor(idx / GRID_COLS) + 1;
                  const city = cellMap.get(`${gx},${gy}`);

                  if (!city) {
                    return <div key={`ov-empty-${gx}-${gy}`} className="pointer-events-none" />;
                  }

                  const cOwner = G.cityOwner[city.id];
                  const isMine = Boolean(G.sect && cOwner === G.sect);
                  const isEnemy = Boolean(cOwner && !isMine);
                  const isRoyal = !cOwner && city.type === 'royal';
                  const isSelected = selectedCity?.id === city.id;
                  const isAtk = attackableIds.has(city.id);

                  return (
                    <div key={city.id} className="p-[1.5px] sm:p-[2.5px] flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => setSelectedCityId(city.id)}
                        title={`${city.name}（守軍 ${fmt(getCityDefenseDetail(G, city).totalDef)}）`}
                        className={`w-full h-full rounded-[5px] border flex items-center justify-center text-[8px] sm:text-[10px] font-bold leading-none transition-transform active:scale-90 ${
                          isSelected
                            ? 'ring-2 ring-[#f3d473] shadow-md z-10 scale-105'
                            : isAtk
                              ? 'ring-1 ring-amber-300/80'
                              : ''
                        } ${
                          isMine
                            ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                            : isEnemy
                              ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                              : isRoyal
                                ? 'bg-amber-950/90 border-amber-500 text-amber-100'
                                : 'bg-[#17202c] border-[#475569] text-[#e2e8f0]'
                        }`}
                      >
                        {getShortCityName(city)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={scrollRef}
            onPointerDown={(e) => {
              if (e.pointerType === 'touch') return;
              const el = scrollRef.current;
              if (!el) return;
              dragState.current = {
                active: true,
                moved: false,
                sx: e.clientX,
                sy: e.clientY,
                sl: el.scrollLeft,
                st: el.scrollTop,
              };
            }}
            onPointerMove={(e) => {
              const ds = dragState.current;
              const el = scrollRef.current;
              if (!ds.active || !el) return;
              const dx = e.clientX - ds.sx;
              const dy = e.clientY - ds.sy;
              if (!ds.moved && Math.hypot(dx, dy) > 6) {
                ds.moved = true;
              }
              if (ds.moved) {
                el.scrollLeft = ds.sl - dx;
                el.scrollTop = ds.st - dy;
              }
            }}
            onPointerUp={() => {
              if (dragState.current.moved) {
                suppressClickRef.current = true;
                window.setTimeout(() => {
                  suppressClickRef.current = false;
                }, 50);
              }
              dragState.current.active = false;
              dragState.current.moved = false;
            }}
            onPointerCancel={() => {
              dragState.current.active = false;
              dragState.current.moved = false;
            }}
            style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
            className="relative w-full h-[36dvh] min-h-[200px] max-h-[340px] sm:h-[390px] sm:max-h-[420px] overflow-auto overscroll-contain bg-[#090e15] p-4 select-none"
          >
            <div className="relative" style={{ width: `${mapW}px`, height: `${mapH}px` }}>
              <svg
                width={mapW}
                height={mapH}
                className="absolute inset-0 pointer-events-none z-0"
              >
                {edges.map(({ from, to }) => {
                  const p1 = getCityCenter(from);
                  const p2 = getCityCenter(to);
                  const isSelectedEdge =
                    selectedCity && (from.id === selectedCity.id || to.id === selectedCity.id);
                  return (
                    <line
                      key={`${from.id}-${to.id}`}
                      x1={p1.cx}
                      y1={p1.cy}
                      x2={p2.cx}
                      y2={p2.cy}
                      stroke={isSelectedEdge ? '#f3d473' : 'rgba(212, 175, 55, 0.42)'}
                      strokeWidth={isSelectedEdge ? 3.5 : 2.2}
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              <div
                className="relative z-10 grid grid-cols-[repeat(16,minmax(0,1fr))]"
                style={{ gap: `${gapPx}px`, width: `${mapW}px` }}
              >
                {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, idx) => {
                  const gx = (idx % GRID_COLS) + 1;
                  const gy = Math.floor(idx / GRID_COLS) + 1;
                  const city = cellMap.get(`${gx},${gy}`);

                  if (!city) {
                    return (
                      <div
                        key={`empty-${gx}-${gy}`}
                        style={{ width: `${cellW}px`, height: `${cellH}px` }}
                        className="pointer-events-none"
                      />
                    );
                  }

                  const cOwner = G.cityOwner[city.id];
                  const isMine = Boolean(G.sect && cOwner === G.sect);
                  const isEnemy = Boolean(cOwner && !isMine);
                  const isRoyal = !cOwner && city.type === 'royal';
                  const isSelected = selectedCity?.id === city.id;
                  const isNeighborOfSelected = Boolean(
                    selectedCity && selectedCity.adj.includes(city.id)
                  );
                  const cDef = getCityDefenseDetail(G, city);

                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false;
                          return;
                        }
                        setSelectedCityId(city.id);
                      }}
                      style={{
                        width: `${cellW}px`,
                        height: `${cellH}px`,
                        touchAction: 'pan-x pan-y',
                      }}
                      className={`flex flex-col items-center justify-between rounded-xl border p-1.5 text-center transition-transform active:scale-95 ${
                        isSelected
                          ? 'ring-2 ring-[#f3d473] shadow-lg'
                          : isNeighborOfSelected
                            ? 'ring-1 ring-[#f3d473]/60'
                            : ''
                      } ${
                        isMine
                          ? 'bg-emerald-950/95 border-emerald-400/80 text-emerald-100'
                          : isEnemy
                            ? 'bg-rose-950/95 border-rose-400/80 text-rose-100'
                            : isRoyal
                              ? 'bg-amber-950/90 border-amber-500/70 text-amber-100'
                              : 'bg-[#17202c] border-[#334155] text-[#e2e8f0]'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[9px] leading-none opacity-80">
                        <span>
                          {city.type === 'base'
                            ? '總壇'
                            : city.type === 'royal'
                              ? '朝廷'
                              : '仙城'}
                        </span>
                        {cDef.extraDef > 0 && (
                          <span className="text-[#f3d473]">+{fmt(cDef.extraDef)}</span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold leading-tight break-words px-0.5">
                        {city.name}
                      </div>
                      <div className="text-[10px] tabular-nums opacity-85 leading-none">
                        守軍 {fmt(cDef.totalDef)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 底部直達鄰城快選列 + 精簡圖例 */}
        <div className="px-2.5 py-1.5 border-t border-[#1e2734] bg-[#0f151d] space-y-1">
          {selectedCity && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-[#8b9bb0]">直達鄰城：</span>
              {selectedCity.adj.map((nid) => {
                const nb = cityById.get(nid);
                if (!nb) return null;
                const nbMine = Boolean(G.sect && G.cityOwner[nb.id] === G.sect);
                const nbAtk = attackableIds.has(nb.id);
                return (
                  <button
                    key={nid}
                    type="button"
                    onClick={() => handleSelectAndFocus(nb)}
                    className={`px-2 py-0.5 rounded-md text-[10px] border transition-transform active:scale-95 ${
                      nbMine
                        ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                        : nbAtk
                          ? 'border-[#d4af37]/70 bg-[#261f0d] text-[#f3d473]'
                          : 'border-[#2f3c4d] bg-[#18212c] text-[#e2e8f0]'
                    }`}
                  >
                    {nb.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#8b9bb0]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-emerald-400" /> 我宗
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-rose-400" /> 敵宗
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-amber-400" /> 朝廷
            </span>
            <span>實線連通即可進軍</span>
          </div>
        </div>
      </section>

      {cityListOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
          onClick={() => setCityListOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl border border-[#d4af37]/45 bg-[#121820] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#232d3a] bg-[#161e29]">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#f3d473]">
                  九州城池與稅收總覽
                </h3>
                <p className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                  每座佔領城池依稅率提供（稅率 × 2%）靈石稅收加成，宗門合計上限 +60%
                </p>
              </div>
              <button
                type="button"
                aria-label="關閉城池稅收總覽"
                onClick={() => setCityListOpen(false)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#232d3a] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 我宗佔領城池稅收摘要 */}
            <div className="px-4 py-3 border-b border-[#202935] bg-[#0f151d] space-y-2">
              {G.sect ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl border border-[#232d3a] bg-[#141c27] px-3 py-2">
                      <div className="text-[11px] text-[#8b9bb0]">我宗佔領城池</div>
                      <div className="text-sm font-bold text-emerald-400 mt-0.5">
                        {taxSummary.ownedCount} / {db.cities.length} 座
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#232d3a] bg-[#141c27] px-3 py-2">
                      <div className="text-[11px] text-[#8b9bb0]">佔領城池總稅率</div>
                      <div className="text-sm font-bold text-[#f3d473] mt-0.5">
                        {taxSummary.totalTaxMult.toFixed(1)}x（原始 +{taxSummary.rawBonusPct.toFixed(1)}%）
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#232d3a] bg-[#141c27] px-3 py-2">
                      <div className="text-[11px] text-[#8b9bb0]">實際生效靈石稅收加成</div>
                      <div className="text-sm font-bold text-emerald-300 mt-0.5">
                        +{taxSummary.effectiveBonusPct.toFixed(1)}%
                        {taxSummary.capped ? '（已達上限）' : '（上限 +60%）'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#232d3a] bg-[#141c27] px-3 py-2">
                      <div className="text-[11px] text-[#8b9bb0]">宗門兵員與募兵速率</div>
                      <div className="text-sm font-bold text-sky-300 mt-0.5">
                        {fmt(mySectPop)} / {fmt(recruitSummary.popCap)} 人（
                        {recruitSummary.curGain > 0 ? `+${recruitSummary.curGain}/2時` : '已滿編'}）
                      </div>
                    </div>
                  </div>
                  {myTaxDebuffLeftSec > 0 && (
                    <div className="rounded-lg border border-rose-500/60 bg-rose-950/50 px-3 py-1.5 text-[11px] font-semibold text-rose-200 tabular-nums">
                      總壇遭攻破減稅期生效中：全體靈石產量 -50%（剩餘 {fmtTime(myTaxDebuffLeftSec)}）
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-[#232d3a] bg-[#141c27] px-3 py-2 text-xs text-[#94a3b8]">
                  尚未拜入宗門，拜入仙門並佔領城池後即可享有城池靈石稅收加成。
                </div>
              )}

              {/* 篩選分頁與搜尋列 */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'owned', label: `我宗佔領 (${cityCounts.owned})` },
                      { id: 'all', label: `全部城池 (${cityCounts.all})` },
                      { id: 'attackable', label: `可攻目標 (${cityCounts.attackable})` },
                      { id: 'base', label: `門派總壇 (${cityCounts.base})` },
                      { id: 'royal', label: `朝廷重鎮 (${cityCounts.royal})` },
                      { id: 'neutral', label: `無主之城 (${cityCounts.neutral})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCityListFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors tabular-nums ${
                        cityListFilter === tab.id
                          ? 'border-[#d4af37]/70 bg-[#2b220d] text-[#f3d473]'
                          : 'border-[#283342] bg-[#141b24] text-[#94a3b8] hover:text-[#e2e8f0]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="搜尋城池或門派..."
                  className="w-full sm:w-44 rounded-lg border border-[#2a3647] bg-[#141c27] px-2.5 py-1 text-xs text-[#e2e8f0] placeholder:text-[#64748b] focus:outline-none focus:border-[#d4af37]/60"
                />
              </div>
            </div>

            {/* 城池列表 */}
            <div className="overflow-y-auto p-3 space-y-2 flex-1">
              {filteredModalCities.length === 0 ? (
                <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-8 text-center text-xs text-[#8b9bb0]">
                  此分類目前沒有符合條件的城池
                </div>
              ) : (
                filteredModalCities.map((c) => {
                  const ownId = G.cityOwner[c.id];
                  const isMine = Boolean(G.sect && ownId === G.sect);
                  const isAtk = attackableIds.has(c.id);
                  const ownLabel = ownId
                    ? sectNameMap.get(ownId) || '敵對宗門'
                    : c.type === 'royal'
                      ? '朝廷禁軍'
                      : '無主之地';
                  const def = getCityDefenseDetail(G, c);
                  const taxPct = ((c.tax || 1) * 2).toFixed(1);
                  const typeLabel =
                    c.type === 'base' ? '門派總壇' : c.type === 'royal' ? '朝廷重鎮' : '九州名城';

                  return (
                    <div
                      key={c.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                        isMine
                          ? 'border-emerald-600/50 bg-[#0f1c18]'
                          : isAtk
                            ? 'border-[#d4af37]/45 bg-[#1b170e]'
                            : 'border-[#232d3a] bg-[#0e1319]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#f3d473] text-sm">{c.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#334155] bg-[#17202b] text-[#94a3b8]">
                            {typeLabel}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${
                              isMine
                                ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                                : ownId
                                  ? 'border-rose-500/50 bg-rose-950/60 text-rose-300'
                                  : c.type === 'royal'
                                    ? 'border-amber-500/50 bg-amber-950/60 text-amber-300'
                                    : 'border-[#334155] bg-[#18212d] text-[#cbd5e1]'
                            }`}
                          >
                            {ownLabel}
                          </span>
                          {isAtk && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#d4af37]/60 bg-[#2b220d] text-[#f3d473]">
                              可攻打
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#cbd5e1] tabular-nums">
                          <span className="text-emerald-300 font-semibold">
                            稅收：{c.tax}x（靈石 +{taxPct}%）
                          </span>
                          <span className="text-sky-300">募兵：+{c.rec}人/2時</span>
                          <span>
                            城防：{fmt(def.totalDef)}（基礎 {fmt(def.baseCur)}/{fmt(def.baseMax)}
                            {def.extraDef > 0 ? ` + 固防 ${fmt(def.extraDef)}` : ''}）
                          </span>
                        </div>
                        {c.desc && (
                          <div className="text-[11px] text-[#8b9bb0]">光環：{c.desc}</div>
                        )}
                      </div>

                      <div className="shrink-0 self-start sm:self-center">
                        <GameBtn
                          size="sm"
                          onClick={() => {
                            handleSelectAndFocus(c);
                            setCityListOpen(false);
                          }}
                        >
                          <Compass className="w-3.5 h-3.5" />
                          定位
                        </GameBtn>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
