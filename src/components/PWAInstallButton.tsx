import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { triggerHaptic } from '../utils/haptics';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          triggerHaptic('tap');
          void install();
        }}
        className="flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#e8c65a] to-[#b88f1f] px-3 py-1.5 text-xs font-bold text-[#101318] shadow-sm active:scale-95 transition-transform whitespace-nowrap shrink-0 min-h-[36px]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? '安裝App' : '安裝至桌面/手機'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            setShowIOSGuide(true);
          }}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-[#d4af37]/50 bg-[#1e2631] px-2.5 py-1.5 text-xs font-medium text-[#f3d473] active:scale-95 transition-transform whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>安裝App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center bg-black/80 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#d4af37]/60 bg-[#161c24] p-5 shadow-2xl pb-safe">
              <h3 className="text-base font-bold text-[#f3d473]">在 iPhone / iPad 安裝《修仙錄》</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#cbd5e1]">
                1. 點擊 Safari 瀏覽器底部或頂部的 <strong>分享</strong> 按鈕。
                <br />
                2. 往下滑動並選擇 <strong>「加入主畫面」</strong>。
                <br />
                3. 完成後即可全螢幕開啟，並支援飛航模式 100% 離線遊玩。
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setShowIOSGuide(false);
                }}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-gradient-to-b from-[#e8c65a] to-[#b88f1f] text-sm font-bold text-[#101318] active:scale-95 transition-transform"
              >
                我知道了
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
