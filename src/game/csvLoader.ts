import type { EffectKey, GameDB } from './types';

export const CSV_FILES = [
  '01_realms_config.csv',
  '02_breakthrough_rules.csv',
  '03_equipment.csv',
  '04_skills.csv',
  '05_home_buildings.csv',
  '06_farm_and_alchemy.csv',
  '07_pets.csv',
  '08_partners.csv',
  '09_sects.csv',
  '10_city_war.csv',
  '11_adventures.csv',
  '12_demon_tower_and_dungeons.csv',
  '13_market_shop.csv',
  '14_immortal_ranking.csv',
  '15_origins.csv',
  '16_random_events.csv',
  '17_achievements.csv',
  '18_rival_duels.csv',
] as const;

type CsvRow = Record<string, string>;

export function parseCSV(text: string): CsvRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const obj: CsvRow = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] !== undefined ? cols[i] : '';
    });
    return obj;
  });
}

function num(str: string | number | undefined): number {
  if (typeof str === 'number') return Number.isFinite(str) ? str : 0;
  const m = String(str || '')
    .replace(/,/g, '')
    .match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

function pct(str: string | undefined): number {
  const m = String(str || '').match(/-?\d+(\.\d+)?(?=%)/);
  return m ? parseFloat(m[0]) / 100 : 0;
}

function col(row: CsvRow | undefined, keysStr: string, fallbackIdx: number): string {
  if (!row) return '';
  for (const k of keysStr.split('|')) {
    const found = Object.keys(row).find((h) => h.includes(k));
    if (found !== undefined && row[found] !== '') return row[found];
  }
  const vals = Object.values(row);
  return vals[fallbackIdx] !== undefined ? vals[fallbackIdx] : '';
}

export function mapEff(str: string | undefined): EffectKey {
  if (!str) return 'none';
  if (str === 'crit' || str.includes('暴擊率')) return 'crit';
  if (str === 'critDmg' || str.includes('暴擊傷害') || str.includes('暴傷')) return 'critDmg';
  if (str === 'lifesteal' || str.includes('吸血')) return 'lifesteal';
  if (str === 'dodge' || str.includes('閃避')) return 'dodge';
  if (str === 'reflect' || str.includes('反傷')) return 'reflect';
  if (str === 'qiBonus' || str.includes('吐納')) return 'qiBonus';
  if (str === 'stoneBonus' || str.includes('靈石') || str.includes('秘境掉落')) return 'stoneBonus';
  if (str === 'dualBonus' || str.includes('雙修')) return 'dualBonus';
  if (str === 'offlineBonus' || str.includes('離線')) return 'offlineBonus';
  if (str === 'armorBreak' || str.includes('破甲')) return 'armorBreak';
  if (str === 'btBonus' || str.includes('突破')) return 'btBonus';
  if (str === 'failReduce' || str.includes('心魔') || str.includes('失敗')) return 'failReduce';
  if (str === 'herbBonus' || str.includes('靈草') || str.includes('採集')) return 'herbBonus';
  if (str === 'ageBonus' || str.includes('壽元')) return 'ageBonus';
  if (str === 'regen' || str.includes('回血')) return 'regen';
  if (str === 'alchemyBonus' || str.includes('煉丹') || str.includes('雙倍出丹')) return 'alchemyBonus';
  if (str === 'bondBonus' || str.includes('好感') || str.includes('光環')) return 'bondBonus';
  if (str === 'homeBonus' || str.includes('洞府')) return 'homeBonus';
  if (str === 'sectBonus' || str.includes('稅收') || str.includes('貢獻')) return 'sectBonus';
  if (str === 'allLuck' || str.includes('氣運')) return 'allLuck';
  if (str === 'allStat' || str.includes('全戰力') || str.includes('全屬性')) return 'allStat';
  return 'none';
}

function parseBonuses(str: string): Array<{ eff: EffectKey; val: number }> {
  if (!str) return [];
  return str
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => ({
      eff: mapEff(part),
      val: pct(part),
    }))
    .filter((b) => b.eff !== 'none' && b.val !== 0);
}

const REALM_NAMES = ['練氣', '築基', '金丹', '元嬰', '化神', '煉虛', '合體', '大乘', '渡劫', '真仙'];

function parseRealmFromText(txt: string): number {
  for (let i = 0; i < REALM_NAMES.length; i++) {
    if (txt.includes(REALM_NAMES[i])) return i;
  }
  return 0;
}

