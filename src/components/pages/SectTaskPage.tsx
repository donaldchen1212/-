import React from 'react';
import { fmt } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface SectTaskPageProps {
  db: GameDB;
  G: GameState;
  onRunSectTask: (taskId: string) => void;
  onGoSect: () => void;
}

export const SectTaskPage: React.FC<SectTaskPageProps> = ({
  db,
  G,
  onRunSectTask,
  onGoSect,
}) => {
  const currentSect = db.sects.find((s) => s.id === G.sect);
  const currentRank = db.sectRanks[G.sectRank] || db.sectRanks[0];

  if (!currentSect) {
    return (
      <PanelCard title="宗門日常任務" subtitle="完成門派懸賞以累積貢獻與靈石">
        <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-6 text-center space-y-3">
          <div className="text-xs text-[#8b9bb0]">
            你目前尚未拜入任何宗門，請先至「宗門大殿」選擇仙門拜入，方可接取日常任務。
          </div>
          <GameBtn size="sm" variant="gold" onClick={onGoSect}>
            前往宗門大殿
          </GameBtn>
        </div>
      </PanelCard>
    );
  }

  const unlockedTasks = db.sectTasks.filter(
    (t) => t.r <= G.r && G.sectRank >= t.reqRank
  );
  const nextLockedTasks = db.sectTasks
    .filter((t) => !(t.r <= G.r && G.sectRank >= t.reqRank))
    .slice(0, 4);

  return (
    <PanelCard
      title="宗門日常任務"
      subtitle={`${currentSect.name} · 職位【${currentRank?.name || '記名弟子'}】· 今日上限 ${G.dailyTasksUsed}/${currentRank?.dailyMax || 3} 次`}
      rightSlot={
        <span className="text-xs font-bold text-[#f3d473] tabular-nums">
          貢獻：{fmt(G.contrib)} 點
        </span>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {unlockedTasks.map((t) => {
          const used = G.taskCounts[t.id] || 0;
          const maxTaskLim = t.lim;
          const dailyFull = G.dailyTasksUsed >= (currentRank?.dailyMax || 3);
          return (
            <div
              key={t.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-bold text-[#e2e8f0]">{t.name}</span>
                  <span className="text-xs text-[#8b9bb0] tabular-nums">
                    ({used}/{maxTaskLim})
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2f3c4d] bg-[#17202b] text-[#94a3b8]">
                    {t.reqRankName}
                  </span>
                </div>
                <div className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                  獎勵：貢獻 +{t.c} · 靈石 +{fmt(t.s)} · {t.tag}
                </div>
              </div>
              <GameBtn
                size="sm"
                variant="gold"
                disabled={dailyFull || used >= maxTaskLim}
                onClick={() => onRunSectTask(t.id)}
              >
                {used >= maxTaskLim ? '已滿' : '執行'}
              </GameBtn>
            </div>
          );
        })}
      </div>

      {nextLockedTasks.length > 0 && (
        <div className="pt-3 mt-3 border-t border-[#1e2632] space-y-2">
          <div className="text-[11px] font-semibold text-[#8b9bb0]">
            高階任務預覽（晉升職位與境界後解鎖）
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {nextLockedTasks.map((t) => {
              const reqRealm = db.realms[t.r]?.name || '練氣';
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#1e2632] bg-[#0a0e13] p-2.5 opacity-75"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-[#94a3b8]">{t.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-800/50 bg-amber-950/30 text-amber-300">
                        需{reqRealm} · {t.reqRankName}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748b] mt-0.5 tabular-nums">
                      獎勵：貢獻 +{t.c} · 靈石 +{fmt(t.s)}
                    </div>
                  </div>
                  <GameBtn size="sm" disabled>
                    未解鎖
                  </GameBtn>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PanelCard>
  );
};
