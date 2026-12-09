import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Dices,
  Lock,
  LockOpen,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { GameDB, OriginConfig, RootConfig } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { GameBtn } from './ui';

interface StartModalProps {
  db: GameDB;
  onConfirm: (playerName: string, root: RootConfig, origin: OriginConfig) => void;
}

const RANDOM_DAO_NAMES = [
  '韓立',
  '顧長生',
  '陸青山',
  '沈墨塵',
  '林清玄',
  '蘇婉清',
  '葉知秋',
  '楚雲飛',
  '白芷若',
  '謝無塵',
  '江夜寒',
  '溫如玉',
];

interface StoryChoice {
  label: string;
  scores: Record<string, number>;
}

interface StoryQuestion {
  chapter: string;
  title: string;
  story: string;
  choices: StoryChoice[];
}

const ORIGIN_QUIZ: StoryQuestion[] = [
  {
    chapter: '第一幕 · 歲暮風雪',
    title: '除夕夜的破廟孤燈',
    story:
      '大雪封山之夜，你衣衫單薄蜷縮在城外破廟簷下避寒。忽見巷口行人遺落一只沉甸甸的錦囊，而廟門外草叢裡也傳來幾聲微弱幼獸嗚咽，同時寒風刺骨令人幾乎凍僵……',
    choices: [
      {
        label: '拾起錦囊守候失主，順道察看世態人情與商旅往來',
        scores: { orig_05: 3, orig_07: 3, orig_08: 1 },
      },
      {
        label: '抱起雪中凍傷的幼獸生火取暖，採些枯草替牠敷傷',
        scores: { orig_09: 3, orig_02: 3, orig_06: 1 },
      },
      {
        label: '不理外物，咬緊牙關抱膝調息，在苦寒中磨礪心志',
        scores: { orig_01: 3, orig_04: 3, orig_11: 2, orig_03: 1, orig_12: 1 },
      },
    ],
  },
  {
    chapter: '第二幕 · 深山奇遇',
    title: '絕壁石縫的千年靈草',
    story:
      '開春時分你獨自入山採薪，在懸崖石縫間瞥見一株散發清香的異草。可崖畔石台上正盤踞著一頭雙目赤紅的斑斕猛虎，殺氣森然。此刻你會如何抉擇？',
    choices: [
      {
        label: '觀察山風與地勢，借岩壁騰挪繞至側翼搶手奪草',
        scores: { orig_06: 3, orig_03: 3, orig_12: 3 },
      },
      {
        label: '不與猛獸爭鋒，合十退後靜觀林間草木生息與禪意',
        scores: { orig_11: 3, orig_04: 3, orig_08: 2, orig_07: 1 },
      },
      {
        label: '就地取材製出驅獸火石藥粉，穩妥引開猛虎後採下靈草',
        scores: { orig_02: 3, orig_10: 3, orig_05: 2 },
      },
    ],
  },
  {
    chapter: '第三幕 · 紅塵煙火',
    title: '青石長街的百態眾生',
    story:
      '下山來到熱鬧小鎮，街頭一側鐵匠鋪火星四濺、叮噹作響；另一側百花巷茶館正有人說書彈琴、花香滿街；暗巷角落卻有幾道陰鷙目光正在窺伺。你的腳步會停在何處？',
    choices: [
      {
        label: '駐足鐵匠鋪旁看千錘百鍊淬火成鋼，並打聽名劍行情',
        scores: { orig_10: 3, orig_03: 3, orig_05: 2, orig_11: 1 },
      },
      {
        label: '倚在百花巷茶棚旁聽江湖逸事、賞花品茗，體會紅塵情緣',
        scores: { orig_08: 3, orig_07: 3, orig_04: 3 },
      },
      {
        label: '收斂氣息避入暗影冷眼觀察局勢，隨時做好先發制人的準備',
        scores: { orig_12: 3, orig_01: 3, orig_06: 2, orig_09: 1 },
      },
    ],
  },
  {
    chapter: '第四幕 · 問道本心',
    title: '雲端接引使的一句拷問',
    story:
      '夜半夢迴仙山，一位白髮老者踏霧而來，望著你的雙眼緩緩發問：「長生之路骨枯血冷，萬般法門皆可成道。你最想憑藉什麼在修真界安身立命？」',
    choices: [
      {
        label: '憑手中利刃與不屈意志，哪怕逆天改命也絕不退縮半步',
        scores: { orig_01: 4, orig_03: 4, orig_12: 4 },
      },
      {
        label: '憑丹火煉器與生財之道，以百工技藝與豐厚底蘊築起大道',
        scores: { orig_02: 4, orig_05: 4, orig_10: 4 },
      },
      {
        label: '憑清心靜守與通達人情，於平淡歲月和宗門古剎中悟出真我',
        scores: { orig_11: 4, orig_07: 4, orig_04: 3 },
      },
      {
        label: '憑山野靈性與重情重義，與靈獸、摯友及紅顏並肩看盡仙途',
        scores: { orig_08: 4, orig_09: 4, orig_06: 4 },
      },
    ],
  },
];

