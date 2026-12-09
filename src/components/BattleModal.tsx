import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, RotateCcw, Shield, Swords, Volume2, VolumeX } from 'lucide-react';
import { fmt } from '../game/engine';
import type {
  BattleActionEvent,
  BattleArenaTheme,
  BattleCombatant,
  BattleReplayData,
  BattleSpriteKind,
} from '../game/types';
import { isSfxEnabled, playBattleSfx, setSfxEnabled } from '../utils/sfx';
import { GameBtn } from './ui';

interface BattleModalProps {
  battle: BattleReplayData | null;
  onBattleEndReached?: (battle: BattleReplayData) => void;
  onClose: () => void;
}

interface FloatingPopup {
  id: number;
  side: 'player' | 'enemy';
  targetIdx: number;
  text: string;
  tone: 'dmg' | 'crit' | 'dodge' | 'heal' | 'reflect';
}

const ARENA_THEME_STYLE: Record<
  BattleArenaTheme,
  { bg: string; label: string; accent: string }
> = {
  tower: {
    bg: 'from-[#1a1312] via-[#131822] to-[#0b0f15]',
    label: '鎮妖古塔 · 伏魔石階',
    accent: '#f59e0b',
  },
  duel: {
    bg: 'from-[#111927] via-[#121822] to-[#0b0f15]',
    label: '仙道論劍台 · 雲海問道',
    accent: '#60a5fa',
  },
  sect: {
    bg: 'from-[#0f1d1b] via-[#121922] to-[#0b0f15]',
    label: '宗門演武場 · 劍意碑林',
    accent: '#34d399',
  },
  city: {
    bg: 'from-[#211316] via-[#171720] to-[#0b0f15]',
    label: '九州征伐 · 烽火關隘',
    accent: '#f87171',
  },
  wild: {
    bg: 'from-[#101c16] via-[#131922] to-[#0b0f15]',
    label: '九州秘境 · 靈霧古林',
    accent: '#4ade80',
  },
  dungeon: {
    bg: 'from-[#1d1810] via-[#141720] to-[#0b0f15]',
    label: '古修地宮 · 盤龍秘殿',
    accent: '#f3d473',
  },
};

