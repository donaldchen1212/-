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
      aria-label="電腦版側邊導覽"
      className="hidden md:flex shrink-0 border-r border-[#232d3a] bg-[#0e1319] select-none"
    >
      {/* 最左側：主選單（5 大主分類） */}
      <nav
        aria-label="主功能選單"
        className="w-[78px] shrink-0 border-r border-[#1f2937] bg-[#0b1016] overflow-y-auto py-3 px-2 flex flex-col gap-1.5"
      >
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
                }
              }}
              aria-current={isHubActive ? 'true' : undefined}
              className={`relative w-full py-2.5 px-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs transition-colors active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d473]/70 ${
                isHubActive
                  ? 'bg-[#241d0b] text-[#f3d473] border-[#d4af37]/75 font-bold shadow-sm'
                  : 'bg-[#121821] text-[#94a3b8] border-[#1f2937] hover:text-[#e2e8f0] hover:border-[#334155] font-medium'
              }`}
            >
              {isHubActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-[#f3d473]"
                />
              )}
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  isHubActive ? 'text-[#f3d473]' : 'text-[#64748b]'
                }`}
              />
              <span className="leading-none">{hub.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 主選單右側：分頁副選單 */}
      <nav
        aria-label={`${currentHub.label}分頁副選單`}
        className="w-[136px] lg:w-[148px] shrink-0 bg-[#0e1319] overflow-y-auto py-3 px-2.5 flex flex-col gap-1.5"
      >
        <div className="px-1.5 pb-2 mb-0.5 border-b border-[#1f2937] text-[11px] font-bold tracking-wider text-[#94a3b8]">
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
              className={`w-full min-h-[38px] px-2.5 py-2 rounded-xl border flex items-center gap-2 text-xs transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d473]/70 ${
                isActive
                  ? 'bg-[#1f2836] text-[#f3d473] border-[#d4af37]/70 font-bold shadow-sm'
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
      </nav>
    </aside>
  );
};
