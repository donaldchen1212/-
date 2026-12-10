import React, { useState } from 'react';
import { fmt, fmtTime } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface FarmPageProps {
  db: GameDB;
  G: GameState;
  nowMs: number;
  onPlantPlot: (plotIdx: number, seedId: string) => void;
  onHarvestPlot: (plotIdx: number) => void;
  onGoSell: () => void;
  onGoHome: () => void;
}

export const FarmPage: React.FC<FarmPageProps> = ({
  db,
  G,
  nowMs,
  onPlantPlot,
  onHarvestPlot,
  onGoSell,
  onGoHome,
}) => {
  const farmLv = G.blds.bld_03 || 0;
  const maxPlots = Math.min(9, 2 + Math.floor(farmLv / 6));
  const availSeeds = db.seeds.filter((s) => s.r <= G.r && farmLv >= s.bldLv);
  const [selectedSeeds, setSelectedSeeds] = useState<Record<number, string>>({});

  const plots = Array.from({ length: maxPlots }, (_, i) => G.farmPlots[i] || { seed: null, end: 0 });

  return (
    <PanelCard
      title="本命靈藥園"
      subtitle={`藥園 Lv.${farmLv} · 已開墾靈田 ${maxPlots}/9 塊（每 6 級多開 1 塊）`}
      rightSlot={
        <GameBtn size="sm" onClick={onGoSell}>
          坊市出售靈草
        </GameBtn>
      }
    >
      {farmLv < 1 ? (
        <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-6 text-center space-y-3">
          <div className="text-xs text-[#8b9bb0]">
            尚未開墾靈藥園，請先至「洞府建築」解鎖並擴建【本命靈藥園】至 Lv.1，即可播種靈草與珍稀靈材！
          </div>
          <GameBtn size="sm" variant="gold" onClick={onGoHome}>
            前往洞府建築
          </GameBtn>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {plots.map((p, idx) => {
            if (!p.seed) {
              const preferredIds = [selectedSeeds[idx], p.lastSeed, G.lastFarmSeed];
              const matchedPreferred = preferredIds.find(
                (id): id is string => Boolean(id && availSeeds.some((s) => s.id === id))
              );
              const chosenId = matchedPreferred || availSeeds[0]?.id || 'seed_01';
              const chosenSeed = availSeeds.find((s) => s.id === chosenId) || availSeeds[0];
              const canPlant =
                chosenSeed && ((G.mats[chosenSeed.id] || 0) > 0 || G.stone >= chosenSeed.cost);

              return (
                <div
                  key={idx}
                  className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 flex flex-col justify-between gap-2"
                >
                  <div className="text-xs font-bold text-[#cbd5e1]">
                    第 {idx + 1} 號靈田（空閒）
                  </div>
                  <select
                    value={chosenId}
                    onChange={(e) =>
                      setSelectedSeeds((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    className="min-h-[36px] w-full rounded-lg border border-[#2f3c4d] bg-[#141a22] px-2 text-xs text-white"
                  >
                    {availSeeds.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({fmt(s.cost)}石/包{G.mats[s.id] || 0})
                      </option>
                    ))}
                  </select>
                  <GameBtn
                    size="sm"
                    variant="gold"
                    className="w-full"
                    disabled={!canPlant}
                    onClick={() => {
                      if (!chosenSeed) return;
                      setSelectedSeeds((prev) => {
                        if (!(idx in prev)) return prev;
                        const next = { ...prev };
                        delete next[idx];
                        return next;
                      });
                      onPlantPlot(idx, chosenSeed.id);
                    }}
                  >
                    播種 ({chosenSeed ? fmtTime(chosenSeed.sec) : ''})
                  </GameBtn>
                </div>
              );
            }

            const sd = db.seeds.find((s) => s.id === p.seed);
            const leftSec = Math.max(0, Math.ceil((p.end - nowMs) / 1000));
            const totalSec = sd?.sec || 60;
            const pct = Math.min(100, Math.max(0, ((totalSec - leftSec) / totalSec) * 100));

            return (
              <div
                key={idx}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                  leftSec === 0
                    ? 'border-[#4ade80]/60 bg-[#112217]'
                    : 'border-[#232d3a] bg-[#0e1319]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <b className="text-[#f3d473] truncate">
                      #{idx + 1} {sd?.name || p.seed}
                    </b>
                    <span
                      className={`tabular-nums font-medium ${
                        leftSec === 0 ? 'text-[#4ade80]' : 'text-[#94a3b8]'
                      }`}
                    >
                      {leftSec === 0 ? '已成熟' : fmtTime(leftSec)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#0a0d11]">
                    <div
                      className={`h-full transition-all duration-300 ${
                        leftSec === 0 ? 'bg-[#4ade80]' : 'bg-[#d4af37]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant={leftSec === 0 ? 'gold' : 'default'}
                  className="w-full"
                  disabled={leftSec > 0}
                  onClick={() => onHarvestPlot(idx)}
                >
                  {leftSec === 0 ? '採收靈草' : '生長中...'}
                </GameBtn>
              </div>
            );
          })}
        </div>
      )}
    </PanelCard>
  );
};
