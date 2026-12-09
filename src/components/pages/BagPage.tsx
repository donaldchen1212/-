import React, { useMemo, useState } from 'react';
import { Backpack, FlaskConical, Package, Sparkles, Sprout } from 'lucide-react';
import { fmt, fmtTime, MAX_PARTNER_AFFINITY } from '../../game/engine';
import type { GameDB, GameState, PageTab } from '../../game/types';
import type { ConfirmPromptState } from '../GameModals';
import { GameBtn, PanelCard } from '../ui';

type BagFilter = 'all' | 'pill' | 'consumable' | 'material';

interface BagPageProps {
  db: GameDB;
  G: GameState;
  onUsePill: (pillId: string) => void;
  onUseBtPill: (pillId: string) => void;
  onUseProtectCharm: () => void;
  onFeedActivePet: () => void;
  onGiftMainPartnerJade: () => void;
  onPlantSeedFromBag: (seedId: string) => void;
  onGoTab: (tab: PageTab) => void;
  onRequestConfirm: (state: ConfirmPromptState) => void;
}

interface BagEntry {
  key: string;
  category: Exclude<BagFilter, 'all'>;
  name: string;
  tag: string;
  qty: number;
  unit: string;
  desc: string;
  extra?: string;
  actionLabel?: string;
  actionVariant?: 'default' | 'gold';
  actionDisabled?: boolean;
  onAction?: () => void;
}

