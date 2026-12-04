import { useEffect, useRef, useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';

const SESSION_DURATION_MS = 5 * 60 * 60 * 1000; // 5 hours
const STORAGE_KEY = 'kestrel_session_start_time';

function getOrInitSessionStart(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const now = Date.now();
    if (raw) {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && now - parsed < SESSION_DURATION_MS) {
        return parsed;
      }
    }
    window.localStorage.setItem(STORAGE_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export function SessionResetTimer({ onResetSession }: { onResetSession?: () => void }) {
  const [startTime, setStartTime] = useState<number>(() => getOrInitSessionStart());
  const [timeLeftMs, setTimeLeftMs] = useState<number>(SESSION_DURATION_MS);
  const onResetSessionRef = useRef(onResetSession);

  useEffect(() => {
    onResetSessionRef.current = onResetSession;
  }, [onResetSession]);

  useEffect(() => {
    const updateTimer = () => {
      const now = Date.now();
      const elapsed = now - startTime;
      const remaining = SESSION_DURATION_MS - elapsed;
      if (remaining <= 0) {
        // Reset session window after 5 hours
        const newStart = Date.now();
        try {
          window.localStorage.setItem(STORAGE_KEY, String(newStart));
        } catch {
          // Ignore
        }
        setStartTime(newStart);
        setTimeLeftMs(SESSION_DURATION_MS);
        onResetSessionRef.current?.();
      } else {
        setTimeLeftMs(remaining);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  const hours = Math.floor(timeLeftMs / (1000 * 60 * 60));
  const minutes = Math.floor((timeLeftMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((timeLeftMs % (1000 * 60)) / 1000);

  const formatted = `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

  const handleManualReset = () => {
    const now = Date.now();
    try {
      window.localStorage.setItem(STORAGE_KEY, String(now));
    } catch {
      // Ignore
    }
    setStartTime(now);
    setTimeLeftMs(SESSION_DURATION_MS);
    if (onResetSession) {
      onResetSession();
    }
  };

  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
      <Clock className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
      <span className="font-mono tabular-nums">Resets in {formatted}</span>
      <button
        type="button"
        onClick={handleManualReset}
        title="Reset session window now"
        className="ml-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
      >
        <RefreshCw className="h-3 w-3" />
      </button>
    </div>
  );
}
