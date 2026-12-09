import React, { useState } from 'react';
import { Gift, RefreshCw, X } from 'lucide-react';
import {
  AUTO_DUAL_EFFICIENCY,
  EFFECT_LABELS,
  fmt,
  fmtTime,
  formatPrecisePct,
  getDualCdSec,
  MAX_PARTNER_AFFINITY,
  PARTNER_AFFINITY_PER_LV,
  PARTNER_MAX_LV,
  resolvePartnerFavoriteGift,
} from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface PartnerPageProps {
  db: GameDB;
  G: GameState;
  nowMs: number;
  onWooPartner: (ptId: string) => void;
  onGiftPartner: (ptId: string, method: 'favorite' | 'jade' | 'stone') => void;
  onSetMainPartner: (ptId: string) => void;
  onStartDualCult: () => void;
  onToggleAutoDual: () => void;
}

export const PartnerPage: React.FC<PartnerPageProps> = ({
  db,
  G,
  nowMs,
  onWooPartner,
  onGiftPartner,
  onSetMainPartner,
  onStartDualCult,
  onToggleAutoDual,
}) => {
  const [giftModalPartnerId, setGiftModalPartnerId] = useState<string | null>(null);

  const dualLeft = Math.max(0, Math.ceil((G.dualEnd - nowMs) / 1000));
  const cdLeft = Math.max(0, Math.ceil((G.dualCdEnd - nowMs) / 1000));
  const mainPartnerName = db.partners.find((p) => p.id === G.mainPartner)?.name || '未冊封';

  const modalPartner = giftModalPartnerId
    ? db.partners.find((p) => p.id === giftModalPartnerId) || null
    : null;
  const modalFav = modalPartner
    ? resolvePartnerFavoriteGift(db, G, modalPartner.gift)
    : null;
  const modalGiftCdLeft = modalPartner
    ? Math.max(0, Math.ceil(((G.partnerGiftCd?.[modalPartner.id] || 0) - nowMs) / 1000))
    : 0;
  const modalAff = modalPartner
    ? Math.min(MAX_PARTNER_AFFINITY, G.partners[modalPartner.id] || 0)
    : 0;
  const modalIsMax = modalAff >= MAX_PARTNER_AFFINITY;
  const jadeCount = Math.floor(G.mats['sh_gift'] || 0);

  const autoDualOn = Boolean(G.autoDual);
  const autoPct = Math.round(AUTO_DUAL_EFFICIENCY * 100);

  return (
    <>
      <PanelCard
        title="仙侶同心居"
        subtitle={`本命道侶：${mainPartnerName}（更換本命會受反噬懲罰）`}
        rightSlot={
          <span
            className={`text-xs font-bold tabular-nums ${
              dualLeft > 0 ? 'text-[#4ade80]' : cdLeft > 0 ? 'text-[#8b9bb0]' : 'text-[#f3d473]'
            }`}
          >
            {dualLeft > 0
              ? `雙修中 ${fmtTime(dualLeft)}（${G.dualIsAuto ? `自動${autoPct}%` : '手動100%'}）`
              : cdLeft > 0
                ? `冷卻 ${fmtTime(cdLeft)}`
                : '可雙修'}
          </span>
        }
      >
        {/* 自動雙修控制列 */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] px-3 py-2 text-xs">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold text-[#e2e8f0]">
              <RefreshCw
                className={`w-3.5 h-3.5 ${autoDualOn ? 'text-[#4ade80]' : 'text-[#64748b]'}`}
              />
              <span>
                全自動雙修：
                <span className={autoDualOn ? 'text-[#4ade80]' : 'text-[#94a3b8]'}>
                  {autoDualOn ? `已開啟（掛機收益 ${autoPct}%）` : '已關閉（手動 100%）'}
                </span>
              </span>
            </div>
            <div className="text-[11px] text-[#8b9bb0]">
              開啟後冷卻結束會自動與本命道侶雙修，但雙修戰力與吐納收益降為手動的 {autoPct}%；手動點擊雙修仍享 100% 滿額收益。
            </div>
          </div>
          <GameBtn
            size="sm"
            variant={autoDualOn ? 'gold' : 'default'}
            disabled={!G.mainPartner}
            onClick={onToggleAutoDual}
          >
            {autoDualOn ? '關閉自動雙修' : '開啟自動雙修'}
          </GameBtn>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {db.partners
            .filter((pt) => pt.r <= G.r)
            .map((pt) => {
              const aff = Math.min(MAX_PARTNER_AFFINITY, G.partners[pt.id] || 0);
              const isAffMax = aff >= MAX_PARTNER_AFFINITY;
              const isMain = G.mainPartner === pt.id;
              const giftCdLeft = Math.max(
                0,
                Math.ceil(((G.partnerGiftCd?.[pt.id] || 0) - nowMs) / 1000)
              );
              const effName = EFFECT_LABELS[pt.eff] || pt.eff;
              const affSteps = Math.floor(aff / PARTNER_AFFINITY_PER_LV);
              const mainMult = isMain ? 2 : 1;
              const curAura = aff > 0 ? (pt.b + affSteps * pt.inc) * mainMult : pt.b;
              const effDualCd = getDualCdSec(pt.cd, G.blds.bld_08 || 0);
              const fav = resolvePartnerFavoriteGift(db, G, pt.gift);
              const hasFav = fav.owned >= fav.costQty;

              return (
                <div
                  key={pt.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-[#e2e8f0] flex items-center flex-wrap gap-x-2 gap-y-0.5">
                      <span>{pt.name}</span>
                      <span className="text-xs font-normal text-[#8b9bb0] tabular-nums">
                        {pt.title}
                        {aff > 0
                          ? ` · 好感 ${aff}/${MAX_PARTNER_AFFINITY}（${affSteps}/${PARTNER_MAX_LV}階）`
                          : ` · 好感 0/${MAX_PARTNER_AFFINITY}`}
                      </span>
                      {isAffMax && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#d4af37]/60 bg-[#2c220b] text-[#f3d473] leading-none">
                          好感已滿
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] tabular-nums leading-relaxed">
                      <span className={aff > 0 ? 'text-emerald-400 font-medium' : 'text-[#94a3b8]'}>
                        常駐：{effName} +{formatPrecisePct(curAura)}
                        {isMain ? '（本命×2）' : ''}
                      </span>
                      <span className="text-[#64748b]">
                        （每{PARTNER_AFFINITY_PER_LV}好感+{formatPrecisePct(pt.inc * mainMult)}，上限{' '}
                        {MAX_PARTNER_AFFINITY}
                        {!isMain ? ' · 本命翻倍' : ''}）
                      </span>
                    </div>
                    <div className="text-[11px] text-[#f3d473]/90 tabular-nums leading-relaxed">
                      雙修：戰力 +{formatPrecisePct(pt.dualB)} · 吐納 +35%（自動 {autoPct}%：戰力 +
                      {formatPrecisePct(pt.dualB * AUTO_DUAL_EFFICIENCY)} · 吐納 +
                      {formatPrecisePct(0.35 * AUTO_DUAL_EFFICIENCY)}｜{fmtTime(pt.dur)}／冷卻{' '}
                      {fmtTime(effDualCd)}）
                    </div>
                    <p className="text-[11px] text-[#8b9bb0] leading-snug tabular-nums">
                      偏好：
                      <span className={hasFav ? 'text-emerald-400 font-semibold' : 'text-[#cbd5e1]'}>
                        {fav.label}
                        {fav.costQty > 1 ? `×${fav.costQty}` : ''}
                      </span>
                      <span className="text-[#64748b]">（持有 {fmt(fav.owned)}）</span>
                      {' · '}
                      {pt.perk}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {aff === 0 ? (
                      <GameBtn
                        size="sm"
                        variant="gold"
                        disabled={G.stone < pt.cost}
                        onClick={() => onWooPartner(pt.id)}
                      >
                        結緣 ({fmt(pt.cost)} 靈石)
                      </GameBtn>
                    ) : (
                      <>
                        <GameBtn
                          size="sm"
                          variant={!isAffMax && giftCdLeft === 0 && hasFav ? 'gold' : 'default'}
                          disabled={isAffMax || giftCdLeft > 0}
                          onClick={() => setGiftModalPartnerId(pt.id)}
                        >
                          {isAffMax ? (
                            '好感已滿'
                          ) : giftCdLeft > 0 ? (
                            `冷卻 ${fmtTime(giftCdLeft)}`
                          ) : (
                            <>
                              <Gift className="w-3.5 h-3.5 mr-1" />
                              贈禮
                            </>
                          )}
                        </GameBtn>
                        <GameBtn
                          size="sm"
                          variant={isMain ? 'gold' : 'default'}
                          disabled={isMain}
                          onClick={() => onSetMainPartner(pt.id)}
                        >
                          {isMain ? '本命' : '立為本命'}
                        </GameBtn>
                        {isMain && (
                          <GameBtn
                            size="sm"
                            variant="gold"
                            disabled={cdLeft > 0}
                            onClick={onStartDualCult}
                          >
                            雙修
                          </GameBtn>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </PanelCard>

      {/* 仙侶贈禮選擇視窗（獨立彈窗，避免卡片按鈕過多跑版） */}
      {modalPartner && modalFav && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="選擇贈送禮品"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-[#232d3a] pb-2.5">
              <div>
                <div className="text-[11px] text-[#8b9bb0] tabular-nums">
                  {modalPartner.title} · 當前好感 {modalAff}/{MAX_PARTNER_AFFINITY}
                  {modalIsMax ? '（已滿）' : ''}
                </div>
                <h3 className="text-base font-bold text-[#f3d473] mt-0.5">
                  贈禮予【{modalPartner.name}】
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGiftModalPartnerId(null)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
                aria-label="關閉贈禮視窗"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {/* 1. 偏好專屬禮物 */}
              <div className="rounded-xl border border-[#d4af37]/45 bg-[#1b180e] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#f3d473]">
                      {modalFav.label} ×{modalFav.costQty}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#d4af37]/60 bg-[#2c220b] text-[#f3d473] leading-none">
                      偏好最愛
                    </span>
                  </div>
                  <div className="text-[11px] text-[#cbd5e1] mt-1 tabular-nums">
                    好感 <b className="text-emerald-400">+{modalFav.gain}</b> · 持有{' '}
                    <span className={modalFav.owned >= modalFav.costQty ? 'text-emerald-400' : 'text-rose-400'}>
                      {fmt(modalFav.owned)} {modalFav.unit}
                    </span>
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant="gold"
                  disabled={modalIsMax || modalGiftCdLeft > 0 || modalFav.owned < modalFav.costQty}
                  onClick={() => {
                    onGiftPartner(modalPartner.id, 'favorite');
                    setGiftModalPartnerId(null);
                  }}
                >
                  贈送偏好
                </GameBtn>
              </div>

              {/* 2. 姻緣同心玉佩 */}
              <div className="rounded-xl border border-[#283342] bg-[#0e1319] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#e2e8f0]">姻緣同心玉佩 ×1</div>
                  <div className="text-[11px] text-[#94a3b8] mt-1 tabular-nums">
                    好感 <b className="text-[#f3d473]">+50</b> · 持有{' '}
                    <span className={jadeCount > 0 ? 'text-emerald-400' : 'text-[#64748b]'}>
                      {fmt(jadeCount)} 枚
                    </span>
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant="gold"
                  disabled={modalIsMax || modalGiftCdLeft > 0 || jadeCount <= 0}
                  onClick={() => {
                    onGiftPartner(modalPartner.id, 'jade');
                    setGiftModalPartnerId(null);
                  }}
                >
                  贈送玉佩
                </GameBtn>
              </div>

              {/* 3. 普通靈石禮品 */}
              <div className="rounded-xl border border-[#283342] bg-[#0e1319] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#e2e8f0]">修煉禮品（200 靈石）</div>
                  <div className="text-[11px] text-[#94a3b8] mt-1 tabular-nums">
                    好感 <b className="text-emerald-400">+10</b> · 靈石 {fmt(G.stone)}
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  disabled={modalIsMax || modalGiftCdLeft > 0 || G.stone < 200}
                  onClick={() => {
                    onGiftPartner(modalPartner.id, 'stone');
                    setGiftModalPartnerId(null);
                  }}
                >
                  贈送靈石
                </GameBtn>
              </div>
            </div>

            <div className="text-[11px] text-[#8b9bb0] text-center">
              {modalIsMax
                ? `好感度已達上限 ${MAX_PARTNER_AFFINITY}（滿階 ${PARTNER_MAX_LV} 階），無需再贈禮`
                : modalGiftCdLeft > 0
                  ? `贈禮冷卻中，尚餘 ${fmtTime(modalGiftCdLeft)}`
                  : `每 ${PARTNER_AFFINITY_PER_LV} 點好感提升 1 階光環（上限 ${MAX_PARTNER_AFFINITY}／共 ${PARTNER_MAX_LV} 階）；贈禮後冷卻 5 分鐘`}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
