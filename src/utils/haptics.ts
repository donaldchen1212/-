const HAPTICS_KEY = 'xiuxian_haptics_v1';

export type HapticPattern = 'tap' | 'success' | 'ascend' | 'danger' | 'crit';

const PATTERNS: Record<HapticPattern, number[]> = {
  tap: [12],
  success: [28, 35, 55],
  ascend: [35, 45, 35, 45, 85],
  danger: [75, 40, 75],
  crit: [22, 18, 32],
};

export function isHapticsEnabled(): boolean {
  try {
    const v = localStorage.getItem(HAPTICS_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTICS_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function triggerHaptic(type: HapticPattern = 'tap'): void {
  if (!isHapticsEnabled()) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(PATTERNS[type]);
    } catch {
      // ignore unsupported environments
    }
  }
}