const ORIGIN_POEMS: Record<string, string> = {
  orig_01: '風霜淬骨而不折，萬劫當前亦守靈台一點清明。',
  orig_02: '心細如髮、識盡百草，一爐丹火足以濟世長生。',
  orig_03: '劍骨雖落魄而不墜青雲志，一劍在手可斬萬敵。',
  orig_04: '無為清靜、吐納如常，於晨鐘暮鼓間靜待花開。',
  orig_05: '財侶法地以財為先，胸藏千壑自有萬寶聚來。',
  orig_06: '身輕如風、熟諳山川險阻，萬獸林中亦來去自如。',
  orig_07: '閱盡紅塵千帆過，一言一行皆成宗門人脈根基。',
  orig_08: '惜花知音、情深義重，紅塵仙途總有良緣相伴。',
  orig_09: '萬物有靈皆可親近，御獸同行戰陣無往不利。',
  orig_10: '千錘百鍊方成神兵，爐火之間自有不滅匠心。',
  orig_11: '一念慈悲亦一念金剛，任憑風浪起而磐石不動。',
  orig_12: '於絕境泥淖中破土而出，越是險戰越見鋒芒。',
};

function rollWeightedExcluding(roots: RootConfig[], excludedIds: Set<string>): RootConfig {
  const pool = roots.filter((r) => !excludedIds.has(r.id));
  const candidates = pool.length > 0 ? pool : roots;
  const totalW = candidates.reduce((a, b) => a + b.w, 0);
  let rnd = Math.random() * totalW;
  for (const rt of candidates) {
    rnd -= rt.w;
    if (rnd <= 0) return rt;
  }
  return candidates[0];
}

function rollThreeDistinctRoots(
  roots: RootConfig[],
  currentSlots: RootConfig[],
  lockedIdx: number | null
): RootConfig[] {
  const usedIds = new Set<string>();
  const next: Array<RootConfig | null> = [null, null, null];

  if (lockedIdx !== null && currentSlots[lockedIdx]) {
    next[lockedIdx] = currentSlots[lockedIdx];
    usedIds.add(currentSlots[lockedIdx].id);
  }

  for (let i = 0; i < 3; i++) {
    if (next[i]) continue;
    const picked = rollWeightedExcluding(roots, usedIds);
    next[i] = picked;
    usedIds.add(picked.id);
  }

  return next as RootConfig[];
}

function getRootBadge(w: number): { label: string; cls: string } {
  if (w <= 0.2) {
    return {
      label: '萬古神品',
      cls: 'border-amber-300/80 bg-gradient-to-r from-[#3a2507] to-[#231233] text-amber-200',
    };
  }
  if (w <= 0.5) {
    return {
      label: '傳說變異',
      cls: 'border-fuchsia-500/60 bg-fuchsia-950/70 text-fuchsia-200',
    };
  }
  if (w <= 2) {
    return {
      label: '極品天靈根',
      cls: 'border-[#d4af37]/70 bg-[#2e240e] text-[#f3d473]',
    };
  }
  if (w <= 4) {
    return {
      label: '中品真靈根',
      cls: 'border-sky-500/50 bg-sky-950/60 text-sky-200',
    };
  }
  if (w <= 6) {
    return {
      label: '下品靈根',
      cls: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200',
    };
  }
  return {
    label: '偽/四系靈根',
    cls: 'border-[#334155] bg-[#1e293b] text-[#94a3b8]',
  };
}

