import { useState } from 'react';
import { Check, Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact';
}

export function PWAInstallButton({ variant = 'default' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded-md whitespace-nowrap shrink-0">
        <Check className="w-3.5 h-3.5" />
        App Installed
      </div>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'compact'
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/10 border border-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#131A26] hover:bg-[#1A2435] border border-cyan-400/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5 text-cyan-400" />
        {isIOS ? 'Install on iOS' : 'Install App'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md bg-[#0E121A] border border-white/12 rounded-lg p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="install-guide-title"
                  className="font-display text-lg font-semibold text-slate-100"
                >
                  {isIOS ? 'Install Aether Audio on iPhone / iPad' : 'Install Aether Audio as an App'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Runs standalone with full offline caching and local audio playback.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
                <li>
                  Tap the <strong className="text-slate-100">Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-slate-100">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-slate-100">Add</strong> to launch Aether Audio fullscreen offline.
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-300">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-cyan-400">Chrome / Edge / Brave (Desktop &amp; Android)</div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Open the published app link in its own browser tab, then click the{' '}
                    <strong className="text-slate-100">Install</strong> icon in the address bar (or menu →{' '}
                    <strong className="text-slate-100">Install Aether Audio</strong>).
                  </p>
                </div>
                <div className="space-y-1 pt-2 border-t border-white/8">
                  <div className="text-xs font-medium text-cyan-400">Safari (iPhone / iPad / macOS)</div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    On iOS tap <strong className="text-slate-100">Share → Add to Home Screen</strong>. On macOS
                    choose <strong className="text-slate-100">File → Add to Dock</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 rounded-md transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
