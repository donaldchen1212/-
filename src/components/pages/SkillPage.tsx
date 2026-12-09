import React from 'react';
import { EFFECT_LABELS, fmt, formatPrecisePct } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface SkillPageProps {
  db: GameDB;
  G: GameState;
  onUpgradeSkill: (skillId: string) => void;
  onToggleSkillSlot: (skillId: string) => void;
}

export const SkillPage: React.FC<SkillPageProps> = ({
  db,
  G,
  onUpgradeSkill,
  onToggleSkillSlot,
}) => {
  const insightDiscount = Math.min(0.4, (G.blds.bld_07 || 0) * 0.01);
  const activeSkillName =
    db.skills.find((s) => s.id === G.activeSkill)?.name || '無';
  const passiveSkillNames =
    G.passiveSkills
      .map((id) => db.skills.find((s) => s.id === id)?.name || id)
      .join('、') || '無';

  return (
    <PanelCard
      title="絕世功法參悟"
      subtitle={`主修槽(1)：${activeSkillName} · 高效槽(${G.passiveSkills.length}/2)：${passiveSkillNames}`}
      rightSlot={
        <span className="text-xs text-[#f3d473] font-bold tabular-nums">
          靈石：{fmt(G.stone)}
        </span>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {db.skills
          .filter((sk) => sk.r <= G.r)
          .map((sk) => {
            const lv = G.skills[sk.id] || 0;
            const maxCap = Math.min(sk.max, (G.r - sk.r + 1) * sk.perR);
            const cost = Math.floor(sk.cost * Math.pow(sk.mult, lv) * (1 - insightDiscount));
            const isSlot =
              (sk.type === 'active' && G.activeSkill === sk.id) ||
              (sk.type === 'passive' && G.passiveSkills.includes(sk.id));
            const preReqMet = !sk.reqId || (G.skills[sk.reqId] || 0) >= sk.reqLv;

            const effName = EFFECT_LABELS[sk.eff] || sk.eff;
            const baseVal = lv > 0 ? sk.b + (lv - 1) * sk.inc : 0;
            const isResonant = sk.type === 'active' && lv >= sk.max;
            const passiveMult = sk.type === 'passive' && isSlot ? 2.5 : 1;
            const activeCurVal =
              sk.type === 'active'
                ? (isSlot ? baseVal : 0) + (isResonant ? sk.res : 0)
                : baseVal * passiveMult;
            const nextGain =
              lv === 0
                ? sk.b
                : sk.type === 'passive' && isSlot
                  ? sk.inc * 2.5
                  : sk.inc;
            const willUnlockRes = sk.type === 'active' && lv + 1 === sk.max && sk.res > 0;

            return (
              <div
                key={sk.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <b className="text-sm text-[#e2e8f0]">{sk.name}</b>
                    <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                      {sk.type === 'active' ? '主修' : '被動'} · Lv.{lv}/{maxCap}
                    </span>
                    {lv >= sk.max && (
                      <span className="text-[11px] font-bold text-[#4ade80]">已圓滿共鳴</span>
                    )}
                  </div>

                  <div className="mt-1 text-xs font-medium tabular-nums">
                    {lv > 0 ? (
                      sk.type === 'active' ? (
                        isSlot ? (
                          <span className="text-emerald-400">
                            當前效果：{effName} +{formatPrecisePct(activeCurVal)}
                            {isResonant ? '（含滿級共鳴）' : ''}
                          </span>
                        ) : (
                          <span className="text-[#94a3b8]">
                            未裝備主修（裝備後 {effName} +{formatPrecisePct(baseVal)}
                            {isResonant ? `；已常駐共鳴 +${formatPrecisePct(sk.res)}` : ''}）
                          </span>
                        )
                      ) : (
                        <span className="text-emerald-400">
                          當前效果：{effName} +{formatPrecisePct(activeCurVal)}
                          <span className="text-[#8b9bb0] ml-1">
                            ({isSlot ? '高效槽×2.5' : '常駐基礎'})
                          </span>
                        </span>
                      )
                    ) : (
                      <span className="text-[#8b9bb0]">
                        當前效果：未參悟（1級 {effName} +{formatPrecisePct(sk.b)}）
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-[#8b9bb0] mt-0.5 leading-relaxed">{sk.desc}</p>
                  {!preReqMet && (
                    <p className="text-[11px] text-amber-400 mt-0.5">前置：{sk.req}</p>
                  )}
                </div>

                <div className="flex flex-col items-stretch sm:items-end gap-1 shrink-0">
                  {lv < maxCap && (
                    <div className="text-[11px] text-[#4ade80] font-semibold tabular-nums sm:text-right">
                      {lv === 0 ? '參悟獲得' : '升級增加'} {effName} +{formatPrecisePct(nextGain)}
                      {willUnlockRes ? ` + 共鳴${formatPrecisePct(sk.res)}` : ''}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    {lv > 0 && (
                      <GameBtn
                        size="sm"
                        variant={isSlot ? 'gold' : 'default'}
                        onClick={() => onToggleSkillSlot(sk.id)}
                      >
                        {isSlot ? '卸下' : '運轉'}
                      </GameBtn>
                    )}
                    <GameBtn
                      size="sm"
                      disabled={!preReqMet || lv >= maxCap || G.stone < cost}
                      onClick={() => onUpgradeSkill(sk.id)}
                    >
                      {lv >= maxCap
                        ? '境界上限'
                        : `${lv === 0 ? '參悟' : '升級'} +${formatPrecisePct(nextGain)} (${fmt(cost)}石)`}
                    </GameBtn>
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </PanelCard>
  );
};
