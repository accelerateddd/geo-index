import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  HardDrive,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { QuizConfig, RevisionDeck } from '../types/quiz';
import {
  cacheUrlsWithProgress,
  clearOfflineDataCache,
  collectDecksOfflineUrls,
  collectUsCountiesOfflineUrls,
  getOfflinePackStatus,
  getOfflineStorageSummary,
  isOfflineCacheSupported,
} from '../utils/offlineCache';

interface OfflineModalProps {
  allQuizzes: QuizConfig[];
  decks: RevisionDeck[];
  isOnline: boolean;
  onClose: () => void;
  onStatusChange?: () => void;
}

export const OfflineModal: React.FC<OfflineModalProps> = ({
  allQuizzes,
  decks,
  isOnline,
  onClose,
  onStatusChange,
}) => {
  const [includeRoadsAndLakes, setIncludeRoadsAndLakes] = useState<boolean>(true);
  const [usStatus, setUsStatus] = useState<{ cached: number; total: number }>({
    cached: 0,
    total: 0,
  });
  const [decksStatus, setDecksStatus] = useState<{ cached: number; total: number }>({
    cached: 0,
    total: 0,
  });
  const [storageInfo, setStorageInfo] = useState<{
    dataFilesCount: number;
    usedMb: number | null;
  }>({ dataFilesCount: 0, usedMb: null });

  const [activeDownload, setActiveDownload] = useState<{
    pack: 'us-counties' | 'decks';
    done: number;
    total: number;
    failed: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const usUrls = useMemo(
    () => collectUsCountiesOfflineUrls(allQuizzes, includeRoadsAndLakes),
    [allQuizzes, includeRoadsAndLakes]
  );
  const deckUrls = useMemo(
    () => collectDecksOfflineUrls(decks, allQuizzes),
    [decks, allQuizzes]
  );

  async function refreshStatuses() {
    const [us, dk, st] = await Promise.all([
      getOfflinePackStatus(usUrls),
      getOfflinePackStatus(deckUrls),
      getOfflineStorageSummary(),
    ]);
    setUsStatus(us);
    setDecksStatus(dk);
    setStorageInfo(st);
  }

  useEffect(() => {
    refreshStatuses();
  }, [usUrls, deckUrls]);

  async function handleDownloadPack(pack: 'us-counties' | 'decks') {
    const urls = pack === 'us-counties' ? usUrls : deckUrls;
    if (urls.length === 0) return;
    setStatusMessage(null);
    setActiveDownload({ pack, done: 0, total: urls.length, failed: 0 });
    const res = await cacheUrlsWithProgress(urls, (done, total, failed) => {
      setActiveDownload({ pack, done, total, failed });
    });
    setActiveDownload(null);
    await refreshStatuses();
    onStatusChange?.();
    if (res.failed === 0) {
      setStatusMessage(
        pack === 'us-counties'
          ? `US Counties Pack cached (${res.cached}/${res.total} files) — ready for Airplane Mode!`
          : `My Decks Pack cached (${res.cached}/${res.total} files) — ready for Airplane Mode!`
      );
    } else {
      setStatusMessage(
        `Cached ${res.cached}/${res.total} files (${res.failed} failed — check connection & retry).`
      );
    }
  }

  async function handleClearCache() {
    await clearOfflineDataCache();
    await refreshStatuses();
    onStatusChange?.();
    setStatusMessage('Cleared offline data cache.');
  }

  const usReady = usStatus.total > 0 && usStatus.cached >= usStatus.total;
  const decksReady = decksStatus.total > 0 && decksStatus.cached >= decksStatus.total;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-xl p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
            <h3 className="text-sm font-bold text-white">OFFLINE PACKS (AIRPLANE MODE)</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isOfflineCacheSupported() ? (
          <div className="p-3 rounded bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
            Offline CacheStorage is not available in this browser context.
          </div>
        ) : (
          <>
            <div className="text-[11px] text-slate-400 leading-relaxed">
              Download packs below while on Wi-Fi so you can open GEO_INDEX from your phone's
              Home Screen and play with zero internet. Your decks, progress &amp; stats are always
              stored locally.
            </div>

            {statusMessage && (
              <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200 font-semibold">
                {statusMessage}
              </div>
            )}

            {/* Pack 1: US Counties Complete Pack */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    US Counties Complete Pack (50 States + Mega)
                    {usReady && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    All 50 state county maps, US outlines, state flags
                    {includeRoadsAndLakes ? ', Major Roads (L1–L3) & lakes (~6 MB)' : ' (~2.5 MB)'}
                  </div>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-bold shrink-0 ${
                    usReady
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800'
                  }`}
                >
                  {usStatus.cached}/{usStatus.total}
                </span>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRoadsAndLakes}
                  onChange={(e) => setIncludeRoadsAndLakes(e.target.checked)}
                  className="accent-indigo-500"
                />
                Include Major Roads overlay &amp; lakes (+3.5 MB)
              </label>

              {activeDownload?.pack === 'us-counties' ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-indigo-300 font-bold">
                    <span>
                      Downloading ({activeDownload.done}/{activeDownload.total})...
                    </span>
                    <span>
                      {Math.round((activeDownload.done / Math.max(1, activeDownload.total)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-indigo-500 transition-all"
                      style={{
                        width: `${Math.round(
                          (activeDownload.done / Math.max(1, activeDownload.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!isOnline || Boolean(activeDownload)}
                  onClick={() => handleDownloadPack('us-counties')}
                  className={`w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                    usReady
                      ? 'bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  {usReady ? 'US COUNTIES READY OFFLINE ✓ (RE-VERIFY)' : 'DOWNLOAD US COUNTIES PACK'}
                </button>
              )}
            </div>

            {/* Pack 2: My Decks Pack */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    My Decks Pack ({decks.reduce((acc, d) => acc + d.quizIds.length, 0)} enrolled)
                    {decksReady && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Caches maps &amp; assets for every quiz currently in your Decks
                  </div>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-bold shrink-0 ${
                    decksReady
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800'
                  }`}
                >
                  {decksStatus.cached}/{decksStatus.total}
                </span>
              </div>

              {activeDownload?.pack === 'decks' ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-indigo-300 font-bold">
                    <span>
                      Downloading ({activeDownload.done}/{activeDownload.total})...
                    </span>
                    <span>
                      {Math.round((activeDownload.done / Math.max(1, activeDownload.total)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-indigo-500 transition-all"
                      style={{
                        width: `${Math.round(
                          (activeDownload.done / Math.max(1, activeDownload.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!isOnline || Boolean(activeDownload) || deckUrls.length === 0}
                  onClick={() => handleDownloadPack('decks')}
                  className={`w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                    decksReady
                      ? 'bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                  }`}
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  {decksReady ? 'MY DECKS READY OFFLINE ✓' : 'DOWNLOAD MY DECKS'}
                </button>
              )}
            </div>

            {/* Storage Footer */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  Cached files: <strong className="text-slate-200">{storageInfo.dataFilesCount}</strong>
                  {storageInfo.usedMb !== null ? ` (~${storageInfo.usedMb} MB)` : ''}
                </span>
              </div>
              {storageInfo.dataFilesCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearCache}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            <div className="text-[10px] text-slate-500 bg-slate-950/70 border border-slate-800 rounded p-2.5">
              Tip: After downloading, turn on <strong className="text-slate-300">Airplane Mode</strong>{' '}
              and reopen GEO_INDEX from your Home Screen to confirm it launches cleanly. (Google
              Map / Satellite tiles require internet, but our dark vector map + Major Roads work
              100% offline.)
            </div>
          </>
        )}
      </div>
    </div>
  );
};
