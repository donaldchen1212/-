import React from 'react';
import { fmt, fmtTime } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface AdventurePageProps {
  db: GameDB;
  G: GameState;
  nowMs: number;
  onRunAdventure: (advId: string) => void;
}

export const AdventurePage: React.FC<AdventurePageProps> = ({
  db,
  G,
  nowMs,
  onRunAdventure,
}) => {
  return (
    <PanelCard
      title="九州秘境歷練"
      subtitle="探索荒野秘境，採集靈草、種子、靈石與各階丹藥"
      rightSlot={
        <span className="text-xs font-bold text-[#f3d473] tabular-nums">
          靈石：{fmt(G.stone)}
        </span>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {db.adventures
          .filter((a) => a.r <= G.r)
          .map((a) => {
            const cdLeft = Math.max(0, Math.ceil(((G.advCd[a.id] || 0) - nowMs) / 1000));
            return (
              <div
                key={a.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#f3d473]">{a.name}</span>
                    <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                      推薦戰力 {fmt(a.recPow)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#94a3b8] mt-1 tabular-nums">
                    盤纏 {fmt(a.cost)} 靈石 · 遇敵率 {Math.round(a.ambush * 100)}% · 冷卻 {fmtTime(a.cd)}
                  </div>
                  <div className="text-[11px] text-[#8b9bb0] mt-1">{a.poolDesc}</div>
                </div>

                <div className="flex justify-end">
                  <GameBtn
                    size="sm"
                    variant={cdLeft > 0 ? 'default' : 'gold'}
                    disabled={cdLeft > 0 || G.stone < a.cost}
                    onClick={() => onRunAdventure(a.id)}
                  >
                    {cdLeft > 0 ? `冷卻 ${fmtTime(cdLeft)}` : `出發歷練 (${fmt(a.cost)} 靈石)`}
                  </GameBtn>
                </div>
              </div>
            );
          })}
      </div>
    </PanelCard>
  );
};
