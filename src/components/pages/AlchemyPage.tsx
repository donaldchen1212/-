import React from 'react';
import { fmt, fmtTime, getMaxAlchemyQueue, parseMatReq } from '../../game/engine';
import type { ComputedStats, GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface AlchemyPageProps {
  db: GameDB;
  G: GameState;
  st: ComputedStats;
  nowMs: number;
  onQueuePill: (pillId: string, count: number) => void;
  onUsePill: (pillId: string) => void;
  onGoSell: () => void;
  onGoHome: () => void;
}

export const AlchemyPage: React.FC<AlchemyPageProps> = ({
  db,
  G,
  st,
  nowMs,
  onQueuePill,
  onUsePill,
  onGoSell,
  onGoHome,
}) => {
  const bLv = G.blds.bld_04 || 0;
  const maxQ = getMaxAlchemyQueue(bLv);
  const freeSlots = Math.max(0, maxQ - G.alchemyQueue.length);

  const rareMats = Object.entries(G.mats)
    .filter(([k, v]) => !k.startsWith('seed_') && k !== 'sh_gift' && k !== 'mat_pet_exp' && k !== '護道符' && v > 0)
    .map(([k, v]) => `${k}×${v}`)
    .join(' · ');

  const currentJob = G.alchemyQueue[0];
  const currentPill = currentJob ? db.pills.find((x) => x.id === currentJob.id) : null;
  const leftSec = currentJob ? Math.max(0, Math.ceil((currentJob.end - nowMs) / 1000)) : 0;
  const totalQueueLeftSec =
    G.alchemyQueue.length > 0
      ? Math.max(0, Math.ceil((G.alchemyQueue[G.alchemyQueue.length - 1].end - nowMs) / 1000))
      : 0;
  const totalSec = currentPill?.sec || 30;
  const jobPct = currentJob ? Math.min(100, Math.max(0, ((totalSec - leftSec) / totalSec) * 100)) : 0;

  // 統計佇列中各種丹藥的排程爐數
  const queueSummary = React.useMemo(() => {
    const counts = new Map<string, number>();
    G.alchemyQueue.forEach((job) => {
      counts.set(job.id, (counts.get(job.id) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([id, cnt]) => {
        const name = db.pills.find((p) => p.id === id)?.name || id;
        return `${name}×${cnt}`;
      })
      .join(' · ');
  }, [G.alchemyQueue, db.pills]);

  return (
    <PanelCard
      title="地火煉丹房"
      subtitle={`丹房 Lv.${bLv} · 佇列排程 ${G.alchemyQueue.length}/${maxQ} 爐（每升 1 級 +1 爐位，最高 30 爐）`}
      rightSlot={
        <GameBtn size="sm" onClick={onGoSell}>
          坊市出售丹藥/藥材
        </GameBtn>
      }
    >
      <div className="mb-3 rounded-xl border border-[#232d3a] bg-[#0e1319] px-3 py-2 text-xs text-[#94a3b8]">
        稀有藥材庫存：<span className="text-[#e2e8f0]">{rareMats || '尚無特殊藥材'}</span>
      </div>

      {currentJob && currentPill && (
        <div className="mb-3 rounded-xl border border-[#d4af37]/50 bg-[#1f1a10] p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-bold text-[#f3d473]">
              正在煉製：{currentPill.name}
            </span>
            <span className="tabular-nums text-[#e2e8f0]">
              本爐剩餘 {fmtTime(leftSec)} · 待煉 {G.alchemyQueue.length - 1} 爐（總計 {fmtTime(totalQueueLeftSec)}）
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#0a0d11]">
            <div
              className="h-full bg-gradient-to-r from-[#b8860b] to-[#f3d473] transition-all duration-300"
              style={{ width: `${jobPct}%` }}
            />
          </div>
          {G.alchemyQueue.length > 1 && (
            <div className="text-[11px] text-[#cbd5e1]">
              排程明細：{queueSummary}
            </div>
          )}
        </div>
      )}

      {bLv < 1 && (
        <div className="mb-3 rounded-xl border border-amber-800/50 bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
          <span>提示：請先至「洞府建築」解鎖並擴建【地火煉丹房】至 Lv.1 方可開爐煉丹（Lv.1 起即可一次排 5 爐）。</span>
          <GameBtn size="sm" variant="gold" onClick={onGoHome}>
            前往洞府建築
          </GameBtn>
        </div>
      )}

      <div className="space-y-2">
        {db.pills
          .filter((p) => p.r <= G.r)
          .map((p) => {
            const reqs = parseMatReq(p.matRaw);
            const locked = bLv < p.bldLv;

            let maxByMats = freeSlots;
            if (p.herb > 0) maxByMats = Math.min(maxByMats, Math.floor(G.herb / p.herb));
            if (p.stone > 0) maxByMats = Math.min(maxByMats, Math.floor(G.stone / p.stone));
            reqs.forEach((rq) => {
              if (rq.count > 0) {
                maxByMats = Math.min(maxByMats, Math.floor((G.mats[rq.name] || 0) / rq.count));
              }
            });
            const maxCraftable = locked ? 0 : Math.max(0, maxByMats);
            const batch5 = Math.min(5, maxCraftable);

            const stock = G.pills[p.id] || 0;
            const realRate = Math.min(0.98, p.rate + st.alchemyBonus + bLv * 0.01);

            return (
              <div
                key={p.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <b className="text-sm text-[#e2e8f0]">{p.name}</b>
                    <span className="text-xs text-[#f3d473] tabular-nums">庫存 {stock}</span>
                    <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                      需丹房Lv.{p.bldLv} · 成丹率 {(realRate * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5">{p.desc}</p>
                  <p className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                    材料：{fmt(p.herb)}草 + {fmt(p.stone)}石{reqs.length ? ` + ${p.matRaw}` : ''}（{fmtTime(p.sec)}/爐）
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <GameBtn
                    size="sm"
                    variant="gold"
                    disabled={maxCraftable < 1}
                    onClick={() => onQueuePill(p.id, 1)}
                  >
                    煉1爐
                  </GameBtn>
                  <GameBtn
                    size="sm"
                    disabled={batch5 < 2}
                    onClick={() => onQueuePill(p.id, 5)}
                  >
                    煉{Math.max(2, batch5)}爐
                  </GameBtn>
                  {maxCraftable > 5 && (
                    <GameBtn
                      size="sm"
                      onClick={() => onQueuePill(p.id, maxCraftable)}
                    >
                      排滿({maxCraftable}爐)
                    </GameBtn>
                  )}
                  {stock > 0 && p.eff !== 'btBonus' && (
                    <GameBtn size="sm" onClick={() => onUsePill(p.id)}>
                      服用
                    </GameBtn>
                  )}
                </div>
              </div>
            );
          })}
      </div>
    </PanelCard>
  );
};

