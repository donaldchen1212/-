import React, { useMemo, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { fmt, formatEffectDesc, getEqForgeLevel } from '../../game/engine';
import type {
  ComputedRates,
  EquipmentConfig,
  GameDB,
  GameState,
  ShopItemConfig,
} from '../../game/types';
import { GameBtn, PanelCard } from '../ui';

export type ShopMode = 'buy' | 'gear' | 'sell';

interface ShopPageProps {
  db: GameDB;
  G: GameState;
  rates: ComputedRates;
  mode: ShopMode;
  onChangeMode: (m: ShopMode) => void;
  onBuyShopItem: (item: ShopItemConfig, unitPrice: number) => void;
  onBuyOrEquipGear: (eqId: string) => void;
  onSellItem: (
    kind: 'herb' | 'mat' | 'pill' | 'eq',
    key: string,
    qty: number,
    unitPrice: number,
    displayName: string
  ) => void;
}

export function getShopItemPrice(item: ShopItemConfig, rates: ComputedRates): number {
  const s = Math.max(0.15, rates.stoneSec || 0.15);
  switch (item.refId) {
    case 'item_qi_pack':
      return Math.max(250, Math.floor(s * 7200));
    case 'item_instant_1h':
      return Math.max(1200, Math.floor(s * 21600));
    case 'item_offline_buff':
      return Math.max(180, Math.floor(s * 3600));
    case 'item_dng_ticket':
      return Math.max(1200, Math.floor(s * 12600));
    case 'item_clear_demon':
      return Math.max(300, Math.floor(s * 4500));
    case 'item_protect_bt':
      return Math.max(1500, Math.floor(s * 10800));
    default:
      return item.price;
  }
}

interface SellEntry {
  kind: 'herb' | 'mat' | 'pill' | 'eq';
  key: string;
  name: string;
  sub: string;
  count: number;
  unitPrice: number;
}

type GearSlotFilter = 'all' | 'weapon' | 'armor' | 'relic';

const SLOT_LABEL: Record<'weapon' | 'armor' | 'relic', string> = {
  weapon: '武器',
  armor: '護甲',
  relic: '法寶',
};

const SLOT_FULL_LABEL: Record<'weapon' | 'armor' | 'relic', string> = {
  weapon: '本命神兵',
  armor: '護體仙衣',
  relic: '鎮魂法寶',
};

export const ShopPage: React.FC<ShopPageProps> = ({
  db,
  G,
  rates,
  mode,
  onChangeMode,
  onBuyShopItem,
  onBuyOrEquipGear,
  onSellItem,
}) => {
  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(db.shop.map((s) => s.cat)))],
    [db.shop]
  );
  const [cat, setCat] = useState<string>('全部');
  const [gearSlot, setGearSlot] = useState<GearSlotFilter>('all');
  const [pendingBuyEq, setPendingBuyEq] = useState<EquipmentConfig | null>(null);
  const [sellInputs, setSellInputs] = useState<Record<string, string>>({});

  const nextRealm = db.realms[G.r + 1] || null;

  const items = useMemo(
    () => db.shop.filter((s) => s.r <= G.r && (cat === '全部' || s.cat === cat)),
    [db.shop, G.r, cat]
  );

  const nextRealmShopItems = useMemo(
    () =>
      nextRealm
        ? db.shop.filter((s) => s.r === G.r + 1 && (cat === '全部' || s.cat === cat))
        : [],
    [db.shop, G.r, cat, nextRealm]
  );

  const purchasableGear = useMemo(
    () =>
      db.equipments.filter(
        (e) =>
          e.price > 0 &&
          e.r <= G.r &&
          (gearSlot === 'all' || e.slot === gearSlot)
      ),
    [db.equipments, G.r, gearSlot]
  );

  const nextRealmGear = useMemo(
    () =>
      nextRealm
        ? db.equipments.filter(
            (e) =>
              e.price > 0 &&
              e.r === G.r + 1 &&
              (gearSlot === 'all' || e.slot === gearSlot)
          )
        : [],
    [db.equipments, G.r, gearSlot, nextRealm]
  );

  const sellEntries = useMemo(() => {
    const list: SellEntry[] = [];

    const herbCount = Math.floor(G.herb);
    if (herbCount > 0) {
      list.push({
        kind: 'herb',
        key: 'herb',
        name: '基礎靈草',
        sub: '靈田與秘境產出靈草（單株收購 1 靈石）',
        count: herbCount,
        unitPrice: 1,
      });
    }

    Object.entries(G.mats).forEach(([matKey, rawCount]) => {
      const count = Math.floor(rawCount || 0);
      if (count <= 0) return;

      if (matKey.startsWith('seed_')) {
        const sd = db.seeds.find((s) => s.id === matKey);
        if (sd) {
          list.push({
            kind: 'mat',
            key: matKey,
            name: sd.name,
            sub: '多餘靈植種子折半回收',
            count,
            unitPrice: Math.max(5, Math.floor(sd.cost * 0.5)),
          });
        }
        return;
      }

      if (matKey === 'mat_pet_exp') {
        list.push({
          kind: 'mat',
          key: matKey,
          name: '靈獸精元丹',
          sub: '靈寵餵養資材回收',
          count,
          unitPrice: 120,
        });
        return;
      }

      if (matKey === 'sh_gift') {
        list.push({
          kind: 'mat',
          key: matKey,
          name: '姻緣同心玉佩',
          sub: '仙侶贈禮珍寶回收',
          count,
          unitPrice: 250,
        });
        return;
      }

      if (matKey === '護道符') {
        list.push({
          kind: 'mat',
          key: matKey,
          name: '護道符',
          sub: '突破防走火入魔符籙回收',
          count,
          unitPrice: 120,
        });
        return;
      }

      const sdByMat = db.seeds.find((s) => s.mat === matKey);
      list.push({
        kind: 'mat',
        key: matKey,
        name: matKey,
        sub: sdByMat ? '煉丹稀有靈材高價收購' : '奇珍靈材收購',
        count,
        unitPrice: sdByMat?.sellPrice && sdByMat.sellPrice > 0 ? sdByMat.sellPrice : 30,
      });
    });

    Object.entries(G.pills).forEach(([pillId, rawCount]) => {
      const count = Math.floor(rawCount || 0);
      if (count <= 0) return;
      const pill = db.pills.find((p) => p.id === pillId);
      if (!pill) return;
      list.push({
        kind: 'pill',
        key: pillId,
        name: pill.name,
        sub: pill.desc,
        count,
        unitPrice: pill.sellPrice > 0 ? pill.sellPrice : 50,
      });
    });

    G.ownedEq.forEach((eqId) => {
      if (eqId === G.eq.weapon || eqId === G.eq.armor || eqId === G.eq.relic) return;
      const eq = db.equipments.find((e) => e.id === eqId);
      if (!eq || eq.price <= 0) return;
      const flv = getEqForgeLevel(G, eqId);
      list.push({
        kind: 'eq',
        key: eqId,
        name: `${eq.name}${flv > 0 ? ` +${flv}` : ''}`,
        sub: `閒置裝備回收 · 戰力 ${fmt(eq.pow)} · ${formatEffectDesc(eq.eff, eq.val)}`,
        count: 1,
        unitPrice: Math.max(10, Math.floor(eq.price * 0.5)),
      });
    });

    return list;
  }, [db.equipments, db.pills, db.seeds, G]);

  const currentForPending = pendingBuyEq
    ? db.equipments.find((e) => e.id === G.eq[pendingBuyEq.slot]) || null
    : null;

  const gearFilterTabs: Array<{ id: GearSlotFilter; label: string }> = [
    { id: 'all', label: '全部裝備' },
    { id: 'weapon', label: '武器' },
    { id: 'armor', label: '護甲' },
    { id: 'relic', label: '法寶' },
  ];

  return (
    <>
      <div className="space-y-3.5">
        <PanelCard
          title="修仙坊市"
          subtitle="採購修行資材與各階神兵裝備，並可預覽下一境界即將解鎖的珍寶"
          rightSlot={
            <span className="text-xs font-bold text-[#f3d473] tabular-nums">
              靈石：{fmt(G.stone)}
            </span>
          }
        >
          {/* 採購貨物 / 神兵裝備 / 出售物品 三分頁 */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0e1319] border border-[#232d3a] mb-3">
            <button
              type="button"
              onClick={() => onChangeMode('buy')}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                mode === 'buy'
                  ? 'bg-[#d4af37] text-[#101318]'
                  : 'text-[#8b9bb0] hover:text-[#e2e8f0]'
              }`}
            >
              採購貨物
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('gear')}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                mode === 'gear'
                  ? 'bg-[#d4af37] text-[#101318]'
                  : 'text-[#8b9bb0] hover:text-[#e2e8f0]'
              }`}
            >
              神兵裝備
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('sell')}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors tabular-nums ${
                mode === 'sell'
                  ? 'bg-[#d4af37] text-[#101318]'
                  : 'text-[#8b9bb0] hover:text-[#e2e8f0]'
              }`}
            >
              出售物品 ({sellEntries.length})
            </button>
          </div>

          {mode === 'buy' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 mb-2.5 border-b border-[#232d3a]">
                  {categories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCat(c)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-transform active:scale-95 ${
                        cat === c
                          ? 'bg-[#d4af37] text-[#101318]'
                          : 'bg-[#1a222d] text-[#8b9bb0] border border-[#283342]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {items.length === 0 ? (
                  <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-8 px-4 text-center text-xs text-[#8b9bb0]">
                    當前境界於此分類尚無已開放貨物。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {items.map((item) => {
                      const unitPrice = getShopItemPrice(item, rates);
                      const usedCount = item.lifeLim
                        ? G.shopLife[item.id] || 0
                        : G.shopDaily[item.id] || 0;
                      const hasLim = item.lim > 0;
                      const soldOut = hasLim && usedCount >= item.lim;

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-[#f3d473]">{item.name}</span>
                              <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                                {hasLim
                                  ? `${item.lifeLim ? '生涯' : '今日'} ${usedCount}/${item.lim}`
                                  : '無限購'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#94a3b8] mt-1 leading-relaxed">
                              {item.desc}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-xs font-bold text-[#f3d473] tabular-nums">
                              {fmt(unitPrice)} 靈石
                            </span>
                            <GameBtn
                              size="sm"
                              variant="gold"
                              disabled={soldOut || G.stone < unitPrice}
                              onClick={() => onBuyShopItem(item, unitPrice)}
                            >
                              {soldOut ? '已達上限' : '購買'}
                            </GameBtn>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 下一境界新增貨物預覽 */}
              {nextRealm && (
                <div className="rounded-xl border border-[#2f3c4f] bg-[#0b1016] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-[#1e2836] pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#cbd5e1]">
                      <Lock className="w-3.5 h-3.5 text-[#f3d473]" />
                      <span>下一境界解鎖預覽 ·【{nextRealm.name}期】新增貨物</span>
                    </div>
                    <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                      共 {nextRealmShopItems.length} 項
                    </span>
                  </div>

                  {nextRealmShopItems.length === 0 ? (
                    <div className="text-[11px] text-[#64748b] py-2 text-center">
                      {nextRealm.name}期在此分類無額外新增貨物，可切換至「全部」或「神兵裝備」預覽。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {nextRealmShopItems.map((item) => {
                        const previewPrice = getShopItemPrice(item, rates);
                        return (
                          <div
                            key={`preview_${item.id}`}
                            className="flex flex-col justify-between gap-1.5 rounded-lg border border-dashed border-[#2c3849] bg-[#111720]/70 p-2.5 opacity-85"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#e2e8f0]">
                                  {item.name}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#d4af37]/40 bg-[#241d0c] text-[#f3d473] shrink-0 leading-none">
                                  {nextRealm.name}期解鎖
                                </span>
                              </div>
                              <p className="text-[11px] text-[#8b9bb0] mt-1 leading-relaxed">
                                {item.desc}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] tabular-nums">
                              <span className="text-[#f3d473]/85 font-semibold">
                                售價 {fmt(previewPrice)} 靈石
                              </span>
                              <span className="text-[#64748b]">
                                {item.lim > 0
                                  ? `${item.lifeLim ? '生涯' : '每日'}限購 ${item.lim}`
                                  : item.cat}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'gear' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 mb-2.5 border-b border-[#232d3a]">
                  {gearFilterTabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setGearSlot(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-transform active:scale-95 ${
                        gearSlot === t.id
                          ? 'bg-[#d4af37] text-[#101318]'
                          : 'bg-[#1a222d] text-[#8b9bb0] border border-[#283342]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {purchasableGear.length === 0 ? (
                  <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-8 px-4 text-center text-xs text-[#8b9bb0]">
                    當前境界於此部位尚無可購置神兵，可檢視下方下一境界解鎖預覽。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {purchasableGear.map((eq) => {
                      const owned = G.ownedEq.includes(eq.id);
                      const equipped = G.eq[eq.slot] === eq.id;
                      const flv = getEqForgeLevel(G, eq.id);
                      const canAfford = G.stone >= eq.price;
                      const effLabel = formatEffectDesc(eq.eff, eq.val);
                      const reqRealmName = db.realms[eq.r]?.name || '練氣';

                      return (
                        <div
                          key={eq.id}
                          className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
                            equipped
                              ? 'border-[#d4af37]/75 bg-[#231d0e]/70'
                              : 'border-[#232d3a] bg-[#0e1319]'
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span
                                  className={`text-sm font-bold truncate ${
                                    equipped ? 'text-[#f3d473]' : 'text-[#e2e8f0]'
                                  }`}
                                >
                                  {eq.name}
                                  {flv > 0 ? ` +${flv}` : ''}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2f3c4d] bg-[#161e29] text-[#94a3b8] leading-none shrink-0">
                                  {SLOT_LABEL[eq.slot]}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2a3340] bg-[#121821] text-[#8b9bb0] leading-none shrink-0">
                                  {reqRealmName}階
                                </span>
                              </div>
                            </div>
                            <div className="text-xs text-[#60a5fa] font-semibold tabular-nums">
                              基礎戰力 +{fmt(eq.pow)}
                              <span className="text-emerald-400 font-normal"> · {effLabel}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e2632]">
                            <span className="text-xs font-bold text-[#f3d473] tabular-nums">
                              {fmt(eq.price)} 靈石
                            </span>
                            {owned ? (
                              <GameBtn size="sm" disabled>
                                已擁有
                              </GameBtn>
                            ) : (
                              <GameBtn
                                size="sm"
                                variant="gold"
                                disabled={!canAfford}
                                onClick={() => setPendingBuyEq(eq)}
                              >
                                購買裝備
                              </GameBtn>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 下一境界新增神兵預覽 */}
              {nextRealm && (
                <div className="rounded-xl border border-[#2f3c4f] bg-[#0b1016] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-[#1e2836] pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#cbd5e1]">
                      <Lock className="w-3.5 h-3.5 text-[#f3d473]" />
                      <span>下一境界解鎖預覽 ·【{nextRealm.name}期】新增神兵</span>
                    </div>
                    <span className="text-[11px] text-[#8b9bb0] tabular-nums">
                      共 {nextRealmGear.length} 件
                    </span>
                  </div>

                  {nextRealmGear.length === 0 ? (
                    <div className="text-[11px] text-[#64748b] py-2 text-center">
                      {nextRealm.name}期在此部位無新增神兵，可切換至「全部裝備」預覽其他部位。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {nextRealmGear.map((eq) => (
                        <div
                          key={`preview_eq_${eq.id}`}
                          className="flex flex-col justify-between gap-1.5 rounded-lg border border-dashed border-[#2c3849] bg-[#111720]/70 p-2.5 opacity-85"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-bold text-[#e2e8f0] truncate">
                                {eq.name}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#2f3c4d] bg-[#161e29] text-[#94a3b8] leading-none shrink-0">
                                {SLOT_LABEL[eq.slot]}
                              </span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#d4af37]/40 bg-[#241d0c] text-[#f3d473] shrink-0 leading-none">
                              {nextRealm.name}期解鎖
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94a3b8] tabular-nums">
                            基礎戰力 <span className="text-[#60a5fa] font-semibold">+{fmt(eq.pow)}</span>
                            {' · '}
                            <span className="text-emerald-400/90">
                              {formatEffectDesc(eq.eff, eq.val)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#f3d473]/85 font-semibold tabular-nums">
                            售價 {fmt(eq.price)} 靈石
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'sell' &&
            (sellEntries.length === 0 ? (
              <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] py-10 px-4 text-center text-xs text-[#8b9bb0]">
                目前行囊中沒有可出售的靈草、靈材、丹藥或閒置裝備。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {sellEntries.map((entry) => {
                  const entryId = `${entry.kind}_${entry.key}`;
                  const rawInput = sellInputs[entryId];
                  const parsed = rawInput === undefined || rawInput === '' ? 1 : Number(rawInput);
                  const safeQty = Math.max(
                    1,
                    Math.min(entry.count, Number.isFinite(parsed) ? Math.floor(parsed) : 1)
                  );
                  const displayInput = rawInput === '' ? '' : String(safeQty);

                  const setQty = (next: number) => {
                    const clamped = Math.max(1, Math.min(entry.count, Math.floor(next)));
                    setSellInputs((prev) => ({ ...prev, [entryId]: String(clamped) }));
                  };

                  const totalGain = safeQty * entry.unitPrice;
                  const atMin = safeQty <= 1;
                  const atMax = safeQty >= entry.count;

                  return (
                    <div
                      key={entryId}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#232d3a] bg-[#0e1319] p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#e2e8f0] truncate">
                            {entry.name}
                          </span>
                          <span className="text-xs font-bold text-[#4ade80] tabular-nums shrink-0">
                            持有 {fmt(entry.count)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-relaxed">
                          {entry.sub}
                        </p>
                      </div>

                      {/* 自訂數量選擇列 */}
                      <div className="space-y-2 pt-2 border-t border-[#1e2632]">
                        <div className="grid grid-cols-[auto_auto_auto_minmax(44px,1fr)_auto_auto_auto] items-center gap-1">
                          <button
                            type="button"
                            disabled={atMin}
                            onClick={() => setQty(1)}
                            className="h-7 px-1.5 rounded-md border border-[#2c3849] bg-[#161e29] text-[11px] font-bold text-[#cbd5e1] disabled:opacity-40 active:scale-95"
                          >
                            MIN
                          </button>
                          <button
                            type="button"
                            disabled={atMin}
                            onClick={() => setQty(safeQty - 10)}
                            className="h-7 px-1.5 rounded-md border border-[#2c3849] bg-[#161e29] text-[11px] font-bold text-[#cbd5e1] tabular-nums disabled:opacity-40 active:scale-95"
                          >
                            -10
                          </button>
                          <button
                            type="button"
                            disabled={atMin}
                            onClick={() => setQty(safeQty - 1)}
                            className="h-7 px-1.5 rounded-md border border-[#2c3849] bg-[#161e29] text-[11px] font-bold text-[#cbd5e1] tabular-nums disabled:opacity-40 active:scale-95"
                          >
                            -1
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`${entry.name}販賣數量`}
                            value={displayInput}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/[^\d]/g, '');
                              if (digits === '') {
                                setSellInputs((prev) => ({ ...prev, [entryId]: '' }));
                                return;
                              }
                              const num = Math.max(
                                1,
                                Math.min(entry.count, parseInt(digits, 10) || 1)
                              );
                              setSellInputs((prev) => ({ ...prev, [entryId]: String(num) }));
                            }}
                            onBlur={() => {
                              setSellInputs((prev) => ({ ...prev, [entryId]: String(safeQty) }));
                            }}
                            className="h-7 w-full min-w-0 rounded-md border border-[#334155] bg-[#090d12] px-1.5 text-center text-xs font-bold text-[#f3d473] tabular-nums focus:border-[#d4af37] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => setQty(safeQty + 1)}
                            className="h-7 px-1.5 rounded-md border border-[#2c3849] bg-[#161e29] text-[11px] font-bold text-[#cbd5e1] tabular-nums disabled:opacity-40 active:scale-95"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => setQty(safeQty + 10)}
                            className="h-7 px-1.5 rounded-md border border-[#2c3849] bg-[#161e29] text-[11px] font-bold text-[#cbd5e1] tabular-nums disabled:opacity-40 active:scale-95"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => setQty(entry.count)}
                            className="h-7 px-1.5 rounded-md border border-[#d4af37]/50 bg-[#251f0f] text-[11px] font-bold text-[#f3d473] disabled:opacity-40 active:scale-95"
                          >
                            MAX
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#8b9bb0] tabular-nums">
                            單價 <span className="text-[#f3d473]">{fmt(entry.unitPrice)}</span> 靈石
                          </span>
                          <GameBtn
                            size="sm"
                            variant="gold"
                            disabled={safeQty <= 0 || entry.count <= 0}
                            onClick={() => {
                              onSellItem(entry.kind, entry.key, safeQty, entry.unitPrice, entry.name);
                              const remain = entry.count - safeQty;
                              setSellInputs((prev) => ({
                                ...prev,
                                [entryId]: String(remain > 0 ? Math.min(safeQty, remain) : 1),
                              }));
                            }}
                          >
                            販賣 ×{fmt(safeQty)} (+{fmt(totalGain)})
                          </GameBtn>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
        </PanelCard>
      </div>

      {/* 購買神兵確認視窗 */}
      {pendingBuyEq && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="確認購買裝備"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#d4af37]/60 bg-[#141a22] p-5 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-[#232d3a] pb-2.5">
              <div>
                <div className="text-[11px] text-[#8b9bb0]">
                  {SLOT_FULL_LABEL[pendingBuyEq.slot]} · {db.realms[pendingBuyEq.r]?.name || '練氣'}期以上
                </div>
                <h3 className="text-base font-bold text-[#f3d473] mt-0.5">
                  確認購買【{pendingBuyEq.name}】
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingBuyEq(null)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white active:scale-90"
                aria-label="關閉購買確認"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#232d3a] bg-[#0e1319] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8b9bb0]">基礎戰力加成</span>
                <span className="font-bold text-[#60a5fa] tabular-nums">
                  +{fmt(pendingBuyEq.pow)}
                  {currentForPending ? `（現裝：${fmt(currentForPending.pow)}）` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8b9bb0]">裝備專屬特效</span>
                <span className="font-bold text-emerald-400 tabular-nums">
                  {formatEffectDesc(pendingBuyEq.eff, pendingBuyEq.val)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#1e2632] pt-2">
                <span className="text-[#8b9bb0]">購買價格</span>
                <span className="font-bold text-[#f3d473] tabular-nums">
                  {fmt(pendingBuyEq.price)} 靈石
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8b9bb0]">購後剩餘靈石</span>
                <span className="font-bold text-[#cbd5e1] tabular-nums">
                  {fmt(Math.max(0, G.stone - pendingBuyEq.price))} 靈石
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <GameBtn onClick={() => setPendingBuyEq(null)}>取消</GameBtn>
              <GameBtn
                variant="gold"
                disabled={G.stone < pendingBuyEq.price}
                onClick={() => {
                  const targetId = pendingBuyEq.id;
                  setPendingBuyEq(null);
                  onBuyOrEquipGear(targetId);
                }}
              >
                確認購買並裝備
              </GameBtn>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
