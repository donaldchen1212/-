import React from 'react';
import { Swords } from 'lucide-react';
import { fmt, getTowerFloorInfo, getTowerSweepStoneReward } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface TowerPageProps {
  db: GameDB;
  G: GameState;
  power: number;
  onFightTower: () => void;
  onSweepTower: () => void;
}

export const TowerPage: React.FC<TowerPageProps> = ({
  db,
  G,
  power,
  onFightTower,
  onSweepTower,
}) => {
  const towerTierIdx = Math.min(db.towers.length - 1, Math.floor((G.towerFloor - 1) / 10));
  const currentTier = db.towers[towerTierIdx] || db.towers[0];
  const clearedAll = G.towerFloor > 100;
  const floorInfo = !clearedAll ? getTowerFloorInfo(db, G.towerFloor) : null;
  const powerEnough = floorInfo ? power >= floorInfo.totalPower : true;

  return (
    <PanelCard
      title="鎮妖塔"
      subtitle={`當前進度：第 ${Math.min(G.towerFloor, 100)} 層 / 100 層 · 每 5 層與 10 層設有強敵鎮守`}
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-[#d4af37]/40 bg-[#0e1319] p-4 space-y-2.5">
          {currentTier && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-base font-bold text-[#f3d473]">{currentTier.name}</div>
                <span className="text-xs text-[#8b9bb0] tabular-nums">
                  第 {towerTierIdx * 10 + 1} ~ {(towerTierIdx + 1) * 10} 層區間
                </span>
              </div>

              {floorInfo && (
                <div className="rounded-lg border border-[#d4af37]/35 bg-[#19150d] px-3 py-2.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#f3d473]">
                      <Swords className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">
                        第 {floorInfo.floor} 層守衛戰力：{fmt(floorInfo.totalPower)} 點
                      </span>
                      {floorInfo.isBoss && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-rose-500/60 bg-rose-950/60 text-rose-300">
                          十層妖王 · 1對3
                        </span>
                      )}
                      {floorInfo.isMiniBoss && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-500/60 bg-amber-950/60 text-amber-300">
                          五層精英 · 1對3
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        powerEnough ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      我方戰力 {fmt(power)} 點（{powerEnough ? '戰力達標' : '建議再強化'}）
                    </span>
                  </div>
                  {floorInfo.foeCount > 1 && (
                    <div className="text-[11px] text-[#cbd5e1] tabular-nums">
                      敵方陣容：
                      {floorInfo.foes.map((f) => `${f.name} ${fmt(f.power)}`).join(' ＋ ')}
                    </div>
                  )}
                </div>
              )}

              <div className="text-xs text-[#94a3b8] tabular-nums">
                本區間守衛戰力範圍：{fmt(currentTier.minP)} ~ {fmt(currentTier.maxP)} 點
              </div>
              <div className="text-xs text-[#94a3b8] tabular-nums">
                五層首領：{currentTier.f5} · 十層鎮塔妖王：{currentTier.f10}
              </div>
              <div className="text-xs text-emerald-400 tabular-nums">
                每日掃蕩獎勵：{fmt(getTowerSweepStoneReward(currentTier))} 靈石
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <GameBtn
              variant="gold"
              disabled={clearedAll}
              onClick={onFightTower}
            >
              {clearedAll ? '已通關百層' : `挑戰第 ${G.towerFloor} 層`}
            </GameBtn>
            <GameBtn
              disabled={G.towerFloor <= 1 || G.towerSwept}
              onClick={onSweepTower}
            >
              {G.towerSwept ? '今日已掃蕩' : '每日一鍵掃蕩'}
            </GameBtn>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {db.towers.map((tier, idx) => {
            const startF = idx * 10 + 1;
            const endF = (idx + 1) * 10;
            const cleared = G.towerFloor > endF;
            const active = G.towerFloor >= startF && G.towerFloor <= endF;
            return (
              <div
                key={tier.r}
                className={`rounded-xl border p-2.5 text-xs ${
                  active
                    ? 'border-[#d4af37]/70 bg-[#231d0e]/70'
                    : cleared
                      ? 'border-emerald-700/50 bg-[#101c18]'
                      : 'border-[#232d3a] bg-[#0e1319] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#e2e8f0]">{tier.name}</span>
                  <span
                    className={`text-[10px] font-bold tabular-nums ${
                      cleared
                        ? 'text-emerald-400'
                        : active
                          ? 'text-[#f3d473]'
                          : 'text-[#64748b]'
                    }`}
                  >
                    {cleared ? '已通關' : active ? '挑戰中' : `${startF}-${endF}層`}
                  </span>
                </div>
                <div className="text-[11px] text-[#8b9bb0] mt-1 tabular-nums">
                  戰力 {fmt(tier.minP)} ~ {fmt(tier.maxP)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PanelCard>
  );
};
