import React from 'react';
import { Award, X } from 'lucide-react';
import { fmt, getAll1000Ranks, getSectRecruitInfo, MIN_SIEGE_COMMAND_RANK } from '../../game/engine';
import type { GameDB, GameState } from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

interface SectPageProps {
  db: GameDB;
  G: GameState;
  power: number;
  onJoinSect: (sectId: string) => void;
  onPromoteSect: () => void;
  onBetraySect: () => void;
  onAskMentor: (npcId: string, npcName: string, isChief: boolean) => void;
}

export const SectPage: React.FC<SectPageProps> = ({
  db,
  G,
  power,
  onJoinSect,
  onPromoteSect,
  onBetraySect,
  onAskMentor,
}) => {
  const currentSect = db.sects.find((s) => s.id === G.sect);
  const currentRank = db.sectRanks[G.sectRank] || db.sectRanks[0];
  const nextRank = db.sectRanks[G.sectRank + 1];

  const [rosterPage, setRosterPage] = React.useState(0);
  const [showRankModal, setShowRankModal] = React.useState(false);

  const allRanks = React.useMemo(() => getAll1000Ranks(db, G), [db, G]);
  const myRankPos = allRanks.find((r) => r.isPlayer)?.rank || 1001;
  const sectRoster = React.useMemo(() => {
    if (!currentSect) return [];
    const name = currentSect.name;
    return allRanks
      .filter((r) => r.sect === name || r.sect.startsWith(`${name}(`))
      .map((entry, idx) => ({
        ...entry,
        sectPos: idx + 1,
      }));
  }, [allRanks, currentSect]);

  const ROSTER_PAGE_SIZE = 10;
  const totalRosterPages = Math.max(1, Math.ceil(sectRoster.length / ROSTER_PAGE_SIZE));
  const safeRosterPage = Math.min(rosterPage, totalRosterPages - 1);
  const mySectEntry = sectRoster.find((r) => r.isPlayer);
  const pageEntries = sectRoster.slice(
    safeRosterPage * ROSTER_PAGE_SIZE,
    (safeRosterPage + 1) * ROSTER_PAGE_SIZE
  );

  React.useEffect(() => {
    setRosterPage(0);
  }, [G.sect]);

  const mentorUsed = G.stats.mentorDailyUsed || 0;
  const sectOwnedCities = React.useMemo(
    () => (currentSect ? db.cities.filter((c) => G.cityOwner[c.id] === currentSect.id) : []),
    [currentSect, db.cities, G.cityOwner]
  );
  const sectRecruitInfo = React.useMemo(
    () => getSectRecruitInfo(sectOwnedCities),
    [sectOwnedCities]
  );
  const curSectPop = currentSect ? G.sectPop[currentSect.id] || currentSect.pop : 0;
  const curSectRecGain = !currentSect
    ? 0
    : curSectPop >= sectRecruitInfo.popCap
      ? 0
      : curSectPop < sectRecruitInfo.isLowThreshold
        ? sectRecruitInfo.lowGain
        : sectRecruitInfo.normalGain;

  return (
    <PanelCard
      title={
        currentSect ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{currentSect.name}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md border border-[#d4af37]/45 bg-[#241d0c] text-[#f3d473] leading-none">
              {currentRank?.name || '記名弟子'}
            </span>
          </span>
        ) : (
          '未入宗門（江湖散修）'
        )
      }
      subtitle={
        currentSect
          ? `門派貢獻：${fmt(G.contrib)} 點 · 宗門兵員：${fmt(curSectPop)} / ${fmt(sectRecruitInfo.popCap)} 人（${curSectRecGain > 0 ? `+${curSectRecGain}/2時` : '已滿編'}）`
          : '選擇一處仙門拜入，解鎖俸祿、大比與仙城爭霸'
      }
      rightSlot={
        <div className="flex flex-wrap items-center gap-2">
          <GameBtn size="sm" onClick={() => setShowRankModal(true)}>
            <Award className="w-3.5 h-3.5" />
            階級條件
          </GameBtn>
          {currentSect && nextRank && (
            <GameBtn
              size="sm"
              variant="gold"
              disabled={G.r < nextRank.r || G.contrib < nextRank.cost}
              onClick={onPromoteSect}
            >
              {nextRank.guard > 0 ? '晉升考核·' : '晉升'}
              {nextRank.name} ({fmt(nextRank.cost)} 貢獻)
            </GameBtn>
          )}
          {currentSect && (
            <GameBtn size="sm" variant="danger" onClick={onBetraySect}>
              叛離宗門
            </GameBtn>
          )}
        </div>
      }
    >
      {currentSect ? (
        <div className="space-y-3 text-xs text-[#cbd5e1]">
          <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3">
            <div className="text-[#f3d473] font-bold">宗門光環：{currentSect.desc}</div>
            <div className="text-[#8b9bb0] mt-1">
              職位特權：{currentRank?.desc || '每日可接取門派任務'} · 今日任務{' '}
              <span className="text-[#4ade80] font-bold tabular-nums">
                {G.dailyTasksUsed}/{currentRank?.dailyMax || 3} 次
              </span>
            </div>
            <div className="text-[11px] text-[#cbd5e1] mt-1">
              領兵攻城：
              {G.sectRank >= MIN_SIEGE_COMMAND_RANK ? (
                <span className="text-[#4ade80] font-semibold">
                  已解鎖親率大軍出征（個人戰力亦同步強化軍陣）
                </span>
              ) : (
                <span className="text-amber-300">
                  個人戰力已併入宗門軍陣隨本派出征；晉升【{db.sectRanks[MIN_SIEGE_COMMAND_RANK]?.name || '內門執事'}】解鎖親征帶隊
                </span>
              )}
            </div>
            {nextRank && (
              <div className="text-[11px] text-[#94a3b8] mt-1">
                下一階【{nextRank.name}】：需{db.realms[nextRank.r]?.name} · 貢獻 {fmt(nextRank.cost)} 點
                {nextRank.guard > 0 ? (
                  <span className={power >= nextRank.guard ? 'text-[#4ade80]' : 'text-amber-300'}>
                    {' '}
                    · 考核守關戰力 {fmt(nextRank.guard)} 點（需勝出）
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {sectRoster.length > 0 && (
            <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#f3d473]">本派仙榜名錄</span>
                  <span className="ml-2 text-[11px] text-[#8b9bb0] tabular-nums">
                    收錄 {sectRoster.length} 名在榜同門
                    {mySectEntry ? ` · 我方門內第 ${mySectEntry.sectPos} 席（總榜第 ${mySectEntry.rank} 名）` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[#8b9bb0] tabular-nums">今日請教 {mentorUsed}/1</span>
                  {mySectEntry && (
                    <GameBtn
                      size="sm"
                      onClick={() =>
                        setRosterPage(Math.floor((mySectEntry.sectPos - 1) / ROSTER_PAGE_SIZE))
                      }
                    >
                      定位自己
                    </GameBtn>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {pageEntries.map((member) => {
                  const isChief = member.sectPos === 1;
                  const isHigher = !member.isPlayer && member.rank < myRankPos;
                  const titleText = member.sectTitle || '記名弟子';
                  const isHighRank =
                    titleText === '一派掌門' ||
                    titleText === '代理掌門' ||
                    titleText === '太上長老';
                  const isMidRank =
                    titleText === '護法長老' ||
                    titleText === '一峰首座' ||
                    titleText === '真傳弟子';
                  return (
                    <div
                      key={member.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                        member.isPlayer
                          ? 'border-[#d4af37]/70 bg-[#221b0c]'
                          : 'border-[#1f2937] bg-[#121821]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-x-2 gap-y-1 flex-wrap text-xs font-bold text-[#e2e8f0]">
                          <span className="text-[#f3d473] tabular-nums shrink-0">
                            門內第{member.sectPos}席
                          </span>
                          <span className="truncate">{member.name}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 leading-none ${
                              isHighRank
                                ? 'border-[#d4af37]/70 bg-[#2c220b] text-[#f3d473]'
                                : isMidRank
                                  ? 'border-sky-500/50 bg-sky-950/60 text-sky-300'
                                  : 'border-[#334155] bg-[#18212d] text-[#94a3b8]'
                            }`}
                          >
                            {titleText}
                          </span>
                          {isChief && (
                            <span className="text-[10px] text-[#f3d473] shrink-0">[首席]</span>
                          )}
                          {member.isPlayer && (
                            <span className="text-[10px] text-emerald-400 shrink-0">[本尊]</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#8b9bb0] tabular-nums mt-0.5">
                          全榜第 {member.rank} 名 · 戰力 {fmt(member.pow)} 點
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!member.isPlayer && isHigher && (
                          <GameBtn
                            size="sm"
                            disabled={mentorUsed >= 1}
                            onClick={() => onAskMentor(member.id, member.name, false)}
                          >
                            請教
                          </GameBtn>
                        )}
                        {!member.isPlayer && isChief && (
                          <GameBtn
                            size="sm"
                            variant="gold"
                            onClick={() => onAskMentor(member.id, member.name, true)}
                          >
                            爭首席
                          </GameBtn>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalRosterPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1e2632]">
                  <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                    第 {safeRosterPage + 1} / {totalRosterPages} 頁（每頁 {ROSTER_PAGE_SIZE} 位，共 {sectRoster.length} 位）
                  </span>
                  <div className="flex items-center gap-1.5">
                    <GameBtn
                      size="sm"
                      disabled={safeRosterPage <= 0}
                      onClick={() => setRosterPage(0)}
                    >
                      首頁
                    </GameBtn>
                    <GameBtn
                      size="sm"
                      disabled={safeRosterPage <= 0}
                      onClick={() => setRosterPage((p) => Math.max(0, p - 1))}
                    >
                      上一頁
                    </GameBtn>
                    <GameBtn
                      size="sm"
                      disabled={safeRosterPage >= totalRosterPages - 1}
                      onClick={() => setRosterPage((p) => Math.min(totalRosterPages - 1, p + 1))}
                    >
                      下一頁
                    </GameBtn>
                    <GameBtn
                      size="sm"
                      disabled={safeRosterPage >= totalRosterPages - 1}
                      onClick={() => setRosterPage(totalRosterPages - 1)}
                    >
                      末頁
                    </GameBtn>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {db.sects
            .filter((s) => s.r <= G.r)
            .map((sc) => {
              const reqRealm = db.realms[sc.r]?.name || '練氣';
              return (
                <div
                  key={sc.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm sm:text-base font-bold text-[#f3d473] leading-snug">
                        {sc.name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded border border-[#2f3c4d] bg-[#17202b] text-[#94a3b8] shrink-0">
                        {reqRealm}期起
                      </span>
                    </div>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{sc.desc}</p>
                  </div>
                  <GameBtn
                    size="sm"
                    variant="gold"
                    className="w-full"
                    onClick={() => onJoinSect(sc.id)}
                  >
                    拜入此宗
                  </GameBtn>
                </div>
              );
            })}
        </div>
      )}
      {showRankModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
          onClick={() => setShowRankModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[#d4af37]/45 bg-[#121820] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#232d3a] bg-[#161e29]">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#f3d473]">
                  宗門各階級晉升條件與特權
                </h3>
                <p className="text-[11px] text-[#8b9bb0] mt-0.5 tabular-nums">
                  {currentSect
                    ? `當前職位：${currentRank?.name || '記名弟子'} · 境界：${db.realms[G.r]?.name || '練氣'}期 · 貢獻：${fmt(G.contrib)} · 戰力：${fmt(power)}`
                    : `當前境界：${db.realms[G.r]?.name || '練氣'}期 · 戰力：${fmt(power)}（拜入宗門後依序晉升）`}
                </p>
              </div>
              <button
                type="button"
                aria-label="關閉階級條件視窗"
                onClick={() => setShowRankModal(false)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#232d3a] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-3.5 space-y-2">
              {db.sectRanks.map((rk, idx) => {
                const isCurrent = Boolean(currentSect) && idx === G.sectRank;
                const isReached = Boolean(currentSect) && idx < G.sectRank;
                const isNext = Boolean(currentSect) && idx === G.sectRank + 1;
                const realmOk = G.r >= rk.r;
                const contribOk = G.contrib >= rk.cost;
                const guardOk = rk.guard <= 0 || power >= rk.guard;
                const reqRealmName = `${db.realms[rk.r]?.name || '練氣'}期`;

                return (
                  <div
                    key={rk.id || `${rk.name}_${idx}`}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      isCurrent
                        ? 'border-[#d4af37]/75 bg-[#231c0d]'
                        : isNext
                          ? 'border-sky-500/50 bg-[#101c28]'
                          : isReached
                            ? 'border-emerald-700/45 bg-[#0f1a16]'
                            : 'border-[#232d3a] bg-[#0e1319]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-[#8b9bb0] tabular-nums">
                          第 {idx + 1} 階
                        </span>
                        <span className="text-sm font-bold text-[#f3d473]">{rk.name}</span>
                        {idx === MIN_SIEGE_COMMAND_RANK && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-500/50 bg-amber-950/50 text-amber-300 font-semibold">
                            解鎖親征帶隊攻城
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
                          isCurrent
                            ? 'border-[#d4af37]/70 bg-[#32270f] text-[#f3d473]'
                            : isReached
                              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                              : isNext
                                ? 'border-sky-500/50 bg-sky-950/50 text-sky-300'
                                : 'border-[#334155] bg-[#17202b] text-[#94a3b8]'
                        }`}
                      >
                        {isCurrent ? '當前職位' : isReached ? '已達成' : isNext ? '下一階目標' : '未達成'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                      <div className="rounded-lg bg-[#141c27] px-2.5 py-1.5 border border-[#1f2a38]">
                        <span className="text-[#8b9bb0]">境界需求：</span>
                        <span className={realmOk ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                          {reqRealmName}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#141c27] px-2.5 py-1.5 border border-[#1f2a38]">
                        <span className="text-[#8b9bb0]">晉升貢獻：</span>
                        <span
                          className={
                            rk.cost <= 0 || contribOk
                              ? 'text-emerald-400 font-semibold'
                              : 'text-amber-300 font-semibold'
                          }
                        >
                          {rk.cost > 0 ? `${fmt(rk.cost)} 點` : '無需貢獻'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#141c27] px-2.5 py-1.5 border border-[#1f2a38]">
                        <span className="text-[#8b9bb0]">考核守衛：</span>
                        <span className={guardOk ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                          {rk.guard > 0 ? `${fmt(rk.guard)} 戰力` : '無需考核'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#cbd5e1] tabular-nums pt-0.5">
                      <span>每日任務：{rk.dailyMax} 次</span>
                      <span>宗門光環：×{rk.auraMult.toFixed(1)}</span>
                      <span>軍陣帶兵：×{rk.armyMult.toFixed(2)}</span>
                    </div>
                    {rk.desc && (
                      <div className="text-[11px] text-[#94a3b8] leading-relaxed">
                        特權說明：{rk.desc}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </PanelCard>
  );
};
