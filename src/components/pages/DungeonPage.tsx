import React from 'react';
import { Lock } from 'lucide-react';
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
  const lockedDungeons = db.dungeons.filter((d) => d.r > G.r);
  const nextUnlockR =
    lockedDungeons.length > 0 ? Math.min(...lockedDungeons.map((d) => d.r)) : null;
  const nextTierDungeons =
    nextUnlockR !== null ? lockedDungeons.filter((d) => d.r === nextUnlockR) : [];
  const nextRealmName =
    nextUnlockR !== null ? `${db.realms[nextUnlockR]?.name || '下一境界'}期` : '';

  return (
    <PanelCard
      title="古修地宮"
      subtitle={`10 步隨機尋寶探險 · 今日剩餘次數：${dngRemain}`}
    >
      <div className="space-y-4">
        {unlockedDungeons.length === 0 ? (
          <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-6 px-4 text-center text-xs text-[#8b9bb0]">
            尚未解鎖任何古修地宮，突破至{nextRealmName || '築基期'}即可開啟首座地宮探險！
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

        {nextTierDungeons.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#1e2632]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300/90">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>下一階可解鎖地宮（需突破至 {nextRealmName}）</span>
              </div>
              <span className="text-[11px] text-[#64748b] tabular-nums">
                共 {nextTierDungeons.length} 座
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {nextTierDungeons.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-dashed border-[#334155] bg-[#0c1117]/80 p-3 opacity-85"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#cbd5e1]">{d.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-950/40 text-amber-300">
                        需 {db.realms[d.r]?.name || '下一境界'}期解鎖
                      </span>
                    </div>
                    {d.desc && (
                      <div className="text-[11px] text-[#94a3b8] mt-0.5 leading-relaxed">
                        {d.desc}
                      </div>
                    )}
                    <div className="text-[11px] text-[#7c8da3] mt-0.5 leading-relaxed">
                      預告遺寶：{d.reward}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#2a3444] bg-[#141b24] px-2.5 py-1.5 text-[11px] text-[#64748b] shrink-0 self-start sm:self-center">
                    <Lock className="w-3 h-3" />
                    <span>尚未解鎖</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </PanelCard>
  );
};
