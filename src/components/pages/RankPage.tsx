import React, { useMemo, useState } from 'react';
import { fmt, formatPlayerDisplayName, getAll1000Ranks } from '../../game/engine';
import type { GameDB, GameState, RankEntry } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface RankPageProps {
  db: GameDB;
  G: GameState;
  onDuelNpc: (npc: RankEntry, isGamble: boolean) => void;
  onWorshipNpc: (npc: RankEntry) => void;
  onClaimTop100: (myRank: number) => void;
}

const PAGE_RANGES = Array.from({ length: 10 }, (_, idx) => ({
  idx,
  label: `${idx * 100 + 1}-${(idx + 1) * 100}`,
}));

export const RankPage: React.FC<RankPageProps> = ({
  db,
  G,
  onDuelNpc,
  onWorshipNpc,
  onClaimTop100,
}) => {
  const [rankPage, setRankPage] = useState<number>(0);

  const allRanks = useMemo(() => getAll1000Ranks(db, G), [db, G]);
  const me = allRanks.find((r) => r.isPlayer) || {
    rank: 1001,
    id: 'player',
    name: formatPlayerDisplayName(db, G),
    sect: '散修',
    pow: 0,
    isPlayer: true,
  };

  const pageSlice = useMemo(
    () => allRanks.slice(rankPage * 100, (rankPage + 1) * 100),
    [allRanks, rankPage]
  );

  const today = new Date().toDateString();
  const claimedTop100 = G.stats.lastTop100Day === today;
  const gambleUsed = G.stats.duelDailyUsed || 0;
  const sparUsed = Math.min(5, G.stats.sparDailyUsed || 0);
  const worshipUsed = Math.min(3, G.stats.worshipDailyUsed || 0);
  const worshippedTodaySet = useMemo(
    () => new Set(G.stats.worshippedToday || []),
    [G.stats.worshippedToday]
  );

  return (
    <PanelCard
      title={`九州仙人榜 · 您的名次：第 ${me.rank} 名`}
      subtitle={`全榜千名修士隨時間動態修煉成長 · 可切磋第 ${Math.max(1, me.rank - 5)} 名以後 · 有獎切磋 ${sparUsed}/5 · 賭鬥 ${gambleUsed}/3 · 膜拜 ${worshipUsed}/3（同人限一次） · 宿敵 ${G.rivalList.length}/10`}
      rightSlot={
        <div className="flex items-center gap-1.5">
          {me.rank <= 100 && (
            <GameBtn
              size="sm"
              variant="gold"
              disabled={claimedTop100}
              onClick={() => onClaimTop100(me.rank)}
            >
              {claimedTop100 ? '已領百強津貼' : '領百強津貼'}
            </GameBtn>
          )}
          <GameBtn
            size="sm"
            onClick={() => setRankPage(Math.min(9, Math.floor((me.rank - 1) / 100)))}
          >
            定位我
          </GameBtn>
        </div>
      }
    >
      <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-2 border-b border-[#232d3a]">
        {PAGE_RANGES.map((pr) => (
          <button
            key={pr.idx}
            type="button"
            onClick={() => setRankPage(pr.idx)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 active:scale-95 ${
              rankPage === pr.idx
                ? 'bg-[#d4af37] text-[#101318]'
                : 'bg-[#1a222d] text-[#8b9bb0] border border-[#283342]'
            }`}
          >
            {pr.label}
          </button>
        ))}
      </div>

      <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
        {pageSlice.map((entry) => {
          const isRival = G.rivalList.includes(entry.id);
          const canChallenge = !entry.isPlayer && entry.rank >= me.rank - 5;
          return (
            <div
              key={`${entry.rank}-${entry.id}`}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 ${
                entry.isPlayer
                  ? 'border-[#d4af37] bg-[#2a2210]/70'
                  : 'border-[#232d3a] bg-[#0e1319]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#e2e8f0]">
                  <span
                    className={`tabular-nums shrink-0 ${
                      entry.rank <= 3
                        ? 'text-[#f3d473]'
                        : entry.rank <= 100
                          ? 'text-[#60a5fa]'
                          : 'text-[#8b9bb0]'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                  <span className="truncate">{entry.name}</span>
                  {isRival && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800/70 shrink-0">
                      宿敵
                    </span>
                  )}
                  {!entry.isPlayer && entry.breakingThrough && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2a210c] text-[#f3d473] border border-[#d4af37]/60 shrink-0">
                      破境
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                  {entry.sect}
                  {entry.sectTitle && entry.sectTitle !== entry.sect ? ` · ${entry.sectTitle}` : ''} · 戰力 {fmt(entry.pow)} 點
                </div>
              </div>

              {!entry.isPlayer && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <GameBtn
                    size="sm"
                    disabled={!canChallenge}
                    title={
                      canChallenge
                        ? '發起切磋論道'
                        : `僅限與名次低於自己或高於 5 名以內（#${Math.max(1, me.rank - 5)}以後）的修士切磋`
                    }
                    onClick={() => onDuelNpc(entry, false)}
                  >
                    {canChallenge ? '切磋' : '名次過高'}
                  </GameBtn>
                  <GameBtn
                    size="sm"
                    variant="gold"
                    disabled={!canChallenge || gambleUsed >= 3}
                    onClick={() => onDuelNpc(entry, true)}
                  >
                    賭鬥
                  </GameBtn>
                  <GameBtn
                    size="sm"
                    disabled={worshipUsed >= 3 || worshippedTodaySet.has(entry.id)}
                    title={
                      worshippedTodaySet.has(entry.id)
                        ? '今日已膜拜過此位修士（同位修士僅限膜拜一次）'
                        : worshipUsed >= 3
                          ? '今日膜拜次數已用完（3/3）'
                          : `虔誠膜拜強者獲取靈氣與靈石賞賜（今日剩餘 ${3 - worshipUsed} 次，同位修士每日限一次）`
                    }
                    onClick={() => onWorshipNpc(entry)}
                  >
                    {worshippedTodaySet.has(entry.id)
                      ? '已膜拜'
                      : worshipUsed >= 3
                        ? '今日已滿'
                        : '膜拜'}
                  </GameBtn>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
};
