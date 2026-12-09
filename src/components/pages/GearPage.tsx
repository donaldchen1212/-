import React from 'react';
import {
  fmt,
  formatEffectDesc,
  getEqForgeLevel,
  getEqPowerDetail,
  getForgeStoneCost,
} from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface GearPageProps {
  db: GameDB;
  G: GameState;
  onForgeSlot: (slot: 'weapon' | 'armor' | 'relic') => void;
  onEquipGear: (eqId: string) => void;
  onGoBuyGear: () => void;
}

export const GearPage: React.FC<GearPageProps> = ({
  db,
  G,
  onForgeSlot,
  onEquipGear,
  onGoBuyGear,
}) => {
  const slots: Array<{ k: 'weapon' | 'armor' | 'relic'; n: string }> = [
    { k: 'weapon', n: '本命神兵' },
    { k: 'armor', n: '護體仙衣' },
    { k: 'relic', n: '鎮魂法寶' },
  ];

  return (
    <PanelCard
      title="隨身神兵與煉器強化"
      subtitle="此處管理已持有裝備的換裝與獨立淬鍊強化；新神兵請至「修仙坊市」採購"
      rightSlot={
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#f3d473] font-bold tabular-nums hidden sm:inline">
            靈石：{fmt(G.stone)}
          </span>
          <GameBtn size="sm" variant="gold" onClick={onGoBuyGear}>
            前往坊市買裝備
          </GameBtn>
        </div>
      }
    >
      <div className="space-y-3.5">
        {slots.map((s) => {
          const cur = db.equipments.find((e) => e.id === G.eq[s.k]) || db.equipments[0];
          const flv = cur ? getEqForgeLevel(G, cur.id) : 0;
          const fCost = cur ? getForgeStoneCost(cur, flv, G.blds.bld_05 || 0) : 0;
          const basePow = cur?.pow || 0;
          const { actualPow, pctBoost } = getEqPowerDetail(basePow, flv, G.blds.bld_05 || 0);
          const ownedInSlot = db.equipments.filter(
            (e) => e.slot === s.k && G.ownedEq.includes(e.id)
          );

          return (
            <div
              key={s.k}
              className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#e2e8f0]">
                      {s.n}：{cur?.name}
                    </span>
                    <span className="inline-flex items-center rounded-md border border-[#d4af37]/60 bg-[#2a220e] px-2 py-0.5 text-[11px] font-bold text-[#f3d473] tabular-nums">
                      強化 +{flv}/20
                    </span>
                  </div>
                  <div className="text-xs text-[#94a3b8] tabular-nums leading-relaxed">
                    基礎戰力 {fmt(basePow)}
                    {flv > 0 ? ` · 強化增幅 +${fmt(pctBoost)}%` : ''}
                    {' · '}
                    <span className="text-[#60a5fa] font-bold">
                      當前戰力 {fmt(actualPow)}
                    </span>
                    {cur && cur.val > 0 ? (
                      <span className="text-emerald-400">
                        {' · '}
                        {formatEffectDesc(cur.eff, cur.val)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant="gold"
                  disabled={flv >= 20 || G.stone < fCost}
                  onClick={() => onForgeSlot(s.k)}
                >
                  {flv >= 20 ? '已滿級' : `強化 (耗 ${fmt(fCost)} 靈石)`}
                </GameBtn>
              </div>

              {/* 已持有裝備切換清單 */}
              <div className="mt-2.5">
                <div className="text-[11px] text-[#8b9bb0] mb-1.5">
                  已持有{s.n} ({ownedInSlot.length} 件)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                  {ownedInSlot.map((e) => {
                    const equipped = G.eq[s.k] === e.id;
                    const eLv = getEqForgeLevel(G, e.id);
                    const effLabel = formatEffectDesc(e.eff, e.val);

                    return (
                      <button
                        key={e.id}
                        type="button"
                        disabled={equipped}
                        onClick={() => {
                          if (!equipped) onEquipGear(e.id);
                        }}
                        className={`text-left rounded-lg border px-2.5 py-2 transition-transform active:scale-[0.98] ${
                          equipped
                            ? 'border-[#d4af37] bg-[#241d0b] cursor-default'
                            : 'border-[#2f3c4e] bg-[#141c27] hover:border-[#4b5f7a]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`text-xs font-bold truncate ${
                              equipped ? 'text-[#f3d473]' : 'text-[#e2e8f0]'
                            }`}
                          >
                            {e.name}
                            {eLv > 0 ? ` +${eLv}` : ''}
                          </span>
                          <span
                            className={`text-[10px] font-bold shrink-0 ${
                              equipped ? 'text-[#f3d473]' : 'text-emerald-400'
                            }`}
                          >
                            {equipped ? '已裝備' : '換裝'}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#94a3b8] tabular-nums truncate">
                          戰力 +{fmt(e.pow)} · {effLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
};
