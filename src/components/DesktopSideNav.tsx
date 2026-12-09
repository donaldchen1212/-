import React from 'react';
import type { PageTab } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { NAV_HUBS } from './navConfig';

interface DesktopSideNavProps {
  activeTab: PageTab;
  onSelectTab: (tab: PageTab) => void;
}

export const DesktopSideNav: React.FC<DesktopSideNavProps> = ({ activeTab, onSelectTab }) => {
  const currentHub =
    NAV_HUBS.find((h) => h.tabs.some((t) => t.id === activeTab)) || NAV_HUBS[0];

  return (
    <aside
      aria-label="主功能選單"
      className="hidden md:flex flex-col shrink-0 w-[13%] lg:w-[11%] xl:w-[10%] min-w-[132px] max-w-[172px] border-r border-[#232d3a] bg-[#0e1319] overflow-y-auto py-3 px-2 select-none"
    >
      {/* 5 大主分類（位置固定不跳動，與手機版一致） */}
      <div className="space-y-1.5">
        {NAV_HUBS.map((hub) => {
          const Icon = hub.icon;
          const isHubActive = currentHub.id === hub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                if (!isHubActive) {
                  onSelectTab(hub.tabs[0].id);
                } else {
                  const curIdx = hub.tabs.findIndex((t) => t.id === activeTab);
                  const next = hub.tabs[(curIdx + 1) % hub.tabs.length] || hub.tabs[0];
                  onSelectTab(next.id);
                }
              }}
              aria-expanded={isHubActive}
              className={`w-full min-h-[40px] px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 text-xs transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d473]/70 ${
                isHubActive
                  ? 'bg-[#241d0b] text-[#f3d473] border-[#d4af37]/75 font-bold shadow-sm'
                  : 'bg-[#121821] text-[#94a3b8] border-[#1f2937] hover:text-[#e2e8f0] hover:border-[#334155] font-medium'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isHubActive ? 'text-[#f3d473]' : 'text-[#64748b]'}`}
                />
                <span className="truncate">{hub.label}</span>
              </span>
              <span
                className={`text-[10px] tabular-nums shrink-0 ${
                  isHubActive ? 'text-[#f3d473]/90' : 'text-[#64748b]'
                }`}
              >
                {hub.tabs.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* 當前分類子頁面（僅顯示 3~4 項，精簡免捲動） */}
      <div className="mt-3 pt-3 border-t border-[#202935] space-y-1.5">
        <div className="px-1 text-[10px] font-bold tracking-wider text-[#64748b]">
          {currentHub.label}分頁
        </div>
        {currentHub.tabs.map((sub) => {
          const SubIcon = sub.icon;
          const isActive = activeTab === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onSelectTab(sub.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-xs transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d473]/70 ${
                isActive
                  ? 'bg-[#1f2836] text-[#f3d473] border-[#d4af37]/70 font-bold'
                  : 'bg-[#111720] text-[#8b9bb0] border-[#1c2430] hover:text-[#e2e8f0] hover:border-[#2f3c4e] font-medium'
              }`}
            >
              <SubIcon
                className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#f3d473]' : 'text-[#64748b]'}`}
              />
              <span className="truncate">{sub.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
