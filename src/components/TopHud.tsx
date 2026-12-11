import React from 'react';
import { Mail, Save, Settings, Swords } from 'lucide-react';
import {
  fmt,
  fmtTime,
  formatClockHM,
  getNextEvenHourMs,
  resolveEquippedTitle,
  SIEGE_LEAD_NOTICE_MS,
} from '../game/engine';
import type { GameDB, GameState } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { PWAInstallButton } from './PWAInstallButton';

interface TopHudProps {
  db: GameDB;
  G: GameState;
  power: number;
  nowMs: number;
  onOpenInbox: () => void;
  onManualSave: () => void;
  onOpenSaveModal: () => void;
  onOpenMap: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  db,
  G,
  power,
  nowMs,
  onOpenInbox,
  onManualSave,
  onOpenSaveModal,
  onOpenMap,
}) => {
  const rm = db.realms[G.r] || db.realms[0];
  const day = Math.floor((G.elapsedSec || 0) / 86400) + 1;
  const baseName = G.playerName?.trim() || '道友';
  const equippedTitle = resolveEquippedTitle(db, G);

  const nextEvenMs = getNextEvenHourMs(nowMs);
  const pendingTargetMs = G.pendingSiege?.executeAtMs || nextEvenMs;
  const msToSiege = Math.max(0, pendingTargetMs - nowMs);
  const showSiegeBanner = Boolean(G.pendingSiege) && msToSiege > 0 && msToSiege <= SIEGE_LEAD_NOTICE_MS;
  const siegeOrders = G.pendingSiege?.orders || [];
  const siegeTimeLabel = formatClockHM(pendingTargetMs, nowMs);
  const siegeCdSec = Math.max(0, Math.ceil(msToSiege / 1000));

  return (
    <header className="shrink-0 z-30 border-b border-[#d4af37]/35 bg-gradient-to-b from-[#1a222d] to-[#11161d] pt-safe">
      <div className="mx-auto max-w-7xl px-3 py-2">
        {/* Top Row: Brand + Utility Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-base sm:text-lg font-bold tracking-[0.18em] text-[#f3d473] whitespace-nowrap shrink-0">
              修仙錄
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#e2e8f0] truncate">
              {equippedTitle ? (
                <>
                  <span className="text-[#f3d473]">{equippedTitle}</span>
                  <span className="text-[#8b9bb0]">·</span>
                  <span>{baseName}</span>
                </>
              ) : (
                baseName
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onOpenInbox();
              }}
              aria-label="江湖傳書匣"
              className="relative flex items-center gap-1 rounded-xl border border-[#2f3c4d] bg-[#1b232e] px-2.5 py-1.5 text-xs text-[#e2e8f0] active:scale-95 transition-transform min-h-[36px]"
            >
              <Mail className="w-3.5 h-3.5 text-[#f3d473]" />
              <span className="hidden sm:inline">傳書</span>
              {G.inbox.length > 0 && (
                <span className="ml-0.5 rounded-full bg-red-600 px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
                  {G.inbox.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('success');
                onManualSave();
              }}
              aria-label="立即存檔"
              className="flex items-center gap-1 rounded-xl bg-gradient-to-b from-[#e6c35c] to-[#b58d1e] px-2.5 py-1.5 text-xs font-bold text-[#101318] active:scale-95 transition-transform min-h-[36px]"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">存檔</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onOpenSaveModal();
              }}
              aria-label="備份與設定"
              className="flex items-center gap-1 rounded-xl border border-[#2f3c4d] bg-[#1b232e] px-2.5 py-1.5 text-xs text-[#cbd5e1] active:scale-95 transition-transform min-h-[36px]"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">設定</span>
            </button>
          </div>
        </div>

        {/* Day / Age Status Line */}
        <div className="mt-1 flex items-center justify-between text-[11px] text-[#94a3b8] tabular-nums">
          <span>修行第 {day} 天</span>
          <span>
            壽元 {G.age} / {G.maxAge} 歲
          </span>
        </div>

        {/* 2x2 on mobile, 4-col on desktop so Realm/Level never truncates */}
        <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
          <div className="rounded-lg border border-[#25303e] bg-[#0e1319] px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[#8b9bb0] shrink-0">境界</span>
            <span className="font-bold text-[#f3d473] whitespace-nowrap">
              {rm.name} {G.lv}層
            </span>
          </div>
          <div className="rounded-lg border border-[#25303e] bg-[#0e1319] px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[#8b9bb0] shrink-0">戰力</span>
            <span className="font-bold text-[#60a5fa] tabular-nums whitespace-nowrap">
              {fmt(power)}
            </span>
          </div>
          <div className="rounded-lg border border-[#25303e] bg-[#0e1319] px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[#8b9bb0] shrink-0">靈石</span>
            <span className="font-bold text-[#f3d473] tabular-nums whitespace-nowrap">
              {fmt(G.stone)}
            </span>
          </div>
          <div className="rounded-lg border border-[#25303e] bg-[#0e1319] px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[#8b9bb0] shrink-0">靈草</span>
            <span className="font-bold text-[#4ade80] tabular-nums whitespace-nowrap">
              {fmt(G.herb)}
            </span>
          </div>
        </div>

        {/* 距下輪偶數整點攻城 <= 30 分鐘時，於最上方顯示全部攻城目標（含 NPC） */}
        {showSiegeBanner && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onOpenMap();
            }}
            className="mt-1.5 w-full rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1.5 text-left text-[11px] leading-snug hover:border-amber-400/70 transition-colors"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span className="inline-flex items-center gap-1 font-bold text-[#f3d473] shrink-0">
                <Swords className="w-3.5 h-3.5" />
                {siegeTimeLabel} 攻城預告（剩 {fmtTime(siegeCdSec)}）：
              </span>
              {siegeOrders.length === 0 ? (
                <span className="text-[#cbd5e1]">本輪各派按兵不動，暫無出兵目標</span>
              ) : (
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  {siegeOrders.map((ord, idx) => {
                    const isDef =
                      !ord.isPlayerSect &&
                      Boolean(G.sect) &&
                      G.cityOwner[ord.targetCityId] === G.sect;
                    const cls = isDef
                      ? 'text-rose-300 font-bold'
                      : ord.isPlayerSect
                        ? 'text-[#f3d473] font-semibold'
                        : 'text-sky-200';
                    const tag = ord.isCoalition
                      ? '[聯軍]'
                      : isDef
                        ? '[守城]'
                        : ord.isPlayerSect
                          ? '[本宗]'
                          : '[NPC]';
                    return (
                      <span
                        key={`${ord.attackerSectId}-${ord.targetCityId}-${idx}`}
                        className={cls}
                      >
                        {tag} {ord.attackerName}→{ord.targetCityName}
                      </span>
                    );
                  })}
                </span>
              )}
            </div>
          </button>
        )}
      </div>
    </header>
  );
};
