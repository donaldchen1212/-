import React, { useState } from 'react';
import {
  Backpack,
  Bell,
  BookOpen,
  Castle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  Flame,
  FlaskConical,
  Heart,
  Home,
  Map as MapIcon,
  Mountain,
  PawPrint,
  Save,
  ScrollText,
  ShoppingBag,
  SkipForward,
  Sparkles,
  Sprout,
  Sword,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type { PageTab } from '../game/types';
import { GameBtn } from './ui';

interface TutorialFeatureItem {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}

interface TutorialStep {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  previewTab: PageTab;
  icon: React.ComponentType<{ className?: string }>;
  tip: string;
  items: TutorialFeatureItem[];
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'cult',
    badge: '卷一 · 修煉根基',
    title: '修煉突破、儲物袋與仙榜稱號',
    subtitle: '吐納天地靈氣是踏入仙途的起點，所有日常物資與榮耀皆彙整於「修煉」分組。',
    previewTab: 'cult',
    icon: Flame,
    tip: '突破大境界前可先在修煉頁選用「破境丹」與勾選「護道符」，大幅提升成功率並防止走火入魔。',
    items: [
      {
        icon: Flame,
        title: '修煉突破',
        desc: '角色會自動吐納累積靈氣，盈滿後點擊突破即可晉升層數與境界，壽元上限亦隨之增長。',
      },
      {
        icon: Backpack,
        title: '乾坤儲物袋',
        desc: '集中收納丹藥、奇珍、靈草種子與稀有靈材；每次使用前皆有確認視窗，避免誤觸消耗。',
      },
      {
        icon: Trophy,
        title: '九州仙榜 & 成就碑林',
        desc: '仙榜記載各派強者動態排名；達成成就可領取稱號並自由佩戴於道號前方。',
      },
    ],
  },
  {
    id: 'gear',
    badge: '卷二 · 戰力養成',
    title: '神兵、功法、靈寵與仙侶道侶',
    subtitle: '實戰勝負取決於戰力、屬性特效與功法搭配，可在「戰備」分組全方位強化。',
    previewTab: 'gear',
    icon: Swords,
    tip: '冊封本命道侶後可開啟「全自動雙修」掛機（收益為手動的 30%）；想衝刺修為時仍可手動點擊享 100% 滿額加成。',
    items: [
      {
        icon: Sword,
        title: '神兵煉器',
        desc: '管理已持有武器、護甲、法寶的換裝與淬鍊強化；新裝備可至修仙坊市採購。',
      },
      {
        icon: BookOpen,
        title: '功法參悟',
        desc: '修習並精進心法與主動絕學；戰鬥中發動主動招式可打出額外爆發傷害。',
      },
      {
        icon: PawPrint,
        title: '萬獸靈寵',
        desc: '馴服靈獸並以靈石或靈獸精元丹餵養升階，出戰即刻提供常駐屬性與戰力。',
      },
      {
        icon: Heart,
        title: '仙侶道侶',
        desc: '贈送偏好禮品或同心玉佩提升好感、冊封本命道侶享雙倍光環，並可定期雙修助益修煉。',
      },
    ],
  },
  {
    id: 'home',
    badge: '卷三 · 洞天福地',
    title: '洞府建築、靈藥園與地火煉丹',
    subtitle: '經營「洞府」是穩定累積靈石、靈氣與各式靈丹的長遠根基。',
    previewTab: 'home',
    icon: Home,
    tip: '優先升級「聚靈陣」與「靈石礦脈」能顯著拉高在線與離線收益；煉丹房升等則可擴充同時排程的爐數。',
    items: [
      {
        icon: Home,
        title: '洞府建築',
        desc: '修建聚靈陣、礦脈、藥園、煉丹房、煉器房等設施，解鎖進階功能並全面增幅產出。',
      },
      {
        icon: Sprout,
        title: '靈藥園',
        desc: '播種各階靈草種子，靜待成熟後採收基礎靈草與高階煉丹所需的珍稀靈材。',
      },
      {
        icon: FlaskConical,
        title: '地火煉丹',
        desc: '一次排入多爐連續煉製破境丹、壽元丹與永久屬性丹；自動依序完成不需盯守。',
      },
    ],
  },
  {
    id: 'sect',
    badge: '卷四 · 宗門爭霸',
    title: '宗門大殿、演武大比與九州輿圖',
    subtitle: '加入「宗門」可領取俸祿、接取任務晉升職位，進而參與九州據點爭奪。',
    previewTab: 'sect',
    icon: Flag,
    tip: '當我方宗門佔領達 6 座以上據點時會「樹大招風」，大幅提高週邊敵派前來進犯的機率，請務必提早備戰！',
    items: [
      {
        icon: Flag,
        title: '宗門大殿 & 任務',
        desc: '拜入仙門並完成宗門任務賺取貢獻、晉升內門執事以上，方能親自率隊出征攻城。',
      },
      {
        icon: Swords,
        title: '門派演武',
        desc: '參與定期門派大比與同門強者交鋒，奪取名次與豐厚靈石、貢獻獎勵。',
      },
      {
        icon: MapIcon,
        title: '九州輿圖',
        desc: '攻佔或協防九州各處靈脈城池以獲取宗門加成，同時防範他派突襲奪城。',
      },
    ],
  },
  {
    id: 'explore',
    badge: '卷五 · 紅塵歷練',
    title: '秘境、鎮妖塔、古修地宮與坊市',
    subtitle: '「歷練」分組匯集各大戰鬥挑戰與交易坊市，是獲取稀有寶物的重要來源。',
    previewTab: 'adventure',
    icon: Compass,
    tip: '鎮妖塔每逢第 5、10 層皆為強力頭目關卡；戰前可先透過神兵、功法與雙修拉高戰力再挑戰。',
    items: [
      {
        icon: Compass,
        title: '九州秘境',
        desc: '依境界前往各大險地掃蕩妖獸與尋覓奇遇，收穫靈石、裝備與珍稀靈材。',
      },
      {
        icon: Castle,
        title: '鎮妖塔',
        desc: '逐層闖關挑戰鎮塔妖王，檢驗自身綜合戰力並贏取層數首通重賞。',
      },
      {
        icon: Mountain,
        title: '古修地宮',
        desc: '深入上古遺跡展開十步探險，隨機觸發秘寶、機關與守墓強敵。',
      },
      {
        icon: ShoppingBag,
        title: '修仙坊市',
        desc: '採購各階神兵裝備、護道符、種子與奇珍，並可預覽下一境界即將解鎖的新商品。',
      },
    ],
  },
  {
    id: 'tips',
    badge: '卷六 · 仙途須知',
    title: '江湖傳書、離線掛機與存檔備份',
    subtitle: '掌握頂部資訊列與系統設定，讓你的修仙之路順暢無虞。',
    previewTab: 'cult',
    icon: Sparkles,
    tip: '日後若想再次回顧操作說明，隨時可點擊右上角「設定」中的「重看新手教學」開啟本引導。',
    items: [
      {
        icon: ScrollText,
        title: '江湖傳書匣',
        desc: '頂部「傳書」按鈕會不時送來奇遇飛書或宿敵挑戰，不同抉擇將帶來截然不同的際遇。',
      },
      {
        icon: Bell,
        title: '壽元與離線收益',
        desc: '關閉頁面後洞府與吐納仍會自動運轉並於重返時結算；請留意壽元，適時突破或服壽元丹延壽。',
      },
      {
        icon: Save,
        title: '精簡存檔碼',
        desc: '右上角「設定」支援一鍵匯出精簡存檔碼以便備份或換裝置遊玩，亦支援轉世重修。',
      },
    ],
  },
];