export async function loadAllCSVs(
  onProgress?: (done: number, total: number, file: string) => void
): Promise<GameDB> {
  const RAW: Record<string, CsvRow[]> = {};
  let done = 0;

  for (const file of CSV_FILES) {
    try {
      const res = await fetch(`./${file}`);
      if (res.ok) {
        RAW[file] = parseCSV(await res.text());
      } else {
        RAW[file] = [];
      }
    } catch {
      RAW[file] = [];
    }
    done++;
    onProgress?.(done, CSV_FILES.length, file);
  }

  return buildGameDataFromCSV(RAW);
}

export function buildGameDataFromCSV(RAW: Record<string, CsvRow[]>): GameDB {
  // 02_breakthrough_rules.csv: only rows where 規則類型 === 突破機率
  const btMap: Record<number, { rate: number; decay: number; min: number }> = {};
  (RAW['02_breakthrough_rules.csv'] || [])
    .filter((r) => col(r, '規則類型', 0).includes('突破機率'))
    .forEach((r) => {
      const id = num(col(r, '對應境界ID', 3));
      btMap[id] = {
        rate: pct(col(r, '基礎數值/起始機率', 4)) || 0.5,
        decay: Math.abs(pct(col(r, '遞增或遞減幅度', 5))) || 0.02,
        min: pct(col(r, '上限/上限說明', 6)) || 0.02,
      };
    });

  // 01_realms_config.csv
  const realms = (RAW['01_realms_config.csv'] || []).map((r) => {
    const id = num(col(r, '大境界ID', 0));
    const bt = btMap[id] || { rate: 0.5, decay: 0.02, min: 0.02 };
    return {
      id,
      name: col(r, '大境界名稱', 1) || '練氣',
      baseQi: num(col(r, '一層基礎突破靈氣', 2)) || 4000,
      qiMult: num(col(r, '每小層突破靈氣遞增倍率', 3)) || 1.18,
      age: num(col(r, '大境界基礎壽元上限', 4)) || 180,
      basePow: num(col(r, '一層基礎戰力', 5)) || 25,
      peakMult: num(col(r, '大圓滿(第十層)戰力額外倍率', 6)) || 1.25,
      btRate: bt.rate,
      btDecay: bt.decay,
      btMin: bt.min,
    };
  });

  // 15_origins.csv
  const roots = (RAW['15_origins.csv'] || [])
    .filter((r) => col(r, '模組類型', 0).includes('靈根'))
    .map((r) => {
      const passiveStr = col(r, '專屬被動加成', 6);
      const bonuses = parseBonuses(passiveStr);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        w: num(col(r, '出現機率/選擇方式', 3)) || 1,
        qi: pct(col(r, '修煉吐納效率修正', 4)),
        eff: bonuses[0]?.eff || mapEff(passiveStr),
        val: bonuses[0]?.val || pct(passiveStr),
        bonuses,
        desc: `${col(r, '修煉吐納效率修正', 4)}｜${passiveStr}`,
      };
    });

  const origins = (RAW['15_origins.csv'] || [])
    .filter((r) => col(r, '模組類型', 0).includes('出身'))
    .map((r) => {
      const passiveStr = col(r, '專屬被動加成', 6);
      const bonuses = parseBonuses(passiveStr);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        raw: col(r, '開局自帶物資', 5),
        eff: bonuses[0]?.eff || mapEff(passiveStr),
        val: bonuses[0]?.val || pct(passiveStr),
        bonuses,
        desc: `${col(r, '開局自帶物資', 5)}｜${passiveStr}`,
      };
    });

  // 03_equipment.csv
  const equipments = (RAW['03_equipment.csv'] || []).map((r) => {
    const slotTxt = col(r, '裝備部位', 2);
    const codeTxt = col(r, '特殊效果代碼', 4);
    const styleTxt = col(r, '特殊效果流派', 3);
    return {
      id: col(r, '裝備ID', 0),
      name: col(r, '裝備名稱', 1),
      slot: (slotTxt.includes('武') ? 'weapon' : slotTxt.includes('防') ? 'armor' : 'relic') as
        | 'weapon'
        | 'armor'
        | 'relic',
      eff: mapEff(codeTxt) !== 'none' ? mapEff(codeTxt) : mapEff(styleTxt),
      val: num(col(r, '特殊效果數值(%)', 5)) / 100,
      r: num(col(r, '適用境界ID', 6)),
      pow: num(col(r, '基礎戰力加成', 7)),
      price: num(col(r, '坊市購買靈石價格', 8)),
    };
  });

  // 04_skills.csv
  const skills = (RAW['04_skills.csv'] || []).map((r) => {
    const reqStr = col(r, '前置功法解鎖條件', 6);
    const reqMatch = reqStr.match(/(sk_\d+)\D*(\d+)/);
    const codeTxt = col(r, '效果代碼', 4);
    const styleTxt = col(r, '專屬流派', 3);
    const resStr = col(r, '被動高效倍率/滿級永久共鳴', 12);
    return {
      id: col(r, '功法ID', 0),
      name: col(r, '功法名稱', 1),
      type: (col(r, '功法類型', 2).includes('主') ? 'active' : 'passive') as 'active' | 'passive',
      eff: mapEff(codeTxt) !== 'none' ? mapEff(codeTxt) : mapEff(styleTxt),
      r: num(col(r, '初始解鎖境界ID', 5)),
      req: reqStr,
      reqId: reqMatch ? reqMatch[1] : null,
      reqLv: reqMatch ? parseInt(reqMatch[2], 10) : 0,
      perR: num(col(r, '每大境界可升等級數', 7)) || 5,
      max: num(col(r, '功法最高等級上限', 8)) || 50,
      b: num(col(r, '1級常駐/主修效果(%)', 9)) / 100,
      inc: num(col(r, '每升1級增加效果(%)', 10)) / 100,
      res: pct(resStr),
      cost: num(col(r, '1級解鎖靈石', 13)) || 300,
      mult: num(col(r, '每級靈石遞增倍率', 14)) || 1.4,
      desc: col(r, '功法詳細說明', 15),
    };
  });

  // 05_home_buildings.csv
  const buildings = (RAW['05_home_buildings.csv'] || []).map((r) => {
    const b1Str = col(r, '1級基礎效果', 7);
    const bIncStr = col(r, '每升1級增加效果', 8);
    const isPct = b1Str.includes('%');
    return {
      id: col(r, '建築ID', 0),
      name: col(r, '建築名稱', 1),
      coreCode: col(r, '核心功能代碼', 3),
      r: num(col(r, '初始解鎖境界ID', 4)),
      perR: num(col(r, '每大境界可升等級數', 5)) || 5,
      max: num(col(r, '建築最高等級上限', 6)) || 50,
      b: (num(b1Str) || 1) / (isPct ? 100 : 1),
      inc: (num(bIncStr) || 0.5) / (isPct ? 100 : 1),
      cost: num(col(r, '1級解鎖/升級基礎靈石', 9)) || 120,
      mult: num(col(r, '每級靈石遞增倍率', 10)) || 1.45,
      desc: col(r, '建築詳細說明', 11),
    };
  });

  // 06_farm_and_alchemy.csv — Seeds
  const seeds = (RAW['06_farm_and_alchemy.csv'] || [])
    .filter((r) => col(r, '項目類型', 0).includes('種子'))
    .map((r) => {
      const unlockStr = col(r, '解鎖條件', 3);
      const bldMatch = unlockStr.match(/(\d+)\s*級/);
      const yieldStr = col(r, '收成產出', 7);
      const herbMatch = yieldStr.match(/收成\s*(\d+)\s*株/);
      const matMatch = yieldStr.match(/\+1[朵株根顆枚]([^(\s+]+)/);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        r: parseRealmFromText(unlockStr),
        bldLv: bldMatch ? parseInt(bldMatch[1], 10) : 1,
        cost: num(col(r, '種子成本', 4)),
        sec: num(col(r, '成熟時間', 5)) || 60,
        herb: herbMatch ? parseInt(herbMatch[1], 10) : num(yieldStr) || 15,
        mat: matMatch ? matMatch[1].trim() : '無',
        sellPrice: num(col(r, '坊市出售單價', 8)),
        desc: yieldStr,
      };
    });

  // 06_farm_and_alchemy.csv — Pills
  const pills = (RAW['06_farm_and_alchemy.csv'] || [])
    .filter((r) => col(r, '項目類型', 0).includes('煉丹配方'))
    .map((r) => {
      const id = col(r, '項目ID', 1);
      const unlockStr = col(r, '解鎖條件', 3);
      const bldMatch = unlockStr.match(/(\d+)\s*級/);
      const matStr = col(r, '種子成本/單顆煉丹材料', 4);
      const herbMatch = matStr.match(/(\d+)\s*基礎靈草/);
      const stoneMatch = matStr.match(/(\d+)\s*靈石/);
      const specialParts = matStr
        .split('+')
        .map((s) => s.trim())
        .filter((s) => !s.includes('基礎靈草') && !s.includes('靈石'));

      const effStr = col(r, '收成產出/單顆丹藥效果說明', 7);
      let eff = 'other';
      let val = 0;
      let capPerRealm = 0;
      let capLife = 0;

      if (effStr.includes('成功率')) {
        eff = 'btBonus';
        val = pct(effStr);
      } else if (effStr.includes('走火入魔')) {
        eff = 'clearDemon';
        val = 1;
      } else if (effStr.includes('基礎戰力')) {
        eff = 'basePow';
        const m = effStr.match(/戰力\+(\d+)/);
        val = m ? parseInt(m[1], 10) : num(effStr);
        capPerRealm = 10;
      } else if (effStr.includes('壽元上限')) {
        eff = 'ageBonus';
        const m = effStr.match(/上限\+(\d+)/);
        val = m ? parseInt(m[1], 10) : num(effStr);
        const capM = effStr.match(/最多服用(\d+)顆/);
        capLife = capM ? parseInt(capM[1], 10) : 10;
      }

      return {
        id,
        name: col(r, '項目名稱', 2),
        r: parseRealmFromText(unlockStr),
        bldLv: bldMatch ? parseInt(bldMatch[1], 10) : 1,
        herb: herbMatch ? parseInt(herbMatch[1], 10) : 30,
        matRaw: specialParts
          .map((p) => {
            const m = p.match(/^(\d+)(.+)$/);
            return m ? `${m[2].trim()}×${m[1]}` : p;
          })
          .join('+'),
        stone: stoneMatch ? parseInt(stoneMatch[1], 10) : 30,
        sec: num(col(r, '成熟時間', 5)) || 30,
        rate: pct(col(r, '基礎煉丹成功率', 6)) || 0.7,
        eff,
        val,
        capPerRealm,
        capLife,
        sellPrice: num(col(r, '坊市出售單價', 8)),
        desc: effStr,
      };
    });

  // 07_pets.csv
  const pets = (RAW['07_pets.csv'] || []).map((r) => ({
    id: col(r, '靈寵ID', 0),
    name: col(r, '靈寵名稱', 1),
    tier: col(r, '靈寵品階', 2),
    r: num(col(r, '解鎖境界ID', 3)),
    cost: num(col(r, '馴服消耗靈石', 4)),
    perR: num(col(r, '每大境界可升等級數', 5)) || 4,
    max: num(col(r, '最高培養等級上限', 6)) || 40,
    pEff: mapEff(col(r, '被動常駐光環', 7)),
    pb: num(col(r, '被動1級數值(%)', 8)) / 100,
    pInc: num(col(r, '被動每級成長(%)', 9)) / 100,
    pow: num(col(r, '主動出戰1級戰力', 11)) || 4,
    powM: num(col(r, '每級戰力成長倍率', 12)) || 1.22,
    aEff: mapEff(col(r, '主動出戰神通', 13)),
    ab: num(col(r, '主動1級數值(%)', 14)) / 100,
    aInc: num(col(r, '主動每級成長(%)', 15)) / 100,
    feed: num(col(r, '1級餵養靈石', 17)) || 60,
    fMult: num(col(r, '每級靈石遞增倍率', 18)) || 1.36,
    desc: col(r, '靈寵詳細說明', 19),
  }));

  // 08_partners.csv
  const partners = (RAW['08_partners.csv'] || []).map((r) => ({
    id: col(r, '道侶ID', 0),
    name: col(r, '道侶姓名', 1),
    title: col(r, '出身稱號', 2),
    r: num(col(r, '解鎖境界ID', 3)),
    cost: num(col(r, '結緣消耗靈石', 4)),
    gift: col(r, '偏好贈禮', 5),
    eff: mapEff(col(r, '被動常駐光環', 6)),
    b: num(col(r, '1級光環數值(%)', 7)) / 100,
    inc: num(col(r, '好感每級成長(%)', 8)) / 100,
    dualB: pct(col(r, '雙修修煉效率加成', 11)) || 0.3,
    dur: num(col(r, '雙修持續時間', 12)) || 120,
    cd: num(col(r, '雙修冷卻時間', 13)) || 300,
    perk: col(r, '本命道侶雙修特權', 10),
  }));

  // 09_sects.csv
  const sects = (RAW['09_sects.csv'] || [])
    .filter((r) => col(r, '模組類型', 0) === '十八宗門')
    .map((r) => {
      const aura1 = col(r, '晉升考核守關戰力/光環倍率', 5);
      const aura2 = col(r, '任務/俸祿/稅收分紅', 6);
      const bonuses = [...parseBonuses(aura1), ...parseBonuses(aura2)];
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        r: num(col(r, '解鎖境界ID', 3)),
        pop: 275 + num(col(r, '解鎖境界ID', 3)) * 3,
        eff: bonuses[0]?.eff || mapEff(aura1),
        val: bonuses[0]?.val || pct(aura1),
        bonuses,
        desc: `${aura1}｜${aura2}`,
      };
    });

  const sectRanks = (RAW['09_sects.csv'] || [])
    .filter((r) => col(r, '模組類型', 0) === '宗門職位')
    .map((r, idx) => {
      const guardStr = col(r, '晉升考核守關戰力/光環倍率', 5);
      const salStr = col(r, '任務/俸祿/稅收分紅', 6);
      const auraM = guardStr.match(/光環(\d+(?:\.\d+)?)倍/);
      const dailyM = salStr.match(/每日(\d+)任務/);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        r: num(col(r, '解鎖境界ID', 3)),
        cost: num(col(r, '晉升條件與扣除貢獻', 4)),
        guard: guardStr.includes('無考核') ? 0 : num(guardStr),
        sal: num(salStr),
        dailyMax: dailyM ? parseInt(dailyM[1], 10) : 3 + idx,
        armyMult: Number((1.05 + idx * 0.06).toFixed(2)),
        auraMult: auraM ? parseFloat(auraM[1]) : 1 + idx * 0.1,
        desc: salStr,
      };
    });

  const parseSectRankReq = (condStr: string): { reqRank: number; reqRankName: string } => {
    const table: Array<[RegExp, number, string]> = [
      [/代理掌門/, 9, '代理掌門'],
      [/一派掌門|掌門/, 10, '一派掌門'],
      [/太上/, 8, '太上長老'],
      [/長老/, 7, '護法長老'],
      [/首座/, 6, '一峰首座'],
      [/真傳/, 5, '真傳弟子'],
      [/核心/, 4, '核心弟子'],
      [/執事/, 3, '內門執事'],
      [/內門/, 2, '內門弟子'],
      [/外門/, 1, '外門弟子'],
      [/記名/, 0, '記名弟子'],
    ];
    for (const [re, idx, fallbackName] of table) {
      if (re.test(condStr)) {
        return {
          reqRank: idx,
          reqRankName: sectRanks[idx]?.name || fallbackName,
        };
      }
    }
    return { reqRank: 0, reqRankName: sectRanks[0]?.name || '記名弟子' };
  };

  const sectTasks = (RAW['09_sects.csv'] || [])
    .filter((r) => col(r, '模組類型', 0) === '宗門任務')
    .map((r) => {
      const condStr = col(r, '晉升條件與扣除貢獻', 4);
      const rw = col(r, '晉升考核守關戰力/光環倍率', 5).match(/\d+/g);
      const { reqRank, reqRankName } = parseSectRankReq(condStr);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        r: num(col(r, '解鎖境界ID', 3)),
        reqRank,
        reqRankName,
        lim: num(condStr) || 1,
        c: rw && rw[0] ? parseInt(rw[0], 10) : 20,
        s: rw && rw[1] ? parseInt(rw[1], 10) : 40,
        tag: col(r, '任務/俸祿/稅收分紅', 6),
      };
    });

  const tourneys = (RAW['09_sects.csv'] || [])
    .filter((r) => col(r, '模組類型', 0) === '宗門大比')
    .map((r) => {
      const condStr = col(r, '晉升條件與扣除貢獻', 4);
      const guardStr = col(r, '晉升考核守關戰力/光環倍率', 5);
      const rwStr = col(r, '任務/俸祿/稅收分紅', 6);
      const cM = rwStr.match(/(\d+)貢獻/);
      const sM = rwStr.match(/(\d+)靈石/);
      const powM = guardStr.match(/決賽戰力(\d+)/);
      const { reqRank, reqRankName } = parseSectRankReq(condStr);
      return {
        id: col(r, '項目ID', 1),
        name: col(r, '項目名稱', 2),
        r: num(col(r, '解鎖境界ID', 3)),
        reqRank,
        reqRankName,
        cd: num(condStr) || 14400,
        pow: powM ? parseInt(powM[1], 10) : 600,
        c: cM ? parseInt(cM[1], 10) : 600,
        s: sM ? parseInt(sM[1], 10) : 4500,
        aura: pct(rwStr) || 0.05,
        desc: rwStr,
      };
    });

  // 10_city_war.csv
  const cities = (RAW['10_city_war.csv'] || []).map((r) => {
    const taxRecStr = col(r, '稅收與募兵加成', 8);
    const recM = taxRecStr.match(/募兵\+?(\d+)/);
    const typeStr = col(r, '據點類型', 2);
    const ownerStr = col(r, '開局初始歸屬', 3);
    const rawDef = num(col(r, '基礎守軍戰力', 7)) || 200;
    const isBase = typeStr.includes('總壇');
    return {
      id: col(r, '據點ID', 0),
      name: col(r, '據點名稱', 1),
      type: (isBase ? 'base' : typeStr.includes('朝廷') ? 'royal' : 'city') as
        | 'base'
        | 'royal'
        | 'city',
      owner: ownerStr === '無主' || !ownerStr ? null : ownerStr,
      x: num(col(r, '地圖X座標', 4)),
      y: num(col(r, '地圖Y座標', 5)),
      adj: col(r, '相鄰連接據點', 6).split('|').filter(Boolean),
      def: isBase ? Math.round(520 + Math.max(0, rawDef - 450) * 0.22) : rawDef,
      tax: num(taxRecStr) || 1.0,
      rec: recM ? parseInt(recM[1], 10) : 1,
      eff: mapEff(col(r, '佔領全宗光環加成', 9)),
      val: pct(col(r, '佔領全宗光環加成', 9)),
      siege: pct(col(r, '每2小時動態攻城機率', 10)) || 0.3,
      desc: col(r, '佔領全宗光環加成', 9),
    };
  });

  // 11_adventures.csv
  const adventures = (RAW['11_adventures.csv'] || []).map((r) => {
    const ep = col(r, '單隻野怪戰力範圍', 8).match(/\d+/g);
    const sp = col(r, '多元機率戰利品池', 9).match(/(\d+)至(\d+)靈石/);
    const en = col(r, '遭遇敵人數', 7).match(/\d+/g);
    return {
      id: col(r, '秘境ID', 0),
      name: col(r, '秘境名稱', 1),
      r: num(col(r, '適用境界ID', 2)),
      recPow: num(col(r, '推薦戰力', 3)),
      cd: num(col(r, '探索冷卻', 4)) || 60,
      cost: num(col(r, '準備盤纏', 5)),
      ambush: pct(col(r, '基礎遇怪率', 6)) || 0.4,
      minE: en ? parseInt(en[0], 10) : 1,
      maxE: en && en[1] ? parseInt(en[1], 10) : 2,
      ePow: [ep ? parseInt(ep[0], 10) : 20, ep && ep[1] ? parseInt(ep[1], 10) : 35] as [
        number,
        number,
      ],
      s: [sp ? parseInt(sp[1], 10) : 20, sp ? parseInt(sp[2], 10) : 45] as [number, number],
      poolDesc: col(r, '多元機率戰利品池', 9),
    };
  });

  // 12_demon_tower_and_dungeons.csv
  const towers = (RAW['12_demon_tower_and_dungeons.csv'] || [])
    .filter((r) => col(r, '模組類型', 0).includes('鎮妖塔'))
    .map((r) => {
      const enemyStr = col(r, '敵方陣容與戰力配置', 5);
      const parts = enemyStr.split('|');
      const p = (parts[0] || '').match(/\d+/g);
      const rwStr = col(r, '通關核心重賞/掃蕩獎勵', 6);
      const sweepPart = rwStr.split('|')[1] || rwStr;
      const sweepSM = sweepPart.match(/(\d+)靈石/);
      const sweepFM = sweepPart.match(/強化石[×x*](\d+)/);
      return {
        r: num(col(r, '適用境界ID', 3)),
        name: col(r, '項目名稱', 2),
        minP: p && p[0] ? parseInt(p[0], 10) : 30,
        maxP: p && p[1] ? parseInt(p[1], 10) : 210,
        f5: parts[1] || '',
        f10: parts[2] || '',
        sweepS: sweepSM ? parseInt(sweepSM[1], 10) : 400,
        sweepF: sweepFM ? parseInt(sweepFM[1], 10) : 2,
        fMat: sweepFM ? parseInt(sweepFM[1], 10) : 2,
      };
    });

  const dungeons = (RAW['12_demon_tower_and_dungeons.csv'] || [])
    .filter((r) => col(r, '模組類型', 0).includes('古修地宮'))
    .map((r) => ({
      id: col(r, '項目ID', 1),
      name: col(r, '項目名稱', 2),
      r: num(col(r, '適用境界ID', 3)),
      desc: col(r, '敵方陣容與戰力配置', 5),
      reward: col(r, '通關核心重賞/掃蕩獎勵', 6),
    }));

  // 13_market_shop.csv
  const shop = (RAW['13_market_shop.csv'] || []).map((r) => ({
    cat: col(r, '商品分類', 0),
    id: col(r, '商品ID', 1),
    name: col(r, '商品名稱', 2),
    r: num(col(r, '解鎖境界ID', 3)),
    priceRaw: col(r, '購買單價', 4),
    price: num(col(r, '購買單價', 4)),
    lim: num(col(r, '每日/生涯限購', 5)),
    lifeLim: col(r, '每日/生涯限購', 5).includes('生涯'),
    refId: col(r, '對應關聯道具ID', 6),
    desc: col(r, '商品詳細效果與經濟平衡說明', 7),
  }));

  // 14_immortal_ranking.csv
  const rankTop = (RAW['14_immortal_ranking.csv'] || [])
    .filter((r) => col(r, '榜單分區', 0) === '仙人榜')
    .map((r) => ({
      rank: num(col(r, '排名', 1)),
      id: col(r, '修士ID', 2),
      name: col(r, '修士名號', 3),
      sect: col(r, '所屬門派', 4),
      initPow: num(col(r, '開局初始戰力', 6)) || 25,
      maxPow: num(col(r, '90天巔峰戰力', 8)) || 10000,
      desc: col(r, '修士天賦與動態成長說明', 10),
    }));

  // 16_random_events.csv
  const events = (RAW['16_random_events.csv'] || []).map((r) => ({
    id: col(r, '事件ID', 0),
    title: col(r, '事件標題', 1),
    cond: col(r, '觸發條件', 2),
    text: col(r, '事件情境描述', 3),
    optA: col(r, '選項A', 4),
    resA: col(r, '選項A結果機率與效果', 5),
    optB: col(r, '選項B', 6),
    resB: col(r, '選項B結果機率與效果', 7),
  }));

  // 17_achievements.csv
  const achievements = (RAW['17_achievements.csv'] || []).map((r) => {
    const effStr = col(r, '永久被動屬性加成', 5);
    const bonuses = parseBonuses(effStr);
    return {
      cat: col(r, '成就分類', 0),
      id: col(r, '成就ID', 1),
      name: col(r, '成就名稱', 2),
      cond: col(r, '達成條件門檻', 3),
      title: col(r, '解鎖永久稱號', 4),
      eff: bonuses[0]?.eff || mapEff(effStr),
      val: bonuses[0]?.val || pct(effStr),
      bonuses,
      desc: effStr + '｜' + col(r, '成就碑林背景說明', 6),
    };
  });

  // 18_rival_duels.csv
  const rivalRules = (RAW['18_rival_duels.csv'] || []).map((r) => ({
    id: col(r, '規則ID', 0),
    name: col(r, '規則名稱', 1),
    cond: col(r, '觸發前提條件', 2),
    freq: col(r, '觸發頻率與UI呈現', 3),
    optA: col(r, '玩家可選互動A', 4),
    resA: col(r, '互動A結果結算', 5),
    optB: col(r, '玩家可選互動B', 6),
    resB: col(r, '互動B結果結算', 7),
    desc: col(r, '系統設計與江湖生態說明', 8),
  }));

  return {
    realms,
    roots,
    origins,
    equipments,
    skills,
    buildings,
    seeds,
    pills,
    pets,
    partners,
    sects,
    sectRanks,
    sectTasks,
    tourneys,
    cities,
    adventures,
    towers,
    dungeons,
    shop,
    rankTop,
    events,
    achievements,
    rivalRules,
  };
}