const FighterSvg: React.FC<{
  kind: BattleSpriteKind;
  isDead?: boolean;
  isBoss?: boolean;
}> = ({ kind, isDead, isBoss }) => {
  const stroke = isDead ? '#64748b' : kind === 'player' || kind === 'sect_army' ? '#f3d473' : isBoss ? '#fb7185' : '#cbd5e1';
  const fill = isDead ? 'rgba(71,85,105,0.25)' : kind === 'player' || kind === 'sect_army' ? 'rgba(212,175,55,0.16)' : isBoss ? 'rgba(244,63,94,0.18)' : 'rgba(148,163,184,0.14)';

  if (kind === 'sect_army' || kind === 'garrison') {
    const flagColor = kind === 'sect_army' ? '#f3d473' : '#fb7185';
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-14 sm:h-14 shrink-0" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill={fill} stroke={stroke} strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M19 52 V14 M19 14 L47 22 L19 32" fill={fill} stroke={flagColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M31 50 L36 32 L41 50 M42 50 L47 34 L52 50" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  if (kind === 'beast' || kind === 'boss') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-14 sm:h-14 shrink-0" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill={fill} stroke={stroke} strokeWidth="1.6" />
        <path d="M18 24 L13 12 L24 20 M46 24 L51 12 L40 20" stroke={stroke} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M20 44 C20 26, 44 26, 44 44 L38 50 L26 50 Z" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx="26" cy="34" r="2.2" fill={isDead ? '#64748b' : '#f43f5e'} />
        <circle cx="38" cy="34" r="2.2" fill={isDead ? '#64748b' : '#f43f5e'} />
        {isBoss && <path d="M24 17 L32 10 L40 17" stroke="#f3d473" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      </svg>
    );
  }

  if (kind === 'guard') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-14 sm:h-14 shrink-0" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill={fill} stroke={stroke} strokeWidth="1.5" />
        <path d="M32 15 L48 22 V35 C48 44 39 50 32 53 C25 50 16 44 16 35 V22 Z" fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M26 32 H38 M32 24 V42" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // player or npc cultivator with flying sword
  const isPlayer = kind === 'player';
  return (
    <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" aria-hidden="true">
      <circle cx="32" cy="34" r="24" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <circle cx="32" cy="21" r="6.5" fill={fill} stroke={stroke} strokeWidth="2" />
      <path d="M20 50 C20 35, 44 35, 44 50" fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
      <path
        d={isPlayer ? 'M43 44 L56 15 M46 34 L54 37' : 'M21 44 L8 15 M18 34 L10 37'}
        stroke={isPlayer ? '#f3d473' : '#94a3b8'}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const BattleModal: React.FC<BattleModalProps> = ({
  battle,
  onBattleEndReached,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [speed, setSpeed] = useState<1 | 2 | 3>(1);
  const [sfxOn, setSfxOn] = useState<boolean>(() => isSfxEnabled());
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [slashStamp, setSlashStamp] = useState<number>(0);

  const popupIdRef = useRef(1);
  const endNotifiedRef = useRef<string | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset playback whenever a new battle opens
  useEffect(() => {
    if (!battle) return;
    setStepIdx(-1);
    setPopups([]);
    setSlashStamp(0);
    endNotifiedRef.current = null;
  }, [battle?.id]);

  const totalEvents = battle?.events.length || 0;
  const isFinished = Boolean(battle && stepIdx >= totalEvents - 1);

  // Advance combat events one by one
  useEffect(() => {
    if (!battle || isFinished) return;
    const baseDelay = stepIdx === -1 ? 260 : speed === 3 ? 210 : speed === 2 ? 360 : 580;
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(totalEvents - 1, prev + 1));
    }, baseDelay);
    return () => window.clearTimeout(timer);
  }, [battle, isFinished, speed, stepIdx, totalEvents]);

  const currentEvent: BattleActionEvent | null =
    battle && stepIdx >= 0 && stepIdx < battle.events.length ? battle.events[stepIdx] : null;

  // Trigger floating numbers, SFX, and log auto-scroll per step
  useEffect(() => {
    if (!battle || stepIdx < 0 || !currentEvent) return;

    setSlashStamp(Date.now());

    const added: FloatingPopup[] = [];
    if (currentEvent.isDodged) {
      added.push({
        id: popupIdRef.current++,
        side: currentEvent.targetSide,
        targetIdx: currentEvent.targetIndex,
        text: '閃避',
        tone: 'dodge',
      });
      playBattleSfx('dodge');
    } else {
      added.push({
        id: popupIdRef.current++,
        side: currentEvent.targetSide,
        targetIdx: currentEvent.targetIndex,
        text: `${currentEvent.isCrit ? '暴擊 ' : ''}-${fmt(currentEvent.dmg)}`,
        tone: currentEvent.isCrit ? 'crit' : 'dmg',
      });
      if (currentEvent.actorSide === 'player') {
        playBattleSfx(currentEvent.isCrit ? 'crit' : 'hit');
      } else {
        playBattleSfx('enemyHit');
      }
    }

    if (currentEvent.heal > 0) {
      added.push({
        id: popupIdRef.current++,
        side: 'player',
        targetIdx: 0,
        text: `+${fmt(currentEvent.heal)}`,
        tone: 'heal',
      });
    }

    if (currentEvent.reflectDmg > 0) {
      added.push({
        id: popupIdRef.current++,
        side: 'enemy',
        targetIdx: currentEvent.actorIndex,
        text: `反傷 -${fmt(currentEvent.reflectDmg)}`,
        tone: 'reflect',
      });
    }

    setPopups((prev) => [...prev.slice(-6), ...added]);

    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }

    const cleanup = window.setTimeout(() => {
      const ids = new Set(added.map((a) => a.id));
      setPopups((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 900);

    return () => window.clearTimeout(cleanup);
  }, [battle, currentEvent, stepIdx]);

  // Notify end reached once
  useEffect(() => {
    if (!battle || !isFinished) return;
    if (endNotifiedRef.current === battle.id) return;
    endNotifiedRef.current = battle.id;
    playBattleSfx(battle.win ? 'win' : 'lose');
    onBattleEndReached?.(battle);
  }, [battle, isFinished, onBattleEndReached]);

  const { playerHp, enemyHps, visibleLogs, activeRound } = useMemo(() => {
    if (!battle) {
      return { playerHp: 0, enemyHps: [] as number[], visibleLogs: [] as BattleActionEvent[], activeRound: 1 };
    }
    if (stepIdx < 0 || battle.events.length === 0) {
      return {
        playerHp: battle.player.maxHp,
        enemyHps: battle.enemies.map((e) => e.maxHp),
        visibleLogs: [] as BattleActionEvent[],
        activeRound: 1,
      };
    }
    const clampedIdx = Math.min(stepIdx, battle.events.length - 1);
    const ev = battle.events[clampedIdx];
    return {
      playerHp: ev.playerHpAfter,
      enemyHps: ev.enemyHpsAfter,
      visibleLogs: battle.events.slice(0, clampedIdx + 1),
      activeRound: ev.round,
    };
  }, [battle, stepIdx]);

  if (!battle) return null;

  const theme = ARENA_THEME_STYLE[battle.arenaTheme] || ARENA_THEME_STYLE.duel;
  const playerHpPct = Math.max(0, Math.min(100, Math.round((playerHp / Math.max(1, battle.player.maxHp)) * 100)));
  const playerLunge = currentEvent?.actorSide === 'player';
  const playerHit =
    currentEvent?.targetSide === 'player' && !currentEvent.isDodged && currentEvent.dmg > 0;

  const handleSkip = () => {
    setStepIdx(Math.max(0, totalEvents - 1));
  };

  const handleReplay = () => {
    endNotifiedRef.current = null;
    setPopups([]);
    setStepIdx(-1);
  };

  const renderHpStatusLabel = (hp: number, maxHp: number) => {
    if (hp <= 0) return '已擊潰';
    if (hp / Math.max(1, maxHp) <= 0.25) return '瀕危';
    return '激戰中';
  };

  const renderPopupOverlay = (side: 'player' | 'enemy', idx: number) => {
    const items = popups.filter((p) => p.side === side && p.targetIdx === idx);
    if (items.length === 0) return null;
    return (
      <div className="pointer-events-none absolute inset-x-0 top-1 z-30 flex flex-col items-center">
        {items.map((p, i) => (
          <div
            key={p.id}
            style={{ top: `${i * 18}px` }}
            className={`anim-float-num absolute left-1/2 whitespace-nowrap font-bold tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
              p.tone === 'crit'
                ? 'text-sm sm:text-base text-[#f3d473]'
                : p.tone === 'heal'
                  ? 'text-xs sm:text-sm text-emerald-400'
                  : p.tone === 'dodge'
                    ? 'text-xs sm:text-sm text-sky-300'
                    : p.tone === 'reflect'
                      ? 'text-xs text-amber-300'
                      : 'text-xs sm:text-sm text-rose-400'
            }`}
          >
            {p.text}
          </div>
        ))}
      </div>
    );
  };

  const renderEnemyCard = (enemy: BattleCombatant, idx: number, compact: boolean) => {
    const hp = enemyHps[idx] ?? enemy.maxHp;
    const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, enemy.maxHp)) * 100)));
    const isDead = hp <= 0;
    const isAttacking = currentEvent?.actorSide === 'enemy' && currentEvent.actorIndex === idx;
    const isHit = currentEvent?.targetSide === 'enemy' && currentEvent.targetIndex === idx && !currentEvent.isDodged;

    return (
      <div
        key={`${enemy.id}-${stepIdx}-${isAttacking ? 'a' : ''}${isHit ? 'h' : ''}`}
        className={`relative rounded-xl border p-2 sm:p-2.5 transition-opacity ${
          isDead
            ? 'border-[#252f3d] bg-[#0b1017]/60 opacity-45'
            : enemy.isBoss
              ? 'border-rose-500/50 bg-[#181118]/90'
              : 'border-[#2d394a] bg-[#101722]/90'
        } ${isAttacking ? 'anim-lunge-left ring-1 ring-rose-400/70' : ''} ${
          isHit ? 'anim-hit-shake ring-1 ring-[#f3d473]/70' : ''
        }`}
      >
        {renderPopupOverlay('enemy', idx)}

        <div className="flex items-center gap-2">
          <FighterSvg kind={enemy.spriteKind} isDead={isDead} isBoss={enemy.isBoss} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs sm:text-sm font-bold text-[#e2e8f0] truncate">
                {enemy.name}
              </span>
              <span
                className={`text-[10px] font-semibold shrink-0 ${
                  isDead ? 'text-[#64748b]' : enemy.isBoss ? 'text-rose-400' : 'text-[#94a3b8]'
                }`}
              >
                {renderEnemyCardStatus(isDead, enemy, compact)}
              </span>
            </div>

            <div className="text-[10px] text-[#8b9bb0] tabular-nums mt-0.5">
              戰力 {fmt(enemy.power)}
              {enemy.title ? ` · ${enemy.title}` : ''}
            </div>

            <div className="mt-1.5">
              <div className="flex items-center justify-between text-[10px] tabular-nums text-[#cbd5e1] mb-0.5">
                <span>氣血</span>
                <span>
                  {fmt(hp)} / {fmt(enemy.maxHp)} · {renderHpStatusLabel(hp, enemy.maxHp)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#090d13] border border-[#243040]">
                <div
                  className={`h-full transition-all duration-300 ${
                    isDead ? 'bg-slate-600' : enemy.isBoss ? 'bg-gradient-to-r from-rose-600 to-amber-500' : 'bg-gradient-to-r from-rose-600 to-rose-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-black/85 p-2 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={battle.title}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border border-[#d4af37]/60 bg-[#0f141c] shadow-2xl">
        {/* 頂部控制列 */}
        <div className="flex items-center justify-between gap-2 border-b border-[#222c3a] bg-[#141b25] px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#f3d473] shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-[#f3d473] truncate">
                {battle.title}
              </h2>
            </div>
            <div className="text-[11px] text-[#8b9bb0] tabular-nums truncate">
              {theme.label} · {battle.subtitle} · 第 {activeRound}/{battle.rounds} 回合
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center rounded-lg border border-[#283446] bg-[#0b1017] p-0.5">
              {([1, 2, 3] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    speed === spd
                      ? 'bg-[#d4af37] text-[#101318]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !sfxOn;
                setSfxOn(next);
                setSfxEnabled(next);
              }}
              className="p-1.5 rounded-lg border border-[#283446] bg-[#0b1017] text-[#cbd5e1] hover:text-white shrink-0"
              aria-label={sfxOn ? '關閉戰鬥音效' : '開啟戰鬥音效'}
              title={sfxOn ? '戰鬥音效已開啟' : '戰鬥音效已靜音'}
            >
              {sfxOn ? <Volume2 className="w-4 h-4 text-[#f3d473]" /> : <VolumeX className="w-4 h-4 text-[#64748b]" />}
            </button>

            {!isFinished && (
              <GameBtn size="sm" onClick={handleSkip}>
                <FastForward className="w-3.5 h-3.5 mr-1" />
                跳過
              </GameBtn>
            )}
          </div>
        </div>

        {/* 主戰場視窗 */}
        <div className={`relative overflow-hidden bg-gradient-to-b ${theme.bg} px-3 py-3 sm:px-4 sm:py-4 border-b border-[#202936]`}>
          {/* 水墨山嵐背景裝飾 */}
          <svg
            viewBox="0 0 800 220"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
            aria-hidden="true"
          >
            <path d="M0 190 Q140 120 290 165 T580 135 T800 175 L800 220 L0 220 Z" fill={theme.accent} opacity="0.22" />
            <path d="M0 205 Q210 155 410 185 T800 160 L800 220 L0 220 Z" fill="#090d14" opacity="0.7" />
          </svg>

          {/* 雙方交鋒佈局 */}
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-3">
            {/* 我方角色 / 宗門大軍 */}
            <div
              key={`player-${stepIdx}-${playerLunge ? 'l' : ''}${playerHit ? 'h' : ''}`}
              className={`relative rounded-xl border border-[#d4af37]/50 bg-[#101823]/92 p-2.5 sm:p-3 ${
                playerLunge ? 'anim-lunge-right ring-1 ring-[#f3d473]/80' : ''
              } ${playerHit ? 'anim-hit-shake ring-1 ring-rose-500/80' : ''}`}
            >
              {renderPopupOverlay('player', 0)}

              <div className="flex items-center gap-2.5">
                <FighterSvg kind={battle.player.spriteKind} isDead={playerHp <= 0} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs sm:text-sm font-bold text-[#f3d473] truncate">
                      {battle.player.name}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-400 shrink-0">
                      我方
                    </span>
                  </div>

                  <div className="text-[10px] text-[#94a3b8] tabular-nums mt-0.5 truncate">
                    戰力 {fmt(battle.player.power)}
                    {battle.activeSkillName ? ` · 絕學《${battle.activeSkillName}》` : ''}
                    {battle.petName ? ` · 靈寵 ${battle.petName}` : ''}
                  </div>

                  <div className="mt-1.5">
                    <div className="flex items-center justify-between text-[10px] tabular-nums text-[#cbd5e1] mb-0.5">
                      <span>氣血</span>
                      <span>
                        {fmt(playerHp)} / {fmt(battle.player.maxHp)} · {renderHpStatusLabel(playerHp, battle.player.maxHp)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#090d13] border border-[#243040]">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-300"
                        style={{ width: `${playerHpPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 中央交鋒斬擊區 */}
            <div className="flex md:flex-col items-center justify-center gap-1.5 py-0.5 min-h-[38px] md:w-28">
              {currentEvent && !isFinished ? (
                <div
                  key={slashStamp}
                  className="flex md:flex-col items-center justify-center gap-1 text-center"
                >
                  <svg
                    viewBox="0 0 48 48"
                    className="anim-slash-sweep w-8 h-8 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d={
                        currentEvent.actorSide === 'player'
                          ? 'M8 38 Q24 20 40 10'
                          : 'M40 38 Q24 20 8 10'
                      }
                      stroke={
                        currentEvent.isDodged
                          ? '#38bdf8'
                          : currentEvent.isCrit
                            ? '#f3d473'
                            : currentEvent.actorSide === 'player'
                              ? '#60a5fa'
                              : '#fb7185'
                      }
                      strokeWidth="4"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap ${
                      currentEvent.isCrit
                        ? 'text-[#f3d473]'
                        : currentEvent.actorSide === 'player'
                          ? 'text-[#60a5fa]'
                          : 'text-rose-300'
                    }`}
                  >
                    {currentEvent.skillName}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-xs font-bold text-[#8b9bb0]">
                  <Shield className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>{isFinished ? (battle.win ? '勝負已分' : '力竭退場') : '對陣就位'}</span>
                </div>
              )}
            </div>

            {/* 敵方陣容（支援 1~3 敵手） */}
            <div className="space-y-1.5">
              {battle.enemies.map((enemy, idx) =>
                renderEnemyCard(enemy, idx, battle.enemies.length > 1)
              )}
            </div>
          </div>
        </div>

        {/* 即時戰況捲軸 */}
        <div
          ref={logContainerRef}
          className="flex-1 min-h-[96px] max-h-[160px] overflow-y-auto bg-[#0b1016] px-3 py-2 space-y-1 text-xs"
        >
          {visibleLogs.length === 0 ? (
            <div className="text-[#64748b] py-3 text-center">
              靈氣湧動，雙方蓄勢待發...
            </div>
          ) : (
            visibleLogs.map((ev, i) => (
              <div
                key={i}
                className={`leading-relaxed tabular-nums ${
                  ev.isCrit
                    ? 'text-[#f3d473] font-semibold'
                    : ev.actorSide === 'player'
                      ? 'text-[#cbd5e1]'
                      : ev.isDodged
                        ? 'text-sky-300'
                        : 'text-rose-300'
                }`}
              >
                {ev.logText}
              </div>
            ))
          )}
        </div>

        {/* 戰果結算區 */}
        {isFinished ? (
          <div className="border-t border-[#263140] bg-[#131a24] px-3.5 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div
                  className={`text-sm sm:text-base font-bold ${
                    battle.win ? 'text-[#f3d473]' : 'text-rose-400'
                  }`}
                >
                  {battle.outcomeTitle}
                </div>
                <p className="text-xs text-[#cbd5e1] mt-0.5 leading-relaxed">
                  {battle.outcomeSummary}
                </p>
              </div>
              <span className="text-[11px] text-[#8b9bb0] tabular-nums shrink-0">
                歷時 {battle.rounds} 回合
              </span>
            </div>

            {battle.rewards.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {battle.rewards.map((rw, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#243040] bg-[#0c1118] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-[#94a3b8] truncate">{rw.label}</span>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        rw.tone === 'red'
                          ? 'text-rose-400'
                          : rw.tone === 'green'
                            ? 'text-emerald-400'
                            : rw.tone === 'blue'
                              ? 'text-[#60a5fa]'
                              : rw.tone === 'neutral'
                                ? 'text-[#cbd5e1]'
                                : 'text-[#f3d473]'
                      }`}
                    >
                      {rw.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <GameBtn size="md" onClick={handleReplay} className="shrink-0">
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                重播
              </GameBtn>
              <GameBtn
                variant={battle.win ? 'gold' : 'default'}
                size="md"
                className="flex-1"
                onClick={onClose}
              >
                {battle.win ? '收下戰果' : '重整旗鼓'}
              </GameBtn>
            </div>
          </div>
        ) : (
          <div className="border-t border-[#1e2734] bg-[#121821] px-3.5 py-2 flex items-center justify-between text-[11px] text-[#8b9bb0]">
            <span>雙方針鋒相對中，可隨時調整倍速或跳過結算</span>
            <span className="tabular-nums">
              {Math.max(0, stepIdx + 1)} / {Math.max(1, totalEvents)} 招
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

function renderEnemyCardStatus(isDead: boolean, enemy: BattleCombatant, compact: boolean): string {
  if (isDead) return '已敗退';
  if (enemy.isBoss) return '首領';
  return compact ? '助陣' : '對手';
}
