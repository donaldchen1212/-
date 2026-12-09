import React from 'react';
import type { PageTab } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { NAV_HUBS } from './navConfig';

interface BottomNavProps {
  activeTab: PageTab;
  onSelectTab: (tab: PageTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const activeHub =
    NAV_HUBS.find((h) => h.tabs.some((t) => t.id === activeTab)) || NAV_HUBS[0];
  const [selectedHubId, setSelectedHubId] = React.useState<string>(activeHub.id);

  React.useEffect(() => {
    setSelectedHubId(activeHub.id);
  }, [activeHub.id]);

  const displayedHub = NAV_HUBS.find((h) => h.id === selectedHubId) || activeHub;
  const subColsClass =
    displayedHub.tabs.length === 4
      ? 'grid-cols-4'
      : displayedHub.tabs.length === 3
        ? 'grid-cols-3'
        : 'grid-cols-2';

  return (
    <div className="md:hidden shrink-0 z-30 bg-[#10151c]/95 backdrop-blur-md border-t border-[#263241] pb-safe">
      {/* Thumb-Zone Sub-Tab Switcher (only changes page when a sub-tab is explicitly tapped) */}
      <div className={`grid ${subColsClass} gap-1 px-2 pt-2 pb-1`}>
        {displayedHub.tabs.map((sub) => {
          const active = activeTab === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onSelectTab(sub.id);
              }}
              className={`min-h-[34px] px-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 whitespace-nowrap truncate ${
                active
                  ? 'bg-[#2a2310] text-[#f3d473] border border-[#d4af37]/70'
                  : 'bg-[#171f29] text-[#8b9bb0] border border-[#25303e]'
              }`}
            >
              {sub.label}
            </button>
          );
        })}
      </div>

      {/* 5-Slot Primary Bottom Navigation (switches sub-tab group only, never auto-jumps pages) */}
      <nav className="grid grid-cols-5 h-[54px] items-center px-1">
        {NAV_HUBS.map((hub) => {
          const Icon = hub.icon;
          const isSelected = displayedHub.id === hub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setSelectedHubId(hub.id);
              }}
              className={`flex flex-col items-center justify-center h-full rounded-xl active:scale-90 transition-transform ${
                isSelected ? 'text-[#f3d473]' : 'text-[#7e8ea3]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isSelected ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
              <span className={`text-[10px] mt-0.5 ${isSelected ? 'font-bold' : 'font-medium'}`}>
                {hub.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
