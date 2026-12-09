import React from 'react';
import {
  Award,
  Backpack,
  BookOpen,
  Castle,
  Compass,
  Flag,
  Flame,
  FlaskConical,
  Heart,
  Home,
  Map as MapIcon,
  Mountain,
  PawPrint,
  ScrollText,
  ShoppingBag,
  Sprout,
  Sword,
  Swords,
  Trophy,
} from 'lucide-react';
import type { PageTab } from '../game/types';

export interface NavSubTab {
  id: PageTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavHub {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tabs: NavSubTab[];
}

export const NAV_HUBS: NavHub[] = [
  {
    id: 'cult-hub',
    label: '修煉',
    icon: Flame,
    tabs: [
      { id: 'cult', label: '修煉突破', icon: Flame },
      { id: 'bag', label: '儲物袋', icon: Backpack },
      { id: 'rank', label: '九州仙榜', icon: Trophy },
      { id: 'ach', label: '成就碑林', icon: Award },
    ],
  },
  {
    id: 'gear-hub',
    label: '戰備',
    icon: Swords,
    tabs: [
      { id: 'gear', label: '神兵煉器', icon: Sword },
      { id: 'skill', label: '功法參悟', icon: BookOpen },
      { id: 'pet', label: '萬獸靈寵', icon: PawPrint },
      { id: 'partner', label: '仙侶道侶', icon: Heart },
    ],
  },
  {
    id: 'home-hub',
    label: '洞府',
    icon: Home,
    tabs: [
      { id: 'home', label: '洞府建築', icon: Home },
      { id: 'farm', label: '靈藥園', icon: Sprout },
      { id: 'alchemy', label: '地火煉丹', icon: FlaskConical },
    ],
  },
  {
    id: 'sect-hub',
    label: '宗門',
    icon: Flag,
    tabs: [
      { id: 'sect', label: '宗門大殿', icon: Flag },
      { id: 'sectTask', label: '宗門任務', icon: ScrollText },
      { id: 'tourney', label: '門派演武', icon: Swords },
      { id: 'map', label: '九州輿圖', icon: MapIcon },
    ],
  },
  {
    id: 'explore-hub',
    label: '歷練',
    icon: Compass,
    tabs: [
      { id: 'adventure', label: '九州秘境', icon: Compass },
      { id: 'tower', label: '鎮妖塔', icon: Castle },
      { id: 'dungeon', label: '古修地宮', icon: Mountain },
      { id: 'shop', label: '修仙坊市', icon: ShoppingBag },
    ],
  },
];