export const StartModal: React.FC<StartModalProps> = ({ db, onConfirm }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: 命名
  const [playerName, setPlayerName] = useState<string>('');
  const [nameError, setNameError] = useState<string>('');

  // Step 2: 靈根 3選1（不可重複）+ 至多上鎖 1 個 + 至多重測 3 次
  const [rootSlots, setRootSlots] = useState<RootConfig[]>([]);
  const [selectedRootIdx, setSelectedRootIdx] = useState<number>(0);
  const [lockedIdx, setLockedIdx] = useState<number | null>(null);
  const [rerollsLeft, setRerollsLeft] = useState<number>(3);

  // Step 3: 出身心理測驗
  const [quizIdx, setQuizIdx] = useState<number>(0);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);

  useEffect(() => {
    if (db.roots.length > 0 && rootSlots.length === 0) {
      setRootSlots(rollThreeDistinctRoots(db.roots, [], null));
    }
  }, [db.roots, rootSlots.length]);

  const handleRandomName = () => {
    const others = RANDOM_DAO_NAMES.filter((n) => n !== playerName.trim());
    const pick = others[Math.floor(Math.random() * others.length)] || RANDOM_DAO_NAMES[0];
    setPlayerName(pick);
    setNameError('');
  };

  const handleConfirmName = () => {
    const clean = playerName.trim();
    if (!clean) {
      setNameError('請先賜下您的道號或姓名');
      triggerHaptic('danger');
      return;
    }
    setPlayerName(clean);
    setNameError('');
    setStep(2);
  };

  const handleToggleLock = (idx: number) => {
    setLockedIdx((prev) => (prev === idx ? null : idx));
  };

  const handleRerollRoots = () => {
    if (rerollsLeft <= 0 || db.roots.length === 0) return;
    setRootSlots((prev) => rollThreeDistinctRoots(db.roots, prev, lockedIdx));
    setRerollsLeft((n) => Math.max(0, n - 1));
    triggerHaptic('success');
  };

  const chosenRoot = rootSlots[selectedRootIdx] || rootSlots[0] || db.roots[0];

  const handlePickStoryChoice = (choiceIdx: number) => {
    const nextAnswers = [...quizAnswers.slice(0, quizIdx), choiceIdx];
    setQuizAnswers(nextAnswers);
    if (quizIdx < ORIGIN_QUIZ.length - 1) {
      setQuizIdx(quizIdx + 1);
    } else {
      setQuizIdx(ORIGIN_QUIZ.length);
      triggerHaptic('success');
    }
  };

  const matchedOrigin = useMemo(() => {
    if (quizAnswers.length < ORIGIN_QUIZ.length) return db.origins[0];
    const scoreMap: Record<string, number> = {};
    db.origins.forEach((o) => {
      scoreMap[o.id] = 0;
    });
    ORIGIN_QUIZ.forEach((q, qIdx) => {
      const ch = q.choices[quizAnswers[qIdx]];
      if (!ch) return;
      Object.entries(ch.scores).forEach(([oid, pts]) => {
        scoreMap[oid] = (scoreMap[oid] || 0) + pts;
      });
    });
    let best = db.origins[0];
    let bestScore = -Infinity;
    for (const o of db.origins) {
      const sc = scoreMap[o.id] || 0;
      if (sc > bestScore) {
        bestScore = sc;
        best = o;
      }
    }
    return best;
  }, [db.origins, quizAnswers]);

  const quizCompleted = quizIdx >= ORIGIN_QUIZ.length && quizAnswers.length >= ORIGIN_QUIZ.length;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-4 sm:p-5 shadow-2xl">
        {/* Step Progress Header */}
        <div className="shrink-0 border-b border-[#25303e] pb-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#f3d473] tracking-wider">修仙錄 · 踏入仙途</h2>
            <span className="text-[11px] font-bold text-[#94a3b8] tabular-nums">
              步驟 {step} / 3
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] font-bold">
            {[
              { n: 1, title: '1. 賜名立道' },
              { n: 2, title: '2. 靈根感應' },
              { n: 3, title: '3. 塵緣問心' },
            ].map((s) => (
              <div
                key={s.n}
                className={`rounded-lg px-2 py-1.5 text-center border transition-colors ${
                  step === s.n
                    ? 'border-[#d4af37] bg-[#2a2210] text-[#f3d473]'
                    : step > s.n
                      ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                      : 'border-[#25303e] bg-[#0e1319] text-[#64748b]'
                }`}
              >
                {s.title}
              </div>
            ))}
          </div>
        </div>

        {/* STEP 1: 命名 */}
        {step === 1 && (
          <div className="flex flex-1 flex-col justify-between gap-4 pt-4 overflow-y-auto">
            <div className="space-y-3">
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3.5 text-xs text-[#cbd5e1] leading-relaxed">
                「凡欲問鼎長生者，必先立名號於天地之間。」
                <br />
                請輸入您的修仙名號或姓名，日後名登仙榜、威震九州皆以此為號。
              </div>

              <div>
                <label
                  htmlFor="player-name-input"
                  className="block text-xs font-bold text-[#f3d473] mb-1.5"
                >
                  道友名號（最多 12 字）
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={12}
                    value={playerName}
                    onChange={(e) => {
                      setPlayerName(e.target.value);
                      if (nameError) setNameError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmName();
                    }}
                    placeholder="例如：韓立、青雲子..."
                    className="min-h-[44px] flex-1 rounded-xl border border-[#2f3c4d] bg-[#0b0f15] px-3 text-sm text-white placeholder-[#475569] focus:border-[#d4af37] focus:outline-none"
                  />
                  <GameBtn size="md" onClick={handleRandomName} aria-label="隨機道號">
                    <Dices className="w-4 h-4 text-[#f3d473]" />
                    <span>隨機</span>
                  </GameBtn>
                </div>
                {nameError && <p className="mt-1.5 text-xs text-rose-400">{nameError}</p>}
              </div>
            </div>

            <div className="pt-3 border-t border-[#25303e] shrink-0">
              <GameBtn
                variant="gold"
                size="lg"
                className="w-full"
                onClick={handleConfirmName}
              >
                <span>立定名號 · 前往測靈根</span>
                <ArrowRight className="w-4 h-4" />
              </GameBtn>
            </div>
          </div>
        )}

        {/* STEP 2: 靈根 3選1（至多重測 3 次、至多鎖定 1 個） */}
        {step === 2 && (
          <div className="flex flex-1 min-h-0 flex-col pt-3">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="text-xs text-[#94a3b8]">
                道友 <b className="text-[#f3d473]">{playerName}</b>，請從以下三道感應靈根中擇一（可上鎖 1 個防刷掉）
              </div>
              <GameBtn
                size="sm"
                variant={rerollsLeft > 0 ? 'default' : 'ghost'}
                disabled={rerollsLeft <= 0}
                onClick={handleRerollRoots}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {rerollsLeft > 0 ? `重測靈根 (${rerollsLeft}/3)` : '重測已用盡'}
              </GameBtn>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scroll-stage space-y-2 pr-0.5">
              {rootSlots.map((rt, idx) => {
                const isSelected = selectedRootIdx === idx;
                const isLocked = lockedIdx === idx;
                const badge = getRootBadge(rt.w);

                return (
                  <div
                    key={`${idx}-${rt.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      triggerHaptic('tap');
                      setSelectedRootIdx(idx);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRootIdx(idx);
                      }
                    }}
                    className={`rounded-xl border p-3 transition-all active:scale-[0.99] cursor-pointer ${
                      isSelected
                        ? 'border-[#d4af37] bg-[#2a2210]/70 shadow-sm'
                        : 'border-[#25303e] bg-[#0e1319] hover:border-[#3c4d63]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <strong className="text-sm sm:text-base text-[#f3d473]">
                            {rt.name}
                          </strong>
                          {isSelected && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#4ade80]">
                              <Check className="w-3 h-3" /> 已擇定
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-[#cbd5e1] leading-relaxed">{rt.desc}</p>
                      </div>

                      <GameBtn
                        size="sm"
                        variant={isLocked ? 'gold' : 'default'}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleLock(idx);
                        }}
                        aria-label={isLocked ? '解除鎖定' : '鎖定此靈根'}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>已鎖定</span>
                          </>
                        ) : (
                          <>
                            <LockOpen className="w-3.5 h-3.5" />
                            <span>鎖定</span>
                          </>
                        )}
                      </GameBtn>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 pt-3 border-t border-[#25303e] flex items-center gap-2 shrink-0">
              <GameBtn size="lg" onClick={() => setStep(1)}>
                <ArrowLeft className="w-4 h-4" />
                改名
              </GameBtn>
              <GameBtn
                variant="gold"
                size="lg"
                className="flex-1"
                disabled={!chosenRoot}
                onClick={() => setStep(3)}
              >
                <span>確定靈根 · 塵緣問心</span>
                <ArrowRight className="w-4 h-4" />
              </GameBtn>
            </div>
          </div>
        )}

        {/* STEP 3: 出身心理測驗 */}
        {step === 3 && (
          <div className="flex flex-1 min-h-0 flex-col pt-3">
            {!quizCompleted ? (
              <>
                <div className="shrink-0 flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-[#f3d473]">
                    {ORIGIN_QUIZ[quizIdx].chapter}（{quizIdx + 1}/{ORIGIN_QUIZ.length}）
                  </span>
                  <span className="text-[#8b9bb0] truncate">
                    {playerName} · {chosenRoot?.name}
                  </span>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scroll-stage space-y-3 pr-0.5">
                  <div className="rounded-xl border border-[#283342] bg-[#0e1319] p-3.5">
                    <h3 className="text-sm font-bold text-[#f3d473]">
                      {ORIGIN_QUIZ[quizIdx].title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">
                      {ORIGIN_QUIZ[quizIdx].story}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {ORIGIN_QUIZ[quizIdx].choices.map((ch, cIdx) => {
                      const prevPicked = quizAnswers[quizIdx] === cIdx;
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            handlePickStoryChoice(cIdx);
                          }}
                          className={`w-full text-left rounded-xl border p-3 text-xs sm:text-sm transition-all active:scale-[0.98] ${
                            prevPicked
                              ? 'border-[#d4af37] bg-[#2a2210]/70 text-[#f3d473] font-bold'
                              : 'border-[#25303e] bg-[#18202a] text-[#e2e8f0] hover:border-[#d4af37]/60'
                          }`}
                        >
                          <span className="text-[#f3d473] font-bold mr-2">
                            {String.fromCharCode(65 + cIdx)}.
                          </span>
                          {ch.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#25303e] flex items-center justify-between gap-2 shrink-0">
                  <GameBtn
                    size="md"
                    onClick={() => {
                      if (quizIdx > 0) setQuizIdx(quizIdx - 1);
                      else setStep(2);
                    }}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {quizIdx > 0 ? '上一幕' : '重選靈根'}
                  </GameBtn>
                  <span className="text-[11px] text-[#64748b]">選擇對應心境以推演前塵出身</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto scroll-stage space-y-3 pr-0.5">
                  <div className="rounded-xl border border-[#d4af37]/60 bg-gradient-to-b from-[#231c0d] to-[#11161d] p-4 text-center">
                    <div className="text-[11px] font-bold tracking-widest text-[#94a3b8]">
                      塵緣推演結果 · 命定出身
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-[#f3d473]">
                      {matchedOrigin?.name}
                    </div>
                    <p className="mt-2 text-xs text-[#e2e8f0] italic">
                      「{ORIGIN_POEMS[matchedOrigin?.id || ''] || '緣起緣滅皆有定數，此身正合踏入仙途。'}」
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#25303e] bg-[#0e1319] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#8b9bb0]">修仙道號</span>
                      <strong className="text-[#e2e8f0]">{playerName}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#8b9bb0]">天生靈根</span>
                      <strong className="text-[#f3d473]">{chosenRoot?.name}</strong>
                    </div>
                    <div className="border-t border-[#1e293b] pt-2">
                      <div className="text-[#8b9bb0] mb-1">開局物資與出身天賦：</div>
                      <div className="text-[#4ade80] leading-relaxed font-medium">
                        {matchedOrigin?.desc}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#25303e] flex items-center gap-2 shrink-0">
                  <GameBtn
                    size="lg"
                    onClick={() => {
                      setQuizIdx(0);
                      setQuizAnswers([]);
                    }}
                  >
                    <RotateCcw className="w-4 h-4" />
                    重歷問心
                  </GameBtn>
                  <GameBtn
                    variant="gold"
                    size="lg"
                    haptic="ascend"
                    className="flex-1"
                    onClick={() =>
                      chosenRoot &&
                      matchedOrigin &&
                      onConfirm(playerName, chosenRoot, matchedOrigin)
                    }
                  >
                    <Sparkles className="w-4 h-4" />
                    確定身世 · 開啟仙途
                  </GameBtn>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
