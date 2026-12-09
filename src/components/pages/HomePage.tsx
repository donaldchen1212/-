import React from 'react';
import {
  fmt,
  fmtRate,
  fmtRatePerMin,
  getDemonDurationReduction,
  getDualCdReduction,
  getForgeCostDiscount,
  getMaxAlchemyQueue,
  getPartnerHouseBondBonus,
} from '../../game/engine';
import type { ComputedRates, ComputedStats, GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface HomePageProps {
  db: GameDB;
  G: GameState;
  st: ComputedStats;
  rt: ComputedRates;
  onUpgradeBuilding: (bldId: string) => void;
}

interface BuildingEfficiencyInfo {
  current: string;
  next: string | null;
  tone: string;
}

function getBuildingEfficiency(
  bldId: string,
  lv: number,
  maxCap: number,
  G: GameState,
  st: ComputedStats,
  rt: ComputedRates
): BuildingEfficiencyInfo {
  const canUp = lv < maxCap;
  const homeMult = 1 + st.homeBonus;

  switch (bldId) {
    case 'bld_01': {
      const qiFactor = homeMult * (1 + st.qiBonus) * Math.pow(3.0, G.r);
      const curSec = (1 + Math.max(0, lv - 1) * 0.65) * qiFactor;
      const deltaSec = 0.65 * qiFactor;
      return {
        current: `基礎吐納 +${fmtRate(curSec)}（約 ${fmtRatePerMin(curSec)}）`,
        next: canUp ? `下級 +${fmtRate(deltaSec)}（+${fmtRatePerMin(deltaSec)}）` : null,
        tone: 'text-[#4ade80]',
      };
    }
    case 'bld_02': {
      const stoneFactor = homeMult * Math.pow(3.65, G.r) * (1 + st.stoneBonus);
      const bldSec = lv * 0.075 * stoneFactor;
      const deltaSec = 0.075 * stoneFactor;
      return {
        current:
          lv > 0
            ? `礦脈產出 +${fmtRate(bldSec)}（${fmtRatePerMin(bldSec)}）· 總計 +${fmtRate(rt.stoneSec)}`
            : `尚未開採（洞府靈脈基礎 +${fmtRate(rt.stoneSec)}）`,
        next: canUp ? `下級 +${fmtRate(deltaSec)}（+${fmtRatePerMin(deltaSec)}）` : null,
        tone: 'text-[#f3d473]',
      };
    }
    case 'bld_03': {
      const herbFactor = homeMult * (1 + st.herbBonus) * Math.pow(2.8, G.r);
      const bldSec = lv * 0.08 * herbFactor;
      const deltaSec = 0.08 * herbFactor;
      const curPlots = lv > 0 ? Math.min(9, 2 + Math.floor(lv / 6)) : 0;
      const nextPlots = Math.min(9, 2 + Math.floor((lv + 1) / 6));
      const plotUpNote =
        lv === 0
          ? ' · 解鎖 2 塊靈田'
          : nextPlots > curPlots
            ? ` · 解鎖第 ${nextPlots} 塊靈田`
            : '';
      return {
        current:
          lv > 0
            ? `藥園自產 +${fmtRate(bldSec)}（${fmtRatePerMin(bldSec)}）· 靈田 ${curPlots}/9 塊`
            : `尚未開墾（野生採集 +${fmtRate(rt.herbSec)}）· 靈田 0/9 塊`,
        next: canUp ? `下級 +${fmtRate(deltaSec)}（+${fmtRatePerMin(deltaSec)}）${plotUpNote}` : null,
        tone: 'text-emerald-400',
      };
    }
    case 'bld_04': {
      const curQ = getMaxAlchemyQueue(lv);
      const nextQ = getMaxAlchemyQueue(lv + 1);
      return {
        current:
          lv > 0
            ? `煉丹成功率 +${lv}% · 丹爐排程上限 ${curQ} 爐`
            : '尚未建造（煉丹房 Lv.1 解鎖煉丹與 5 爐排程）',
        next: canUp
          ? `下級 成功率 +${lv + 1}%${nextQ > curQ ? ` · 排程上限 ${nextQ} 爐` : ''}`
          : null,
        tone: 'text-amber-300',
      };
    }
    case 'bld_05': {
      const curBoost = lv * 3;
      const nextBoost = (lv + 1) * 3;
      const curDisc = getForgeCostDiscount(lv) * 100;
      const nextDisc = getForgeCostDiscount(lv + 1) * 100;
      return {
        current:
          lv > 0
            ? `強化戰力 +${curBoost}% · 強化耗石 -${curDisc.toFixed(1)}%`
            : '尚未建造（升級可放大裝備強化戰力並節省靈石）',
        next: canUp ? `下級 強化戰力 +${nextBoost}% · 耗石 -${nextDisc.toFixed(1)}%` : null,
        tone: 'text-sky-300',
      };
    }
    case 'bld_06': {
      return {
        current: lv > 0 ? `出戰靈寵戰力 +${lv * 5}%` : '尚未建造（升級可按比例放大出戰靈寵戰力）',
        next: canUp ? `下級 出戰靈寵戰力 +${(lv + 1) * 5}%` : null,
        tone: 'text-violet-300',
      };
    }
    case 'bld_07': {
      const curSkillDisc = Math.min(40, lv);
      const nextSkillDisc = Math.min(40, lv + 1);
      const curDemonRed = getDemonDurationReduction(lv) * 100;
      const nextDemonRed = getDemonDurationReduction(lv + 1) * 100;
      return {
        current:
          lv > 0
            ? `功法耗石 -${curSkillDisc}% · 心魔時長 -${curDemonRed.toFixed(1)}%`
            : '尚未建造（降低功法升級耗石並縮短心魔虛弱時間）',
        next: canUp
          ? `下級 功法耗石 -${nextSkillDisc}% · 心魔時長 -${nextDemonRed.toFixed(1)}%`
          : null,
        tone: 'text-cyan-300',
      };
    }
    case 'bld_08': {
      const curBond = getPartnerHouseBondBonus(lv) * 100;
      const nextBond = getPartnerHouseBondBonus(lv + 1) * 100;
      const curCdRed = getDualCdReduction(lv) * 100;
      const nextCdRed = getDualCdReduction(lv + 1) * 100;
      return {
        current:
          lv > 0
            ? `道侶光環 +${curBond.toFixed(1)}% · 雙修冷卻 -${curCdRed.toFixed(1)}%`
            : '尚未建造（強化所有道侶光環並縮短雙修冷卻）',
        next: canUp
          ? `下級 道侶光環 +${nextBond.toFixed(1)}% · 雙修冷卻 -${nextCdRed.toFixed(1)}%`
          : null,
        tone: 'text-pink-300',
      };
    }
    default:
      return { current: '', next: null, tone: 'text-[#cbd5e1]' };
  }
}

export const HomePage: React.FC<HomePageProps> = ({
  db,
  G,
  st,
  rt,
  onUpgradeBuilding,
}) => {
  return (
    <PanelCard
      title="洞府福地建築"
      subtitle="擴建洞府陣法與靈脈建築，全面提升吐納、靈石、靈草、煉器與丹道效率"
      rightSlot={
        <span className="text-xs font-bold text-[#f3d473] tabular-nums">
          靈石：{fmt(G.stone)}
        </span>
      }
    >
      {/* 洞府即時總產出摘要 */}
      <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5 text-center text-xs">
        <div>
          <div className="text-[#8b9bb0]">吐納靈氣</div>
          <div className="mt-0.5 font-bold text-[#4ade80] tabular-nums">
            +{fmtRate(rt.qiSec)}
          </div>
          <div className="text-[10px] text-[#64748b] tabular-nums">
            約 {fmtRatePerMin(rt.qiSec)}
          </div>
        </div>
        <div>
          <div className="text-[#8b9bb0]">靈石產出</div>
          <div className="mt-0.5 font-bold text-[#f3d473] tabular-nums">
            +{fmtRate(rt.stoneSec)}
          </div>
          <div className="text-[10px] text-[#64748b] tabular-nums">
            約 {fmtRatePerMin(rt.stoneSec)}
          </div>
        </div>
        <div>
          <div className="text-[#8b9bb0]">靈草產出</div>
          <div className="mt-0.5 font-bold text-emerald-400 tabular-nums">
            +{fmtRate(rt.herbSec)}
          </div>
          <div className="text-[10px] text-[#64748b] tabular-nums">
            約 {fmtRatePerMin(rt.herbSec)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {db.buildings
          .filter((b) => b.r <= G.r)
          .map((b) => {
            const lv = G.blds[b.id] || 0;
            const maxCap = Math.min(b.max, (G.r - b.r + 1) * b.perR);
            const cost = Math.floor(b.cost * Math.pow(b.mult, lv));
            const eff = getBuildingEfficiency(b.id, lv, maxCap, G, st, rt);

            return (
              <div
                key={b.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-[#e2e8f0]">
                    {b.name}
                    <span className="ml-2 text-xs text-[#f3d473] tabular-nums">
                      Lv.{lv}/{maxCap}
                    </span>
                  </div>
                  {eff.current && (
                    <div className="text-[11px] leading-snug tabular-nums space-y-0.5">
                      <div className={`${eff.tone} font-medium`}>{eff.current}</div>
                      {eff.next && <div className="text-[#94a3b8]">{eff.next}</div>}
                    </div>
                  )}
                  <p className="text-[11px] text-[#64748b] leading-relaxed">{b.desc}</p>
                </div>
                <GameBtn
                  size="sm"
                  variant="gold"
                  disabled={lv >= maxCap || G.stone < cost}
                  onClick={() => onUpgradeBuilding(b.id)}
                >
                  {lv >= maxCap ? '已滿階' : `擴建 (${fmt(cost)} 靈石)`}
                </GameBtn>
              </div>
            );
          })}
      </div>
    </PanelCard>
  );
};
