import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-[74px] left-3 z-40 flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-[#1c1917]/95 px-2.5 py-1 text-[11px] font-medium text-amber-300 shadow-lg backdrop-blur-sm">
      <WifiOff className="w-3 h-3 shrink-0" />
      <span>離線修行模式（已啟用本機快取）</span>
    </div>
  );
};
