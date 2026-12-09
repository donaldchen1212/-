import React from 'react';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface DungeonPageProps {
  db: GameDB;
  G: GameState;
  onEnterDungeon: (dngId: string) => void;
}

export const DungeonPage: React.FC<DungeonPageProps> = ({
  db,
  G,
  onEnterDungeon,
}) => {
  const dngRemain = Math.max(0, 2 + G.dngExtra - G.dngUsed);
  const unlockedDungeons = db.dungeons.filter((d) => d.r <= G.r);

  return (
    <PanelCard
      title="古修地宮"
      subtitle={`10 步隨機尋寶探險 · 今日剩餘次數：${dngRemain}`}
    >
      {unlockedDungeons.length === 0 ? (
        <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-8 px-4 text-center text-xs text-[#8b9bb0]">
          築基期解鎖首座古修地宮，突破境界後再來探尋上古遺寶！
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {unlockedDungeons.map((d) => (
            <div
              key={d.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-[#f3d473]">{d.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2f3c4d] bg-[#17202b] text-[#94a3b8]">
                    {db.realms[d.r]?.name || '築基'}期
                  </span>
                </div>
                {d.desc && (
                  <div className="text-[11px] text-[#cbd5e1] mt-0.5 leading-relaxed">{d.desc}</div>
                )}
                <div className="text-[11px] text-[#8b9bb0] mt-0.5 leading-relaxed">
                  遺寶：{d.reward}
                </div>
              </div>
              <GameBtn
                size="sm"
                variant="gold"
                disabled={dngRemain <= 0}
                onClick={() => onEnterDungeon(d.id)}
              >
                探索地宮
              </GameBtn>
            </div>
          ))}
        </div>
      )}
    </PanelCard>
  );
};
