import React from 'react';
import {
  extractTitleLabel,
  formatPlayerDisplayName,
  getAvailablePlayerTitles,
} from '../../game/engine';
import type { GameDB, GameState, MetaState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface AchPageProps {
  db: GameDB;
  G: GameState;
  meta: MetaState;
  onEquipTitle: (titleId: string | null) => void;
}

export const AchPage: React.FC<AchPageProps> = ({ db, G, meta, onEquipTitle }) => {
  const unlockedAchCount = Object.keys(meta.ach).length;
  const displayName = formatPlayerDisplayName(db, G);
  const availableTitles = getAvailablePlayerTitles(db, G, meta);
  const achTitles = availableTitles.filter((t) => t.group === 'achievement');
  const identityTitles = availableTitles.filter((t) => t.group === 'identity');
  const activeTitleId =
    G.equippedTitle && availableTitles.some((t) => t.id === G.equippedTitle)
      ? G.equippedTitle
      : '';

  return (
    <PanelCard
      title="大道成就碑林"
      subtitle={`跨周目永久銘刻 (${unlockedAchCount}/${db.achievements.length}) · 當輪達成即啟動永久加成`}
    >
      {/* 當前稱號佩戴欄位 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d4af37]/35 bg-[#121821] px-3 py-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#8b9bb0] shrink-0">當前名號</span>
          <span className="font-bold text-[#f3d473] truncate">{displayName}</span>
        </div>
        <select
          aria-label="選擇佩戴稱號"
          value={activeTitleId}
          onChange={(e) => onEquipTitle(e.target.value || null)}
          className="min-h-[34px] max-w-full sm:max-w-[240px] rounded-lg border border-[#2f3c4d] bg-[#0e1319] px-2.5 text-xs text-white"
        >
          <option value="">不佩戴稱號</option>
          {achTitles.length > 0 && (
            <optgroup label={`成就稱號（已解鎖 ${achTitles.length}/${db.achievements.length}）`}>
              {achTitles.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}（{t.source}）
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="基礎與宗門身份">
            {identityTitles.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}（{t.source}）
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {db.achievements.map((a) => {
          const metaDone = Boolean(meta.ach[a.id]);
          const runDone = Boolean(G.runAch[a.id]);
          const canEquip = runDone || metaDone;
          const isEquipped = G.equippedTitle === a.id;
          const cleanTitle = extractTitleLabel(a.title);
          return (
            <div
              key={a.id}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                isEquipped
                  ? 'border-[#f3d473] bg-[#2a220e]/85'
                  : runDone
                    ? 'border-[#d4af37]/70 bg-[#231d0e]/70'
                    : metaDone
                      ? 'border-emerald-700/60 bg-[#101c18]'
                      : 'border-[#232d3a] bg-[#0e1319] opacity-75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#f3d473]">
                    {a.name} · 「{cleanTitle}」
                  </span>
                  <span className="text-[10px] font-bold shrink-0">
                    {runDone ? (
                      <span className="text-[#4ade80]">本輪已激活</span>
                    ) : metaDone ? (
                      <span className="text-[#60a5fa]">圖鑑已銘刻</span>
                    ) : (
                      <span className="text-[#64748b]">未達成</span>
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-[#cbd5e1] mt-1">條件：{a.cond}</div>
                <div className="text-[11px] text-[#8b9bb0] mt-0.5">{a.desc}</div>
              </div>

              {canEquip && (
                <div className="flex justify-end pt-1 border-t border-[#232d3a]/60">
                  <GameBtn
                    size="sm"
                    variant={isEquipped ? 'gold' : 'default'}
                    onClick={() => onEquipTitle(isEquipped ? null : a.id)}
                  >
                    {isEquipped ? '已佩戴（點擊卸下）' : `佩戴「${cleanTitle}」`}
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

