import React, { useState } from 'react';
import { Bell, BellOff, BookOpen, Vibrate, VolumeX, X } from 'lucide-react';
import { fmt, fmtTime } from '../game/engine';
import type { InboxItem, OfflineSiegeSummary } from '../game/types';
import { isHapticsEnabled, setHapticsEnabled, triggerHaptic } from '../utils/haptics';
import { PWAInstallButton } from './PWAInstallButton';
import { GameBtn } from './ui';

export interface OfflineReward {
  sec: number;
  qi: number;
  stone: number;
  herb: number;
  siegeSummary?: OfflineSiegeSummary;
}

export interface ConfirmPromptState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface DungeonReport {
  name: string;
  won: boolean;
  steps: string[];
  summary: string;
}

export interface EventOutcomeEffect {
  label: string;
  value: string;
  tone?: 'gold' | 'green' | 'blue' | 'red' | 'neutral';
}

export interface EventOutcomeReport {
  title: string;
  choiceLabel: string;
  tone: 'gold' | 'green' | 'red' | 'neutral';
  headline: string;
  detail: string;
  effects: EventOutcomeEffect[];
}

interface GameModalsProps {
  offlineReward: OfflineReward | null;
  onCloseOffline: () => void;
  inboxOpen: boolean;
  inbox: InboxItem[];
  onCloseInbox: () => void;
  onResolveInbox: (idx: number, choice: 'A' | 'B') => void;
  eventOutcome: EventOutcomeReport | null;
  onCloseEventOutcome: () => void;
  saveModalOpen: boolean;
  saveCode: string;
  onCloseSaveModal: () => void;
  onCopySaveCode: () => void;
  onImportSaveCode: (raw: string) => void;
  onRequestReincarnate: () => void;
  siegeNotify: boolean;
  onToggleSiegeNotify: () => void;
  onOpenTutorial: () => void;
  confirmState: ConfirmPromptState | null;
  onCloseConfirm: () => void;
  dungeonReport: DungeonReport | null;
  onCloseDungeon: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  offlineReward,
  onCloseOffline,
  inboxOpen,
  inbox,
  onCloseInbox,
  onResolveInbox,
  eventOutcome,
  onCloseEventOutcome,
  saveModalOpen,
  saveCode,
  onCloseSaveModal,
  onCopySaveCode,
  onImportSaveCode,
  onRequestReincarnate,
  siegeNotify,
  onToggleSiegeNotify,
  onOpenTutorial,
  confirmState,
  onCloseConfirm,
  dungeonReport,
  onCloseDungeon,
}) => {
  const [importText, setImportText] = useState('');
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());

  return (
    <>
      {/* 離線掛機與攻城結算 */}
      {offlineReward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#f3d473] text-center">
              閉關出關 · 離線結算
            </h2>
            <p className="mt-1.5 text-xs text-[#94a3b8] text-center leading-relaxed">
              {offlineReward.sec >= 10 ? (
                <>
                  道友閉關潛修了 <span className="text-[#f3d473] font-bold">{fmtTime(offlineReward.sec)}</span>
                  ，期間靈脈與洞府自動運轉收穫如下：
                </>
              ) : (
                <>離線期間正好歷經偶數整點攻城，戰報已為道友結算如下：</>
              )}
            </p>

            <div className="mt-3 flex-1 overflow-y-auto space-y-3 pr-0.5">
              {offlineReward.sec >= 10 && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5">
                    <div className="text-[11px] text-[#8b9bb0]">修為靈氣</div>
                    <div className="text-sm font-bold text-[#60a5fa] tabular-nums mt-0.5">
                      +{fmt(offlineReward.qi)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5">
                    <div className="text-[11px] text-[#8b9bb0]">靈石礦脈</div>
                    <div className="text-sm font-bold text-[#f3d473] tabular-nums mt-0.5">
                      +{fmt(offlineReward.stone)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5">
                    <div className="text-[11px] text-[#8b9bb0]">基礎靈草</div>
                    <div className="text-sm font-bold text-[#4ade80] tabular-nums mt-0.5">
                      +{fmt(offlineReward.herb)}
                    </div>
                  </div>
                </div>
              )}

              {offlineReward.siegeSummary && offlineReward.siegeSummary.roundsCount > 0 && (
                <div className="rounded-xl border border-[#2c3747] bg-[#0e1319] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#1f2836] pb-2">
                    <div className="text-xs font-bold text-[#f3d473]">
                      離線攻城戰報（偶數整點結算）
                    </div>
                    <div className="text-[11px] text-[#94a3b8] tabular-nums">
                      共 {offlineReward.siegeSummary.roundsCount} 輪 ·{' '}
                      {offlineReward.siegeSummary.slotLabels.join('、')}
                    </div>
                  </div>

                  {(offlineReward.siegeSummary.totalContribGain > 0 ||
                    offlineReward.siegeSummary.totalStoneGain > 0 ||
                    offlineReward.siegeSummary.citiesGained.length > 0 ||
                    offlineReward.siegeSummary.citiesLost.length > 0) && (
                    <div className="rounded-lg border border-[#253042] bg-[#141b25] px-2.5 py-2 text-[11px] space-y-1">
                      {(offlineReward.siegeSummary.totalContribGain > 0 ||
                        offlineReward.siegeSummary.totalStoneGain > 0) && (
                        <div className="text-[#f3d473] tabular-nums">
                          戰功分紅：貢獻 +{fmt(offlineReward.siegeSummary.totalContribGain)} · 靈石 +
                          {fmt(offlineReward.siegeSummary.totalStoneGain)}
                        </div>
                      )}
                      {offlineReward.siegeSummary.citiesGained.length > 0 && (
                        <div className="text-[#4ade80]">
                          我宗新克：{offlineReward.siegeSummary.citiesGained.join('、')}
                        </div>
                      )}
                      {offlineReward.siegeSummary.citiesLost.length > 0 && (
                        <div className="text-[#f87171]">
                          我宗失守：{offlineReward.siegeSummary.citiesLost.join('、')}
                        </div>
                      )}
                    </div>
                  )}

                  {offlineReward.siegeSummary.reports.length === 0 ? (
                    <div className="py-2 text-center text-[11px] text-[#94a3b8]">
                      離線期間各派按兵不動，九州邊境相安無事（各派已自然休整補兵）。
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {offlineReward.siegeSummary.reports.map((rep, idx) => {
                        const cardCls =
                          rep.tone === 'gold'
                            ? 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                            : rep.tone === 'green'
                              ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
                              : rep.tone === 'red'
                                ? 'border-rose-500/40 bg-rose-950/25 text-rose-100'
                                : 'border-[#232d3a] bg-[#121821] text-[#cbd5e1]';
                        return (
                          <div
                            key={`${rep.slotMs}-${rep.attackerSectId}-${rep.targetCityId}-${idx}`}
                            className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${cardCls}`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] opacity-80 mb-0.5 tabular-nums">
                              <span>{rep.timeLabel} 整點戰役</span>
                              <span>
                                {rep.attackerName} → {rep.targetCityName}（
                                {rep.isBaseRaid
                                  ? rep.won
                                    ? '破壇減稅2時'
                                    : '受挫'
                                  : rep.won
                                    ? '攻破'
                                    : '受挫'}
                                ）
                              </span>
                            </div>
                            <div>{rep.summary}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <GameBtn variant="gold" size="lg" className="w-full mt-4 shrink-0" onClick={onCloseOffline}>
              收下修為並繼續修仙
            </GameBtn>
          </div>
        </div>
      )}

      {/* 江湖傳書匣 */}
      {inboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-2xl border border-[#d4af37]/50 bg-[#141a22] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#232d3a] pb-2.5 mb-3">
              <div>
                <h2 className="text-base font-bold text-[#f3d473]">江湖傳書匣 ({inbox.length})</h2>
                <p className="text-[11px] text-[#8b9bb0]">各地奇遇飛書與宿敵雪恥戰書皆匯聚於此</p>
              </div>
              <button
                type="button"
                onClick={onCloseInbox}
                className="p-2 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
                aria-label="關閉傳書匣"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {inbox.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#64748b]">
                  目前尚無新飛書，繼續掛機或歷練即可觸發奇遇。
                </div>
              ) : (
                inbox.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="rounded-xl border border-[#283342] bg-[#0e1319] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#f3d473]">{item.title}</span>
                      <span className="text-[10px] text-[#64748b] tabular-nums">{item.time}</span>
                    </div>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{item.text}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      <GameBtn
                        size="sm"
                        variant="gold"
                        className="whitespace-normal text-left h-auto py-2"
                        onClick={() => onResolveInbox(idx, 'A')}
                      >
                        {item.optA}
                      </GameBtn>
                      <GameBtn
                        size="sm"
                        className="whitespace-normal text-left h-auto py-2"
                        onClick={() => onResolveInbox(idx, 'B')}
                      >
                        {item.optB}
                      </GameBtn>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 備份與系統設定 */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#d4af37]/50 bg-[#141a22] p-4 shadow-2xl pb-safe">
            <div className="flex items-center justify-between border-b border-[#232d3a] pb-2.5 mb-3">
              <h2 className="text-base font-bold text-[#f3d473]">存檔備份與系統設定</h2>
              <button
                type="button"
                onClick={onCloseSaveModal}
                className="p-2 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
                aria-label="關閉設定"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              {/* Haptics & PWA */}
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {hapticsOn ? (
                    <Vibrate className="w-4 h-4 text-[#f3d473]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#64748b]" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-[#e2e8f0]">手機微震動回饋</div>
                    <div className="text-[11px] text-[#8b9bb0]">突破、爆擊、炸爐時觸發震動</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <GameBtn
                    size="sm"
                    variant={hapticsOn ? 'gold' : 'default'}
                    haptic={false}
                    onClick={() => {
                      const next = !hapticsOn;
                      setHapticsOn(next);
                      setHapticsEnabled(next);
                      if (next) triggerHaptic('success');
                    }}
                  >
                    {hapticsOn ? '已開啟' : '已關閉'}
                  </GameBtn>
                  <PWAInstallButton />
                </div>
              </div>

              {/* 攻城前 30 分鐘通知開關 */}
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {siegeNotify ? (
                    <Bell className="w-4 h-4 text-[#f3d473]" />
                  ) : (
                    <BellOff className="w-4 h-4 text-[#64748b]" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-[#e2e8f0]">戰情／攻城提前 30 分鐘通知</div>
                    <div className="text-[11px] text-[#8b9bb0]">
                      敵軍進犯或本宗出征前 30 分鐘發送掛機手機推播與提醒
                    </div>
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant={siegeNotify ? 'gold' : 'default'}
                  onClick={onToggleSiegeNotify}
                >
                  {siegeNotify ? '通知已開啟' : '通知已關閉'}
                </GameBtn>
              </div>

              {/* 新手仙途教學引導 */}
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#f3d473]" />
                  <div>
                    <div className="text-xs font-bold text-[#e2e8f0]">新手仙途教學引導</div>
                    <div className="text-[11px] text-[#8b9bb0]">
                      隨時重新查閱修煉、戰備、洞府、宗門與歷練等系統說明
                    </div>
                  </div>
                </div>
                <GameBtn
                  size="sm"
                  variant="gold"
                  onClick={() => {
                    onCloseSaveModal();
                    onOpenTutorial();
                  }}
                >
                  檢視教學
                </GameBtn>
              </div>

              {/* Export Save Code */}
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f3d473]">匯出精簡存檔碼（壓縮版）</span>
                  <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                    {saveCode.length} 字元
                  </span>
                </div>
                <textarea
                  readOnly
                  value={saveCode}
                  rows={3}
                  className="w-full rounded-lg border border-[#283342] bg-[#090d12] p-2 text-[11px] text-[#cbd5e1] font-mono break-all"
                />
                <GameBtn size="sm" variant="gold" onClick={onCopySaveCode}>
                  複製精簡存檔碼
                </GameBtn>
              </div>

              {/* Import Save Code */}
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 space-y-2">
                <div className="text-xs font-bold text-[#e2e8f0]">匯入存檔碼</div>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="請貼上精簡存檔碼 (XXL2:...)，亦相容舊版長存檔碼..."
                  rows={3}
                  className="w-full rounded-lg border border-[#283342] bg-[#090d12] p-2 text-[11px] text-[#cbd5e1] font-mono break-all"
                />
                <GameBtn
                  size="sm"
                  disabled={!importText.trim()}
                  onClick={() => {
                    onImportSaveCode(importText);
                    setImportText('');
                  }}
                >
                  讀取並覆蓋當前進度
                </GameBtn>
              </div>

              {/* Reincarnate */}
              <div className="rounded-xl border border-rose-900/50 bg-rose-950/20 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-rose-300">轉世重修（開啟新一輪）</div>
                  <div className="text-[11px] text-[#8b9bb0]">永久保留成就圖鑑與稱號紀錄</div>
                </div>
                <GameBtn size="sm" variant="danger" onClick={onRequestReincarnate}>
                  轉世重修
                </GameBtn>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 古修地宮十步探險結算 */}
      {dungeonReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[82dvh] flex flex-col rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#f3d473]">
              {dungeonReport.name} · {dungeonReport.won ? '破陣凱旋' : '重傷撤離'}
            </h2>
            <div className="mt-2.5 flex-1 overflow-y-auto space-y-1 rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5 text-xs text-[#cbd5e1]">
              {dungeonReport.steps.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
            <div className="mt-2.5 rounded-xl border border-[#2a2310] bg-[#1c180c] px-3 py-2 text-xs font-bold text-[#f3d473]">
              {dungeonReport.summary}
            </div>
            <GameBtn variant="gold" className="w-full mt-3" onClick={onCloseDungeon}>
              收下戰利品
            </GameBtn>
          </div>
        </div>
      )}

      {/* 隨機事件／傳書選擇結果視窗 */}
      {eventOutcome && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            className={`w-full max-w-md rounded-2xl border bg-[#141a22] p-5 shadow-2xl ${
              eventOutcome.tone === 'red'
                ? 'border-rose-500/70'
                : eventOutcome.tone === 'green'
                  ? 'border-emerald-500/70'
                  : eventOutcome.tone === 'neutral'
                    ? 'border-[#475569]'
                    : 'border-[#d4af37]/70'
            }`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#232d3a] pb-2.5">
              <div>
                <div
                  className={`text-xs font-bold ${
                    eventOutcome.tone === 'red'
                      ? 'text-rose-400'
                      : eventOutcome.tone === 'green'
                        ? 'text-emerald-400'
                        : eventOutcome.tone === 'neutral'
                          ? 'text-[#94a3b8]'
                          : 'text-[#f3d473]'
                  }`}
                >
                  {eventOutcome.headline}
                </div>
                <h3 className="mt-0.5 text-base font-bold text-[#e2e8f0]">{eventOutcome.title}</h3>
              </div>
              <button
                type="button"
                onClick={onCloseEventOutcome}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
                aria-label="關閉結果視窗"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-[#232d3a] bg-[#0e1319] px-3 py-2">
              <div className="text-[11px] text-[#8b9bb0]">你的抉擇</div>
              <div className="mt-0.5 text-xs font-medium text-[#cbd5e1] leading-relaxed">
                {eventOutcome.choiceLabel}
              </div>
            </div>

            <p className="mt-3 text-xs text-[#e2e8f0] leading-relaxed">{eventOutcome.detail}</p>

            {eventOutcome.effects.length > 0 ? (
              <div className="mt-3 space-y-1.5 rounded-xl border border-[#283342] bg-[#0e1319] p-3">
                <div className="text-[11px] font-semibold text-[#8b9bb0]">實際結算結果</div>
                {eventOutcome.effects.map((eff, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#cbd5e1]">{eff.label}</span>
                    <span
                      className={`font-bold tabular-nums ${
                        eff.tone === 'red'
                          ? 'text-rose-400'
                          : eff.tone === 'green'
                            ? 'text-emerald-400'
                            : eff.tone === 'blue'
                              ? 'text-[#60a5fa]'
                              : eff.tone === 'neutral'
                                ? 'text-[#94a3b8]'
                                : 'text-[#f3d473]'
                      }`}
                    >
                      {eff.value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-[#232d3a] bg-[#0e1319] px-3 py-2.5 text-center text-xs text-[#94a3b8]">
                本次事件未增減修為或資源，心境安然。
              </div>
            )}

            <GameBtn variant="gold" size="lg" className="w-full mt-4" onClick={onCloseEventOutcome}>
              確定
            </GameBtn>
          </div>
        </div>
      )}

      {/* 應用程式內確認視窗（取代 window.confirm） */}
      {confirmState && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-4 shadow-2xl">
            <h3 className="text-base font-bold text-[#f3d473]">{confirmState.title}</h3>
            <p className="mt-2 text-xs text-[#cbd5e1] leading-relaxed whitespace-pre-line">
              {confirmState.message}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <GameBtn onClick={onCloseConfirm}>取消</GameBtn>
              <GameBtn
                variant={confirmState.danger ? 'danger' : 'gold'}
                onClick={() => {
                  const fn = confirmState.onConfirm;
                  onCloseConfirm();
                  fn();
                }}
              >
                {confirmState.confirmLabel || '確定'}
              </GameBtn>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
