import React from 'react';
import { fmt, getAll1000Ranks, MIN_SIEGE_COMMAND_RANK } from '../../game/engine';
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
          ? `門派貢獻：${fmt(G.contrib)} 點 · 宗門兵員：${fmt(G.sectPop[currentSect.id] || currentSect.pop)} 人`
          : '選擇一處仙門拜入，解鎖俸祿、大比與仙城爭霸'
      }
      rightSlot={
        currentSect ? (
          <div className="flex flex-wrap items-center gap-2">
            {nextRank && (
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
            <GameBtn size="sm" variant="danger" onClick={onBetraySect}>
              叛離宗門
            </GameBtn>
          </div>
        ) : null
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
    </PanelCard>
  );
};
