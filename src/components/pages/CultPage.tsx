import React, { useEffect, useState } from 'react';
import {
  fmt,
  fmtRate,
  fmtTime,
  formatPlayerDisplayName,
  getAvailablePlayerTitles,
  getBtChance,
  getReqQi,
} from '../../game/engine';
import type {
  ComputedRates,
  ComputedStats,
  GameDB,
  GameState,
  LogEntry,
  MetaState,
} from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface CultPageProps {
  db: GameDB;
  G: GameState;
  meta: MetaState;
  st: ComputedStats;
  rt: ComputedRates;
  logs: LogEntry[];
  selBtPill: string;
  useProtect: boolean;
  onChangeBtPill: (id: string) => void;
  onChangeProtect: (v: boolean) => void;
  onAttemptBreakthrough: () => void;
  onEquipTitle: (titleId: string | null) => void;
}

export const CultPage: React.FC<CultPageProps> = ({
  db,
  G,
  meta,
  st,
  rt,
  logs,
  selBtPill,
  useProtect,
  onChangeBtPill,
  onChangeProtect,
  onAttemptBreakthrough,
  onEquipTitle,
}) => {
  const [liveNow, setLiveNow] = useState<number>(() => Date.now());

  const mindEnd = G.tempBuffs?.mindDebuffEnd || 0;
  const mindPenalty = G.tempBuffs?.mindDebuffVal || 0;

  useEffect(() => {
    setLiveNow(Date.now());
    const maxEnd = Math.max(G.demonEnd, mindEnd);
    if (maxEnd <= Date.now()) return;
    const t = window.setInterval(() => {
      const nowTick = Date.now();
      setLiveNow(nowTick);
      if (nowTick >= maxEnd) {
        window.clearInterval(t);
      }
    }, 250);
    return () => window.clearInterval(t);
  }, [G.demonEnd, mindEnd]);

  const req = getReqQi(db, G);
  const pctQi = Math.min(100, (G.qi / Math.max(1, req)) * 100);
  const btChance = getBtChance(db, G, st, selBtPill);
  const demonLeft = G.demonEnd > liveNow ? Math.ceil((G.demonEnd - liveNow) / 1000) : 0;
  const demonPct = Math.max(0, Math.min(100, (demonLeft / 300) * 100));
  const mindLeft =
    mindPenalty > 0 && mindEnd > liveNow ? Math.ceil((mindEnd - liveNow) / 1000) : 0;
  const mindMaxSec = mindPenalty >= 0.25 ? 300 : 120;
  const mindPct = Math.max(0, Math.min(100, (mindLeft / mindMaxSec) * 100));
  const btPills = ['pill_01', 'pill_02', 'pill_03'].filter((id) => (G.pills[id] || 0) > 0);
  const rm = db.realms[G.r] || db.realms[0];
  const displayName = formatPlayerDisplayName(db, G);
  const availableTitles = getAvailablePlayerTitles(db, G, meta);
  const achTitles = availableTitles.filter((t) => t.group === 'achievement');
  const identityTitles = availableTitles.filter((t) => t.group === 'identity');
  const activeTitleId =
    G.equippedTitle && availableTitles.some((t) => t.id === G.equippedTitle)
      ? G.equippedTitle
      : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
      <PanelCard
        title="道基吐納與境界突破"
        subtitle={`${displayName} · ${G.root.name} · ${G.origin.name}`}
        rightSlot={
          <span className="text-xs font-bold text-[#f3d473] tabular-nums">
            {rm.name} {G.lv}/10 層
          </span>
        }
      >
        {/* 稱號佩戴欄位 */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#8b9bb0] shrink-0">佩戴稱號</span>
            <span className="font-bold text-[#f3d473] truncate">{displayName}</span>
          </div>
          <select
            aria-label="選擇佩戴稱號"
            value={activeTitleId}
            onChange={(e) => onEquipTitle(e.target.value || null)}
            className="min-h-[34px] max-w-full sm:max-w-[230px] rounded-lg border border-[#2f3c4d] bg-[#141a22] px-2.5 text-xs text-white"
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
        {demonLeft > 0 && (
          <div className="mb-2.5 rounded-xl border border-red-800/70 bg-red-950/50 px-3 py-2 text-xs text-red-200 tabular-nums space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">走火入魔反噬中：吐納效率減半</span>
              <span className="font-bold text-red-300 shrink-0">
                剩餘 {fmtTime(demonLeft)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-red-950 border border-red-900/70">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-rose-400 transition-all duration-300"
                style={{ width: `${demonPct}%` }}
              />
            </div>
          </div>
        )}
        {mindLeft > 0 && (
          <div className="mb-2.5 rounded-xl border border-amber-700/70 bg-amber-950/40 px-3 py-2 text-xs text-amber-200 tabular-nums space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {mindPenalty >= 0.25 ? '道心蒙塵（避戰心境受損）' : '氣血調息（應戰惜敗微傷）'}：吐納效率 -
                {Math.round(mindPenalty * 100)}%
              </span>
              <span className="font-bold text-amber-300 shrink-0">
                剩餘 {fmtTime(mindLeft)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-amber-950 border border-amber-800/70">
              <div
                className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-all duration-300"
                style={{ width: `${mindPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#0e1319] border border-[#232d3a] p-2.5 text-center text-xs">
          <div>
            <div className="text-[#8b9bb0]">吐納靈氣</div>
            <div className="mt-0.5 font-bold text-[#4ade80] tabular-nums">+{fmtRate(rt.qiSec)}</div>
          </div>
          <div>
            <div className="text-[#8b9bb0]">靈石礦脈</div>
            <div className="mt-0.5 font-bold text-[#f3d473] tabular-nums">
              +{fmtRate(rt.stoneSec)}
            </div>
          </div>
          <div>
            <div className="text-[#8b9bb0]">藥園採草</div>
            <div className="mt-0.5 font-bold text-[#cbd5e1] tabular-nums">
              +{fmtRate(rt.herbSec)}
            </div>
          </div>
        </div>

        {/* Qi Progress Bar */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#8b9bb0]">修為靈氣進度</span>
            <span className="font-bold text-[#f3d473] tabular-nums">
              {fmt(G.qi)} / {fmt(req)} ({pctQi.toFixed(1)}%)
            </span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full border border-[#2a3544] bg-[#0a0d11]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a87c18] via-[#d4af37] to-[#f6df8b] transition-all duration-300"
              style={{ width: `${pctQi}%` }}
            />
          </div>
        </div>

        {/* Breakthrough Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5 text-xs">
          <div>
            當前突破成功率：
            <strong className="ml-1 text-sm text-[#f3d473] tabular-nums">
              {(btChance * 100).toFixed(1)}%
            </strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selBtPill}
              onChange={(e) => onChangeBtPill(e.target.value)}
              className="min-h-[34px] rounded-lg border border-[#2f3c4d] bg-[#141a22] px-2 text-xs text-white"
            >
              <option value="">不用破境丹</option>
              {btPills.map((id) => {
                const p = db.pills.find((x) => x.id === id);
                return (
                  <option key={id} value={id}>
                    {p?.name || id} (剩{G.pills[id]})
                  </option>
                );
              })}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-[#cbd5e1] min-h-[34px] px-1">
              <input
                type="checkbox"
                checked={useProtect}
                onChange={(e) => onChangeProtect(e.target.checked)}
                className="accent-[#d4af37] w-4 h-4"
              />
              <span>護道符({G.mats['護道符'] || 0})</span>
            </label>
          </div>
        </div>

        {/* Thumb-friendly primary CTA */}
        <div className="mt-3">
          <GameBtn
            variant="gold"
            size="lg"
            haptic={false}
            className="w-full"
            disabled={G.qi < req || (G.r >= db.realms.length - 1 && G.lv >= 10)}
            onClick={onAttemptBreakthrough}
          >
            衝擊境界瓶頸
          </GameBtn>
        </div>
      </PanelCard>

      <PanelCard title="修士屬性詳情與修行日誌">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs mb-3">
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">暴擊</span>
            <b className="tabular-nums">{(st.crit * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">暴傷</span>
            <b className="tabular-nums">{(st.critDmg * 100).toFixed(0)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">吸血</span>
            <b className="tabular-nums">{(st.lifesteal * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">閃避</span>
            <b className="tabular-nums">{(st.dodge * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">反傷</span>
            <b className="tabular-nums">{(st.reflect * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">破甲</span>
            <b className="tabular-nums">{(st.armorBreak * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">回血</span>
            <b className="tabular-nums">{(st.regen * 100).toFixed(1)}%</b>
          </div>
          <div className="rounded-lg bg-[#0e1319] border border-[#232d3a] px-2.5 py-1.5 flex justify-between">
            <span className="text-[#8b9bb0]">煉丹</span>
            <b className="tabular-nums">+{(st.alchemyBonus * 100).toFixed(1)}%</b>
          </div>
        </div>

        <div className="h-52 sm:h-60 overflow-y-auto scroll-stage rounded-xl border border-[#232d3a] bg-[#0a0d11] p-2.5 text-xs space-y-1.5">
          {logs.length === 0 ? (
            <p className="text-[#64748b] py-4 text-center">靜室無波，且看風雲變幻。</p>
          ) : (
            logs.map((entry) => (
              <p
                key={entry.id}
                className={`border-b border-dashed border-[#1c242e] pb-1 leading-relaxed ${
                  entry.tone === 'gold'
                    ? 'text-[#f3d473]'
                    : entry.tone === 'green'
                      ? 'text-[#4ade80]'
                      : entry.tone === 'red'
                        ? 'text-red-300'
                        : 'text-[#94a3b8]'
                }`}
              >
                <span className="text-[#d4af37] mr-1.5 tabular-nums">[{entry.time}]</span>
                {entry.msg}
              </p>
            ))
          )}
        </div>
      </PanelCard>
    </div>
  );
};
