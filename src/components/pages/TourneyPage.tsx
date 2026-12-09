import React from 'react';
import { fmt, fmtTime } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface TourneyPageProps {
  db: GameDB;
  G: GameState;
  nowMs: number;
  onRunTourney: (tourneyId: string) => void;
  onGoSect: () => void;
}

export const TourneyPage: React.FC<TourneyPageProps> = ({
  db,
  G,
  nowMs,
  onRunTourney,
  onGoSect,
}) => {
  const currentSect = db.sects.find((s) => s.id === G.sect);

  if (!currentSect) {
    return (
      <PanelCard title="門派演武榜" subtitle="過關斬將奪取名次、貢獻與臨時光環">
        <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-6 text-center space-y-3">
          <div className="text-xs text-[#8b9bb0]">
            你目前尚未拜入任何宗門，請先至「宗門大殿」拜師入宗後再參加門派演武大比。
          </div>
          <GameBtn size="sm" variant="gold" onClick={onGoSect}>
            前往宗門大殿
          </GameBtn>
        </div>
      </PanelCard>
    );
  }

  return (
    <PanelCard
      title="門派演武榜"
      subtitle={`${currentSect.name} · 過關斬將奪取名次、貢獻與臨時光環`}
      rightSlot={
        <span className="text-xs font-bold text-[#f3d473] tabular-nums">
          貢獻：{fmt(G.contrib)} 點
        </span>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {db.tourneys.map((tr) => {
          const unlocked = tr.r <= G.r && G.sectRank >= tr.reqRank;
          const reqRealm = db.realms[tr.r]?.name || '練氣';
          const cdLeft = Math.max(0, Math.ceil(((G.tourneyCd[tr.id] || 0) - nowMs) / 1000));
          return (
            <div
              key={tr.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3 ${
                unlocked
                  ? 'border-[#232d3a] bg-[#0e1319]'
                  : 'border-[#1e2632] bg-[#0a0e13] opacity-75'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-sm font-bold ${
                      unlocked ? 'text-[#f3d473]' : 'text-[#94a3b8]'
                    }`}
                  >
                    {tr.name}
                  </span>
                  {!unlocked && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-800/50 bg-amber-950/30 text-amber-300">
                      需{reqRealm} · {tr.reqRankName}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                  決賽守關戰力 {fmt(tr.pow)} · {tr.desc}
                </div>
              </div>
              <GameBtn
                size="sm"
                variant={unlocked && cdLeft === 0 ? 'gold' : 'default'}
                disabled={!unlocked || cdLeft > 0}
                onClick={() => onRunTourney(tr.id)}
              >
                {!unlocked ? '未解鎖' : cdLeft > 0 ? `冷卻 ${fmtTime(cdLeft)}` : '報名出戰'}
              </GameBtn>
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
};
