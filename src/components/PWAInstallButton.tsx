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
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97757]/35 bg-[#D97757]/10 px-3 py-1.5 text-xs font-medium text-[#C66242] transition-colors hover:bg-[#D97757]/20 dark:border-[#D97757]/40 dark:text-[#E59277] dark:hover:bg-[#D97757]/20 whitespace-nowrap shrink-0"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DA] px-3 py-1.5 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F3F1EA] dark:border-[#3A3832] dark:text-[#F0EEE6] dark:hover:bg-[#292824] whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-6 shadow-xl dark:border-[#3A3832] dark:bg-[#292824]">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Install Vesper on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="rounded-lg p-1 text-[#6E6B63] hover:bg-[#F3F1EA] dark:text-[#A39F95] dark:hover:bg-[#3A3832]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#6E6B63] dark:text-[#A39F95]">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#D97757] py-2 text-xs font-medium text-white hover:bg-[#C66242]"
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
