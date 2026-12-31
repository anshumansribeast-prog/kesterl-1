import { useState } from 'react';
import { Laptop, Share, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-3 py-1.5 text-xs font-medium text-[#7C3AED] transition-colors hover:bg-[#8B5CF6]/20 dark:border-[#8B5CF6]/40 dark:text-[#B9A2FF] dark:hover:bg-[#8B5CF6]/20 whitespace-nowrap shrink-0"
      >
        <Laptop className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:border-[#252D40] dark:text-[#F5F7FF] dark:hover:bg-[#101525] whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 lg:backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-6 shadow-xl dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Install Vesper on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="rounded-lg p-1 text-[#526079] hover:bg-[#EEF2F9] dark:text-[#929AAF] dark:hover:bg-[#252D40]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#526079] dark:text-[#929AAF]">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#8B5CF6] py-2 text-xs font-medium text-white hover:bg-[#7C3AED]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
