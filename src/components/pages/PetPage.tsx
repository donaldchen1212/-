import React from 'react';
import { EFFECT_LABELS, fmt, formatPrecisePct } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface PetPageProps {
  db: GameDB;
  G: GameState;
  onTamePet: (petId: string) => void;
  onSetActivePet: (petId: string) => void;
  onFeedPet: (petId: string) => void;
}

export const PetPage: React.FC<PetPageProps> = ({
  db,
  G,
  onTamePet,
  onSetActivePet,
  onFeedPet,
}) => {
  const activePetName = db.pets.find((p) => p.id === G.activePet)?.name || '無';
  const petBldMult = 1 + (G.blds.bld_06 || 0) * 0.05;

  return (
    <PanelCard
      title="萬獸馴靈苑"
      subtitle={`常駐光環全生效 · 出戰：${activePetName} · 精元丹：${G.mats['mat_pet_exp'] || 0}顆`}
      rightSlot={
        <span className="text-xs font-bold text-[#f3d473] tabular-nums">
          靈石：{fmt(G.stone)}
        </span>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {db.pets
          .filter((p) => p.r <= G.r)
          .map((p) => {
            const lv = G.pets[p.id] || 0;
            const maxCap = Math.min(p.max, (G.r - p.r + 1) * p.perR);
            const fCost = Math.floor(p.feed * Math.pow(p.fMult, lv));
            const petPow = Math.floor(
              p.pow * Math.pow(p.powM, Math.max(0, lv - 1)) * petBldMult
            );
            const isOut = G.activePet === p.id;
            const pEffName = EFFECT_LABELS[p.pEff] || p.pEff;
            const aEffName = EFFECT_LABELS[p.aEff] || p.aEff;
            const curPassive = lv > 0 ? p.pb + (lv - 1) * p.pInc : p.pb;
            const curActive = lv > 0 ? p.ab + (lv - 1) * p.aInc : p.ab;

            return (
              <div
                key={p.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-bold text-[#e2e8f0]">
                    {p.name}
                    <span className="ml-2 text-xs text-[#f3d473] tabular-nums">
                      {p.tier} · Lv.{lv}/{maxCap}
                    </span>
                  </div>
                  <div className="text-[11px] tabular-nums leading-relaxed">
                    <span className={lv > 0 ? 'text-emerald-400 font-medium' : 'text-[#94a3b8]'}>
                      常駐：{pEffName} +{formatPrecisePct(curPassive)}
                    </span>
                    <span className="text-[#64748b]">（每級+{formatPrecisePct(p.pInc)}）</span>
                  </div>
                  <div className="text-[11px] tabular-nums leading-relaxed">
                    <span className={isOut ? 'text-[#f3d473] font-medium' : 'text-[#60a5fa]'}>
                      出戰：{aEffName} +{formatPrecisePct(curActive)} · 戰力 +{fmt(petPow)} 點
                    </span>
                    <span className="text-[#64748b]">
                      （每級+{formatPrecisePct(p.aInc)}
                      {lv > 0 ? (isOut ? ' · 已生效' : ' · 出戰生效') : ''}）
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8b9bb0] leading-snug">{p.desc}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {lv === 0 ? (
                    <GameBtn
                      size="sm"
                      variant="gold"
                      disabled={G.stone < p.cost}
                      onClick={() => onTamePet(p.id)}
                    >
                      馴服 ({fmt(p.cost)} 靈石)
                    </GameBtn>
                  ) : (
                    <>
                      <GameBtn
                        size="sm"
                        variant={isOut ? 'gold' : 'default'}
                        onClick={() => onSetActivePet(p.id)}
                      >
                        {isOut ? '出戰中' : '出戰'}
                      </GameBtn>
                      <GameBtn
                        size="sm"
                        disabled={
                          lv >= maxCap ||
                          G.stone <
                            Math.max(0, fCost - ((G.mats['mat_pet_exp'] || 0) > 0 ? 1000 : 0))
                        }
                        onClick={() => onFeedPet(p.id)}
                      >
                        {lv >= maxCap ? '滿階' : `餵養 (${fmt(fCost)} 靈石)`}
                      </GameBtn>
                    </>
                  )}
                </div>
              </div>
            );
          })}
      </div>
    </PanelCard>
  );
};