interface TutorialModalProps {
  open: boolean;
  playerName: string;
  rootName: string;
  originName: string;
  onPreviewTab?: (tab: PageTab) => void;
  onFinish: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  playerName,
  rootName,
  originName,
  onPreviewTab,
  onFinish,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [confirmSkip, setConfirmSkip] = useState(false);

  if (!open) return null;

  const totalSteps = TUTORIAL_STEPS.length;
  const current = TUTORIAL_STEPS[stepIdx] || TUTORIAL_STEPS[0];
  const StepIcon = current.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === totalSteps - 1;

  const goStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(totalSteps - 1, nextIdx));
    setStepIdx(clamped);
    onPreviewTab?.(TUTORIAL_STEPS[clamped].previewTab);
  };

  const handleComplete = () => {
    setConfirmSkip(false);
    setStepIdx(0);
    onPreviewTab?.('cult');
    onFinish();
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/80 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="新手仙途教學引導"
    >
      <div className="relative w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#d4af37]/60 bg-[#141a22] shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#232d3a] bg-[#10151c]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#d4af37]/50 bg-[#2a2210] px-2 py-0.5 text-[11px] font-bold text-[#f3d473]">
                  <StepIcon className="w-3.5 h-3.5" />
                  {current.badge}
                </span>
                <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                  {stepIdx + 1} / {totalSteps}
                </span>
              </div>
              <h2 className="mt-1.5 text-base sm:text-lg font-bold text-[#f3d473] leading-snug">
                {current.title}
              </h2>
              <p className="mt-0.5 text-xs text-[#94a3b8] leading-relaxed">
                {stepIdx === 0
                  ? `歡迎【${playerName}】（${rootName} · ${originName}）踏入仙途！${current.subtitle}`
                  : current.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmSkip(true)}
              className="shrink-0 p-1.5 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
              aria-label="跳過新手教學"
              title="跳過教學"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Chapter Progress Strip */}
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {TUTORIAL_STEPS.map((st, idx) => {
              const active = idx === stepIdx;
              const visited = idx < stepIdx;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => goStep(idx)}
                  className={`h-1.5 rounded-full transition-colors ${
                    active
                      ? 'bg-[#f3d473]'
                      : visited
                        ? 'bg-[#d4af37]/60'
                        : 'bg-[#232d3a] hover:bg-[#334155]'
                  }`}
                  aria-label={`前往${st.badge}`}
                  title={st.badge}
                />
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {current.items.map((item) => {
              const ItemIcon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 flex items-start gap-2.5"
                >
                  <div className="shrink-0 mt-0.5 rounded-lg border border-[#d4af37]/30 bg-[#1a1710] p-2 text-[#f3d473]">
                    <ItemIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[#e2e8f0]">{item.title}</div>
                    <p className="mt-0.5 text-[11px] sm:text-xs text-[#94a3b8] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Highlight Tip */}
          <div className="rounded-xl border border-[#d4af37]/35 bg-[#1b170d] px-3.5 py-2.5 text-xs text-[#f3d473]/95 leading-relaxed">
            <span className="font-bold text-[#f3d473]">仙途要訣：</span>
            {current.tip}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#232d3a] bg-[#10151c] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setConfirmSkip(true)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#8b9bb0] hover:text-[#e2e8f0] px-2 py-1.5 rounded-lg active:scale-95"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>跳過教學</span>
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <GameBtn size="sm" onClick={() => goStep(stepIdx - 1)}>
                <ChevronLeft className="w-4 h-4 mr-0.5" />
                上一頁
              </GameBtn>
            )}
            {isLast ? (
              <GameBtn size="sm" variant="gold" onClick={handleComplete}>
                踏入仙途，開始修煉
              </GameBtn>
            ) : (
              <GameBtn size="sm" variant="gold" onClick={() => goStep(stepIdx + 1)}>
                下一頁
                <ChevronRight className="w-4 h-4 ml-0.5" />
              </GameBtn>
            )}
          </div>
        </div>

        {/* Skip Confirmation Overlay */}
        {confirmSkip && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-4 shadow-2xl space-y-3">
              <h3 className="text-base font-bold text-[#f3d473]">確定要跳過新手教學？</h3>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                跳過後將直接進入修煉介面。日後若想了解各系統運作方式，仍可隨時點擊右上角「設定」重新檢視本教學。
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <GameBtn onClick={() => setConfirmSkip(false)}>繼續看教學</GameBtn>
                <GameBtn variant="gold" onClick={handleComplete}>
                  確定跳過
                </GameBtn>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