export const BagPage: React.FC<BagPageProps> = ({
  db,
  G,
  onUsePill,
  onUseBtPill,
  onUseProtectCharm,
  onFeedActivePet,
  onGiftMainPartnerJade,
  onPlantSeedFromBag,
  onGoTab,
  onRequestConfirm,
}) => {
  const [filter, setFilter] = useState<BagFilter>('all');

  const items = useMemo<BagEntry[]>(() => {
    const list: BagEntry[] = [];
    const activePetObj = G.activePet ? db.pets.find((p) => p.id === G.activePet) : null;
    const mainPartnerObj = G.mainPartner ? db.partners.find((p) => p.id === G.mainPartner) : null;
    const emptyPlotCount = G.farmPlots.filter((p) => !p.seed).length;

    // 1. 丹藥
    db.pills.forEach((p) => {
      const qty = Math.floor(G.pills[p.id] || 0);
      if (qty <= 0) return;

      let extra = '';
      let canDirectUse = true;
      if (p.eff === 'basePow' && p.capPerRealm > 0) {
        const used = G.pillUsedR[`${G.r}_${p.id}`] || 0;
        extra = `本境界已服 ${used}/${p.capPerRealm} 顆`;
        if (used >= p.capPerRealm) canDirectUse = false;
      } else if (p.eff === 'ageBonus' && p.capLife > 0) {
        const used = G.pillUsedLife[p.id] || 0;
        extra = `此生已服 ${used}/${p.capLife} 顆`;
        if (used >= p.capLife) canDirectUse = false;
      } else if (p.eff === 'clearDemon') {
        const inDemon = Date.now() < G.demonEnd;
        extra = inDemon ? '當前走火入魔中，可立即驅散' : '當前未走火入魔';
      } else if (p.eff === 'btBonus') {
        extra = `突破成功率 +${(p.val * 100).toFixed(0)}%（於修煉突破時選用）`;
      }

      if (p.eff === 'btBonus') {
        list.push({
          key: `pill_${p.id}`,
          category: 'pill',
          name: p.name,
          tag: '破境丹藥',
          qty,
          unit: '顆',
          desc: p.desc,
          extra,
          actionLabel: '前往突破使用',
          actionVariant: 'gold',
          onAction: () =>
            onRequestConfirm({
              title: `使用【${p.name}】`,
              message: `確定要預選【${p.name}】並前往修煉頁面衝擊境界？\n效果：${p.desc}\n（實際突破時才會消耗 1 顆，目前持有 ${qty} 顆）`,
              confirmLabel: '確認前往',
              onConfirm: () => onUseBtPill(p.id),
            }),
        });
      } else {
        list.push({
          key: `pill_${p.id}`,
          category: 'pill',
          name: p.name,
          tag: '丹藥',
          qty,
          unit: '顆',
          desc: p.desc,
          extra,
          actionLabel: canDirectUse ? '使用服用' : '已達上限',
          actionVariant: canDirectUse ? 'gold' : 'default',
          actionDisabled: !canDirectUse,
          onAction: () =>
            onRequestConfirm({
              title: `確認服用【${p.name}】？`,
              message: `將消耗【${p.name}】×1（剩餘 ${qty - 1} 顆）。\n效果：${p.desc}${extra ? `\n狀態：${extra}` : ''}`,
              confirmLabel: '確定服用',
              onConfirm: () => onUsePill(p.id),
            }),
        });
      }
    });

    // 2. 奇珍消耗品
    const protectQty = Math.floor(G.mats['護道符'] || 0);
    if (protectQty > 0) {
      list.push({
        key: 'mat_protect',
        category: 'consumable',
        name: '護道符',
        tag: '破境消耗',
        qty: protectQty,
        unit: '張',
        desc: '衝擊境界失敗時大幅降低靈氣損耗，並免疫走火入魔反噬。',
        actionLabel: '前往突破勾選',
        actionVariant: 'gold',
        onAction: () =>
          onRequestConfirm({
            title: '啟用【護道符】',
            message: `確定要預先勾選【護道符】並前往修煉頁面？\n（下次衝擊境界時消耗 1 張，目前持有 ${protectQty} 張）`,
            confirmLabel: '確認前往',
            onConfirm: onUseProtectCharm,
          }),
      });
    }

    const petExpQty = Math.floor(G.mats['mat_pet_exp'] || 0);
    if (petExpQty > 0) {
      list.push({
        key: 'mat_pet_exp',
        category: 'consumable',
        name: '靈獸精元丹',
        tag: '靈寵資材',
        qty: petExpQty,
        unit: '顆',
        desc: '餵養靈寵進階時自動優先消耗，每顆可折抵 1,000 靈石餵養費。',
        extra: activePetObj
          ? `當前出戰靈寵：${activePetObj.name} (Lv.${G.pets[activePetObj.id] || 1})`
          : '尚未設定出戰靈寵',
        actionLabel: activePetObj ? '餵養出戰靈寵' : '前往靈寵頁',
        actionVariant: 'gold',
        onAction: () =>
          onRequestConfirm({
            title: activePetObj
              ? `對【${activePetObj.name}】使用【靈獸精元丹】？`
              : '前往萬獸靈寵頁？',
            message: activePetObj
              ? `將消耗【靈獸精元丹】×1（不足部分自動以靈石補足）餵養【${activePetObj.name}】升 1 級。\n目前持有 ${petExpQty} 顆。`
              : '目前尚未出戰靈寵，是否前往萬獸靈寵頁馴服或選擇出戰靈寵？',
            confirmLabel: activePetObj ? '確定餵養' : '前往查看',
            onConfirm: onFeedActivePet,
          }),
      });
    }

    const jadeQty = Math.floor(G.mats['sh_gift'] || 0);
    if (jadeQty > 0) {
      const mainAff = mainPartnerObj
        ? Math.min(MAX_PARTNER_AFFINITY, G.partners[mainPartnerObj.id] || 0)
        : 0;
      const mainAffMaxed = Boolean(mainPartnerObj && mainAff >= MAX_PARTNER_AFFINITY);
      const canGiftMain = Boolean(mainPartnerObj && !mainAffMaxed);
      const expectedGain = Math.min(50, MAX_PARTNER_AFFINITY - mainAff);
      list.push({
        key: 'mat_sh_gift',
        category: 'consumable',
        name: '姻緣同心玉佩',
        tag: '仙侶贈禮',
        qty: jadeQty,
        unit: '枚',
        desc: `珍貴仙侶禮品，贈與道侶可一次提升 +50 點好感度（上限 ${MAX_PARTNER_AFFINITY}）。`,
        extra: mainPartnerObj
          ? `本命道侶：${mainPartnerObj.name}（好感 ${mainAff}/${MAX_PARTNER_AFFINITY}${mainAffMaxed ? ' · 已滿' : ''}）`
          : '尚未冊封本命道侶',
        actionLabel: canGiftMain ? '贈與本命道侶' : '前往仙侶頁',
        actionVariant: 'gold',
        onAction: () =>
          onRequestConfirm({
            title: canGiftMain
              ? `贈與【${mainPartnerObj!.name}】同心玉佩？`
              : '前往仙侶同心居？',
            message: canGiftMain
              ? `將消耗【姻緣同心玉佩】×1（剩餘 ${jadeQty - 1} 枚），贈與本命道侶【${mainPartnerObj!.name}】，好感度 +${expectedGain}${mainAff + expectedGain >= MAX_PARTNER_AFFINITY ? '（將達上限）' : ''}。`
              : mainAffMaxed
                ? `本命道侶【${mainPartnerObj!.name}】好感度已達上限（${MAX_PARTNER_AFFINITY}），是否前往仙侶頁贈與其他道侶？`
                : '尚未冊封本命道侶，是否前往仙侶頁選擇對象贈禮？',
            confirmLabel: canGiftMain ? '確定贈送' : '前往查看',
            onConfirm: onGiftMainPartnerJade,
          }),
      });
    }

    // 3. 靈草種子
    Object.entries(G.mats || {}).forEach(([matKey, rawQty]) => {
      const qty = Math.floor(rawQty || 0);
      if (qty <= 0 || !matKey.startsWith('seed_')) return;
      const sd = db.seeds.find((s) => s.id === matKey);
      if (!sd) return;
      list.push({
        key: `seed_${sd.id}`,
        category: 'material',
        name: sd.name,
        tag: '靈草種子',
        qty,
        unit: '顆',
        desc: `${sd.desc}（成熟時間 ${fmtTime(sd.sec)}）`,
        extra:
          emptyPlotCount > 0
            ? `目前有 ${emptyPlotCount} 塊空閒靈田可直接播種`
            : '目前靈田皆在種植中',
        actionLabel: emptyPlotCount > 0 ? '直接播種' : '前往靈藥園',
        actionVariant: emptyPlotCount > 0 ? 'gold' : 'default',
        onAction: () =>
          onRequestConfirm({
            title: emptyPlotCount > 0 ? `確認播種【${sd.name}】？` : '前往靈藥園？',
            message:
              emptyPlotCount > 0
                ? `將消耗【${sd.name}】×1（剩餘 ${qty - 1} 顆），立即種植至空閒靈田。\n預計產出：${sd.desc}（${fmtTime(sd.sec)}後成熟）`
                : '目前所有靈田都正在生長中，是否前往靈藥園檢視或採收？',
            confirmLabel: emptyPlotCount > 0 ? '確定播種' : '前往靈藥園',
            onConfirm: () => onPlantSeedFromBag(sd.id),
          }),
      });
    });

    // 4. 稀有煉丹靈材
    Object.entries(G.mats || {}).forEach(([matKey, rawQty]) => {
      const qty = Math.floor(rawQty || 0);
      if (
        qty <= 0 ||
        matKey.startsWith('seed_') ||
        matKey === '護道符' ||
        matKey === 'mat_pet_exp' ||
        matKey === 'sh_gift'
      ) {
        return;
      }
      list.push({
        key: `herbmat_${matKey}`,
        category: 'material',
        name: matKey,
        tag: '稀有靈材',
        qty,
        unit: '份',
        desc: '高階煉丹珍稀主材，亦可用作對應道侶的偏好贈禮。',
        actionLabel: '前往煉丹房',
        onAction: () =>
          onRequestConfirm({
            title: `使用靈材【${matKey}】`,
            message: `【${matKey}】（持有 ${qty} 份）用於地火煉丹房煉製丹藥或贈與偏好此物的道侶。是否立即前往地火煉丹房？`,
            confirmLabel: '前往煉丹',
            onConfirm: () => onGoTab('alchemy'),
          }),
      });
    });

    return list;
  }, [
    db,
    G,
    onFeedActivePet,
    onGiftMainPartnerJade,
    onGoTab,
    onPlantSeedFromBag,
    onRequestConfirm,
    onUseBtPill,
    onUsePill,
    onUseProtectCharm,
  ]);

  const counts = useMemo(() => {
    const c = { all: items.length, pill: 0, consumable: 0, material: 0 };
    items.forEach((it) => {
      c[it.category] += 1;
    });
    return c;
  }, [items]);

  const filteredItems = useMemo(
    () => (filter === 'all' ? items : items.filter((it) => it.category === filter)),
    [filter, items]
  );

  const filterButtons: Array<{
    id: BagFilter;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: `全部 (${counts.all})`, icon: Backpack },
    { id: 'pill', label: `丹藥 (${counts.pill})`, icon: FlaskConical },
    { id: 'consumable', label: `奇珍 (${counts.consumable})`, icon: Sparkles },
    { id: 'material', label: `種子靈材 (${counts.material})`, icon: Sprout },
  ];

  return (
    <PanelCard
      title="乾坤儲物袋（物品欄）"
      subtitle={`共收納 ${items.length} 種物品 · 點擊使用前皆會跳出確認視窗防止誤觸`}
      rightSlot={
        <div className="flex items-center gap-1.5">
          <GameBtn size="sm" onClick={() => onGoTab('shop')}>
            前往坊市
          </GameBtn>
        </div>
      }
    >
      {/* 基礎資材摘要 */}
      <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-2.5 text-center text-xs">
        <div>
          <div className="text-[#8b9bb0]">隨身靈石</div>
          <div className="mt-0.5 font-bold text-[#f3d473] tabular-nums">{fmt(G.stone)}</div>
        </div>
        <div>
          <div className="text-[#8b9bb0]">基礎靈草</div>
          <div className="mt-0.5 font-bold text-[#4ade80] tabular-nums">{fmt(G.herb)}</div>
        </div>
        <div>
          <div className="text-[#8b9bb0]">袋內品項</div>
          <div className="mt-0.5 font-bold text-[#e2e8f0] tabular-nums">{items.length} 種</div>
        </div>
      </div>

      {/* 分類篩選 */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#232d3a]">
        {filterButtons.map((fb) => {
          const Icon = fb.icon;
          const active = filter === fb.id;
          return (
            <button
              key={fb.id}
              type="button"
              onClick={() => setFilter(fb.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-transform active:scale-95 ${
                active
                  ? 'bg-[#d4af37] text-[#101318]'
                  : 'bg-[#1a222d] text-[#94a3b8] border border-[#283342]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{fb.label}</span>
            </button>
          );
        })}
      </div>

      {/* 物品清單 */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-10 px-4 text-center space-y-2">
          <Package className="w-8 h-8 text-[#475569] mx-auto" />
          <div className="text-xs text-[#94a3b8]">此分類目前尚無持有物品。</div>
          <div className="text-[11px] text-[#64748b]">
            可透過靈藥園採收、地火煉丹、秘境歷練或修仙坊市獲得各式丹藥與奇珍。
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredItems.map((it) => (
            <div
              key={it.key}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-bold text-[#e2e8f0]">{it.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2f3c4d] bg-[#161e29] text-[#94a3b8] leading-none">
                    {it.tag}
                  </span>
                  <span className="text-xs font-bold text-[#f3d473] tabular-nums">
                    ×{fmt(it.qty)} {it.unit}
                  </span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-relaxed">{it.desc}</p>
                {it.extra && (
                  <p className="text-[11px] text-[#8b9bb0] tabular-nums">{it.extra}</p>
                )}
              </div>

              {it.actionLabel && it.onAction && (
                <div className="shrink-0">
                  <GameBtn
                    size="sm"
                    variant={it.actionVariant || 'default'}
                    disabled={it.actionDisabled}
                    onClick={it.onAction}
                  >
                    {it.actionLabel}
                  </GameBtn>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PanelCard>
  );
};
