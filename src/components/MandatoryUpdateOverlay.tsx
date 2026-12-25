/**
 * Ant Colony — Unified Native Auto-Updater Overlay (Windows .exe & Android .apk)
 * Provides a real, self-contained in-app download, integrity check, and native installation
 * experience on both Windows (silent one-click NSIS auto-relaunch) and Android (native
 * FileProvider APK installer with guided Unknown Sources permission flow).
 * Completely invisible in normal web browser sessions unless ?previewUpdate=... is passed.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Power,
  Loader2,
  Smartphone,
  Monitor,
  ExternalLink,
  WifiOff,
  Settings,
} from 'lucide-react';
import {
  AndroidUpdaterProgressEventDetail,
  DesktopUpdateState,
  checkAndroidGitHubUpdate,
  formatBytes,
  formatTransferRate,
  getBuildMeta,
  getUpdaterStepIndex,
  hasNativeAndroidUpdater,
  isBlockingUpdateState,
  resolvePreviewUpdateState,
} from '../game/desktopUpdater';

interface MandatoryUpdateOverlayProps {
  onBlockingChange?: (isBlocking: boolean) => void;
}

const UPDATER_STEPS = ['Vérification', 'Téléchargement', 'Installation'] as const;

export const MandatoryUpdateOverlay: React.FC<MandatoryUpdateOverlayProps> = ({
  onBlockingChange,
}) => {
  const meta = getBuildMeta();
  const isDesktop = meta.platform === 'desktop';
  const isAndroid = meta.platform === 'android';
  const isPreview = typeof window !== 'undefined' && Boolean(resolvePreviewUpdateState(window.location.search));
  const nativeAndroidAvailable = hasNativeAndroidUpdater();
  const autoStartedAndroidVersionRef = useRef<string | null>(null);

  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(() => {
    if (typeof window === 'undefined') return null;
    const preview = resolvePreviewUpdateState(window.location.search);
    if (preview) return preview;
    if (isAndroid) {
      return {
        status: 'checking',
        platform: 'android',
        currentVersion: meta.version,
        latestVersion: null,
        percent: 0,
        bytesPerSecond: 0,
        transferred: 0,
        total: 0,
        mandatory: meta.mandatory,
        autoRestartDelaySec: 5,
        githubOwner: meta.githubOwner,
        githubRepo: meta.githubRepo,
        downloadUrl: null,
        releaseNotes: null,
        errorMessage: null,
      };
    }
    return null;
  });

  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [offlineBypass, setOfflineBypass] = useState<boolean>(false);

  const startAndroidNativeDownload = useCallback((url: string, version: string) => {
    if (!url || !window.antAndroidUpdater?.downloadAndInstallApk) return;
    setUpdateState((prev) =>
      prev
        ? {
            ...prev,
            status: 'downloading',
            percent: 1,
            transferred: 0,
            total: 0,
            bytesPerSecond: 0,
            errorMessage: null,
          }
        : prev
    );
    window.antAndroidUpdater.downloadAndInstallApk(url, version);
  }, []);

  // Android: check GitHub Releases directly via fetch, then kick off native in-app download
  const runAndroidCheck = useCallback(async () => {
    if (!isAndroid) return;
    setUpdateState((prev) => ({
      status: 'checking',
      platform: 'android',
      currentVersion: meta.version,
      latestVersion: prev?.latestVersion ?? null,
      percent: 0,
      bytesPerSecond: 0,
      transferred: 0,
      total: 0,
      mandatory: meta.mandatory,
      autoRestartDelaySec: 5,
      githubOwner: meta.githubOwner,
      githubRepo: meta.githubRepo,
      downloadUrl: prev?.downloadUrl ?? null,
      releaseNotes: prev?.releaseNotes ?? null,
      errorMessage: null,
    }));

    const result = await checkAndroidGitHubUpdate({
      githubOwner: meta.githubOwner,
      githubRepo: meta.githubRepo,
      currentVersion: meta.version,
      mandatory: meta.mandatory,
    });
    setUpdateState(result);
    setIsRetrying(false);

    if (
      result.status === 'apk_update_required' &&
      result.downloadUrl &&
      result.latestVersion &&
      hasNativeAndroidUpdater() &&
      /\.apk(\?|$)/i.test(result.downloadUrl) &&
      autoStartedAndroidVersionRef.current !== result.latestVersion
    ) {
      autoStartedAndroidVersionRef.current = result.latestVersion;
      startAndroidNativeDownload(result.downloadUrl, result.latestVersion);
    }
  }, [isAndroid, meta.githubOwner, meta.githubRepo, meta.version, meta.mandatory, startAndroidNativeDownload]);

  // 1. Subscribe to Electron main-process updater IPC events (Windows .exe)
  useEffect(() => {
    if (!isDesktop || !window.antDesktop) return;
    let active = true;

    window.antDesktop
      .getUpdateState()
      .then((initial) => {
        if (active && initial) setUpdateState({ ...initial, platform: 'desktop' });
      })
      .catch(() => {});

    const unsubscribe = window.antDesktop.onUpdateState((next) => {
      if (active) {
        setUpdateState({ ...next, platform: 'desktop' });
        setIsRetrying(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDesktop]);

  // 2. Subscribe to native Android APK downloader events emitted by MainActivity.java
  useEffect(() => {
    if (!isAndroid || isPreview) return;

    const handleProgress = (event: Event) => {
      const detail = (event as CustomEvent<AndroidUpdaterProgressEventDetail>).detail;
      if (!detail || !detail.status) return;
      setUpdateState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          platform: 'android',
          status: detail.status,
          latestVersion: detail.version || prev.latestVersion,
          percent: typeof detail.percent === 'number' ? detail.percent : prev.percent,
          transferred: typeof detail.transferred === 'number' ? detail.transferred : prev.transferred,
          total: typeof detail.total === 'number' ? detail.total : prev.total,
          bytesPerSecond: typeof detail.bytesPerSecond === 'number' ? detail.bytesPerSecond : 0,
          errorMessage: detail.errorMessage ?? null,
        };
      });
    };

    window.addEventListener('ant-android-update-progress', handleProgress as EventListener);
    return () => {
      window.removeEventListener('ant-android-update-progress', handleProgress as EventListener);
    };
  }, [isAndroid, isPreview]);

  // 3. Run Android GitHub Releases check on mount + periodic interval
  useEffect(() => {
    if (!isAndroid || isPreview) return;
    runAndroidCheck();
    const intervalMs = Math.max(5, meta.recheckIntervalMinutes) * 60 * 1000;
    const timer = window.setInterval(() => {
      setUpdateState((current) => {
        if (!current || current.status === 'up_to_date' || current.status === 'error') {
          runAndroidCheck();
        }
        return current;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isAndroid, isPreview, meta.recheckIntervalMinutes, runAndroidCheck]);

  useEffect(() => {
    if (updateState?.status && updateState.status !== 'error' && offlineBypass) {
      setOfflineBypass(false);
    }
  }, [updateState?.status, offlineBypass]);

  const blocking =
    isBlockingUpdateState(updateState) && !(offlineBypass && updateState?.status === 'error');

  useEffect(() => {
    onBlockingChange?.(blocking);
  }, [blocking, onBlockingChange]);

  // Automatic silent countdown to install & restart once Windows update is fully downloaded
  useEffect(() => {
    if (!updateState || updateState.status !== 'downloaded') {
      setCountdown(null);
      return;
    }
    const startSec = Math.max(3, updateState.autoRestartDelaySec || 5);
    setCountdown(startSec);

    if (isPreview) return;

    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(interval);
          window.antDesktop?.installUpdateNow();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [updateState?.status, updateState?.autoRestartDelaySec, isPreview]);

  // Invisible in normal web browser (unless explicit ?previewUpdate=... is used)
  if (!isDesktop && !isAndroid && !isPreview) {
    return null;
  }

  // Invisible once up-to-date (version is already displayed cleanly in TitleScreen)
  if (!blocking || !updateState) {
    return null;
  }

  const effectivePlatform = updateState.platform || (isAndroid ? 'android' : 'desktop');
  const isAndroidUi = effectivePlatform === 'android';
  const pct = Math.max(0, Math.min(100, Math.round(updateState.percent)));
  const activeStep = getUpdaterStepIndex(updateState.status);

  const handleInstallNow = () => {
    if (isAndroidUi) {
      if (window.antAndroidUpdater?.installDownloadedApk?.()) {
        return;
      }
      if (updateState.downloadUrl && updateState.latestVersion && hasNativeAndroidUpdater()) {
        startAndroidNativeDownload(updateState.downloadUrl, updateState.latestVersion);
      }
      return;
    }
    window.antDesktop?.installUpdateNow();
  };

  const handleOpenAndroidSettings = () => {
    window.antAndroidUpdater?.openUnknownSourcesSettings?.();
  };

  const handleStartManualDownload = () => {
    if (isAndroidUi) {
      if (updateState.downloadUrl && updateState.latestVersion && hasNativeAndroidUpdater()) {
        startAndroidNativeDownload(updateState.downloadUrl, updateState.latestVersion);
      } else if (updateState.downloadUrl) {
        window.location.href = updateState.downloadUrl;
      }
      return;
    }
    if (window.antDesktop?.startDownload) {
      window.antDesktop.startDownload().catch(() => {});
    } else if (updateState.downloadUrl) {
      window.antDesktop?.openExternal?.(updateState.downloadUrl).catch(() => {});
    }
  };

  const handleRetry = async () => {
    setOfflineBypass(false);
    setIsRetrying(true);
    autoStartedAndroidVersionRef.current = null;
    try {
      if (isDesktop && window.antDesktop) {
        await window.antDesktop.checkForUpdates();
      } else if (isAndroid) {
        await runAndroidCheck();
      }
    } finally {
      setIsRetrying(false);
    }
  };

  const handleOpenExternal = (url: string) => {
    if (!url) return;
    if (isDesktop && window.antDesktop?.openExternal) {
      window.antDesktop.openExternal(url).catch(() => {});
    } else {
      window.location.href = url;
    }
  };

  const handleQuit = () => {
    window.antDesktop?.quitApp();
  };

  return (
    <div
      data-testid="mandatory-update-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#070504]/96 safe-top safe-bottom safe-left safe-right p-4 select-none overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#110c09] border border-amber-700/70 shadow-[0_28px_80px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-amber-950/75 via-[#18100b] to-amber-950/55 border-b border-amber-800/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#0c0806] border border-amber-700/60 flex items-center justify-center shrink-0">
              {updateState.status === 'error' ? (
                <ShieldAlert className="w-5 h-5 text-rose-400" />
              ) : updateState.status === 'verifying' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              ) : updateState.status === 'permission_required' ? (
                <Settings className="w-5 h-5 text-amber-400" />
              ) : updateState.status === 'downloaded' || updateState.status === 'installing' ? (
                <Sparkles className="w-5 h-5 text-emerald-400" />
              ) : isAndroidUi ? (
                <Smartphone className="w-5 h-5 text-amber-400" />
              ) : (
                <Monitor className="w-5 h-5 text-amber-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-wider uppercase text-amber-100 truncate">
                Mise à jour Ant Colony
              </h2>
              <p className="text-xs font-mono text-stone-400 tabular-nums truncate">
                v{updateState.currentVersion}
                {updateState.latestVersion ? ` → v${updateState.latestVersion}` : ''}
                {' · '}
                {isAndroidUi ? 'Android' : 'Windows'}
              </p>
            </div>
          </div>

          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 shrink-0">
            {updateState.status === 'error' ? 'Hors-ligne' : 'Updater'}
          </span>
        </div>

        {/* Clean 3-Step Progress Strip */}
        <div className="px-5 sm:px-6 pt-4">
          <div className="grid grid-cols-3 gap-2">
            {UPDATER_STEPS.map((label, idx) => {
              const completed = idx < activeStep;
              const current = idx === activeStep && updateState.status !== 'error';
              return (
                <div key={label} className="space-y-1.5">
                  <div
                    className={`h-1 rounded-full transition-colors ${
                      completed
                        ? 'bg-emerald-500'
                        : current
                          ? 'bg-amber-400'
                          : 'bg-stone-800'
                    }`}
                  />
                  <div
                    className={`text-[10px] sm:text-[11px] font-mono truncate ${
                      completed
                        ? 'text-emerald-400'
                        : current
                          ? 'text-amber-200 font-semibold'
                          : 'text-stone-500'
                    }`}
                  >
                    {label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* STEP 1: CHECKING */}
          {updateState.status === 'checking' && (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
              <p className="text-sm font-semibold text-stone-100">
                Recherche de la dernière version…
              </p>
              <p className="text-xs text-stone-400 max-w-sm leading-relaxed">
                Vérification automatique sur GitHub Releases pour garder solo et multijoueur parfaitement synchronisés.
              </p>
            </div>
          )}

          {/* STEP 2: DOWNLOADING / AVAILABLE / VERIFYING */}
          {(updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'verifying') && (
            <div className="space-y-4">
              <p className="text-sm text-stone-200 leading-relaxed">
                {updateState.status === 'verifying' ? (
                  <>
                    Vérification de l’intégrité du paquet{' '}
                    <strong className="text-emerald-300 font-mono">v{updateState.latestVersion}</strong>…
                  </>
                ) : (
                  <>
                    Téléchargement de la version{' '}
                    <strong className="text-amber-300 font-mono">v{updateState.latestVersion}</strong> en cours directement dans l’application…
                  </>
                )}
              </p>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums gap-2">
                  <span className="text-amber-300 font-bold">
                    {updateState.status === 'verifying' ? 'Vérification…' : `${pct} %`}
                  </span>
                  <span className="text-stone-400 truncate">
                    {formatBytes(updateState.transferred)} / {formatBytes(updateState.total)}
                    {updateState.status === 'downloading' ? ` · ${formatTransferRate(updateState.bytesPerSecond)}` : ''}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-stone-950 border border-amber-900/70 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      updateState.status === 'verifying'
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                        : 'bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300'
                    }`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              {updateState.status === 'available' ? (
                <button
                  type="button"
                  onClick={handleStartManualDownload}
                  className="w-full min-h-[46px] py-3 px-4 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(245,158,11,0.35)] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger la v{updateState.latestVersion}</span>
                </button>
              ) : (
                <p className="text-[11px] font-mono text-stone-400">
                  {isAndroidUi
                    ? 'L’installateur Android s’ouvrira automatiquement dès la fin du téléchargement.'
                    : 'Ne fermez pas l’application : la mise à jour silencieuse démarrera à 100 %.'}
                </p>
              )}
            </div>
          )}

          {/* STEP 3A: ANDROID FIRST-TIME UNKNOWN SOURCES PERMISSION */}
          {updateState.status === 'permission_required' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-amber-950/40 border border-amber-600/60">
                <Settings className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-amber-200">
                    Autorisation Android requise (une seule fois)
                  </p>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    La version <strong className="font-mono text-amber-200">v{updateState.latestVersion}</strong> est téléchargée et vérifiée. Active{' '}
                    <strong>« Autoriser depuis cette source »</strong> pour Ant Colony, puis reviens sur l’application : l’installation se lancera automatiquement.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenAndroidSettings}
                className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(245,158,11,0.35)] transition-colors"
              >
                <Settings className="w-4 h-4" />
                <span>Ouvrir les paramètres Android</span>
              </button>

              <button
                type="button"
                onClick={handleInstallNow}
                className="w-full min-h-[42px] py-2.5 px-4 rounded-lg bg-stone-900 hover:bg-stone-800 border border-amber-800/60 text-amber-200 font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Installer maintenant</span>
              </button>
            </div>
          )}

          {/* STEP 3B: WINDOWS DOWNLOADED & READY FOR SILENT INSTALL */}
          {updateState.status === 'downloaded' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-600/60">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-200">
                    Version v{updateState.latestVersion} vérifiée et prête
                  </p>
                  <p className="text-xs text-stone-300">
                    {countdown !== null && countdown > 0
                      ? `Installation silencieuse et redémarrage automatique dans ${countdown} s…`
                      : 'Installation silencieuse en cours…'}
                  </p>
                </div>
              </div>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              <button
                type="button"
                onClick={handleInstallNow}
                className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(245,158,11,0.35)] transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Installer et redémarrer maintenant</span>
              </button>
            </div>
          )}

          {/* STEP 3C: INSTALLING (WINDOWS SILENT OR ANDROID PACKAGEINSTALLER) */}
          {updateState.status === 'installing' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-600/60">
                <Loader2 className="w-5 h-5 text-emerald-400 animate-spin shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-200">
                    {isAndroidUi
                      ? `Installation de la v${updateState.latestVersion} prête`
                      : `Installation silencieuse de la v${updateState.latestVersion}…`}
                  </p>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    {isAndroidUi
                      ? 'Confirme « Mettre à jour » dans la fenêtre Android pour appliquer la nouvelle version.'
                      : 'Ant Colony va se fermer puis redémarrer automatiquement sur la nouvelle version.'}
                  </p>
                </div>
              </div>

              {isAndroidUi && (
                <>
                  <button
                    type="button"
                    onClick={handleInstallNow}
                    className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(16,185,129,0.3)] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Relancer l’installateur Android</span>
                  </button>

                  {updateState.downloadUrl && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenExternal(updateState.downloadUrl || '')}
                        className="text-[11px] font-mono text-stone-400 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Télécharger via navigateur (secours)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRetry}
                        disabled={isRetrying}
                        className="text-[11px] font-mono text-amber-300/90 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isRetrying ? 'animate-spin' : ''}`} />
                        <span>Revérifier</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ANDROID LEGACY / MANUAL START SCREEN */}
          {updateState.status === 'apk_update_required' && (
            <div className="space-y-4">
              <p className="text-sm text-stone-200 leading-relaxed">
                Une nouvelle version Android{' '}
                <strong className="text-emerald-300 font-mono">v{updateState.latestVersion}</strong> est disponible.
              </p>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              {nativeAndroidAvailable ? (
                <button
                  type="button"
                  onClick={handleStartManualDownload}
                  className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(16,185,129,0.3)] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger et installer la v{updateState.latestVersion}</span>
                </button>
              ) : (
                <a
                  href={updateState.downloadUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(16,185,129,0.3)] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger la v{updateState.latestVersion} (.apk)</span>
                </a>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] font-mono text-stone-400 leading-snug">
                  {nativeAndroidAvailable
                    ? 'Téléchargement et installation intégrés directement dans le jeu.'
                    : 'Ouvre le fichier .apk téléchargé pour installer la mise à jour.'}
                </p>
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isRetrying}
                  className="px-3 py-1.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-[11px] font-mono font-semibold shrink-0 cursor-pointer flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isRetrying ? 'animate-spin' : ''}`} />
                  <span>Revérifier</span>
                </button>
              </div>
            </div>
          )}

          {/* ERROR / OFFLINE FALLBACK */}
          {updateState.status === 'error' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-rose-950/45 border border-rose-700/70 space-y-1">
                <p className="text-sm font-bold text-rose-200">
                  Mise à jour interrompue ou hors-ligne
                </p>
                <p className="text-xs text-stone-300 leading-relaxed">
                  Vérifiez votre connexion Internet, réessayez, ou continuez directement en mode Solo hors-ligne.
                </p>
                {updateState.errorMessage && (
                  <p className="text-[11px] font-mono text-rose-300/90 pt-1 break-words">
                    Détail : {updateState.errorMessage}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isRetrying}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-stone-950 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                  <span>{isRetrying ? 'Vérification…' : 'Réessayer'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOfflineBypass(true)}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-stone-800 hover:bg-stone-700 border border-amber-700/60 text-amber-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>Continuer hors-ligne</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {updateState.githubOwner && updateState.githubRepo && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenExternal(
                        updateState.downloadUrl ||
                          `https://github.com/${updateState.githubOwner}/${updateState.githubRepo}/releases/latest`
                      )
                    }
                    className="text-[11px] font-mono text-amber-300/90 hover:text-amber-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Ouvrir GitHub Releases</span>
                  </button>
                )}
                {isDesktop && (
                  <button
                    type="button"
                    onClick={handleQuit}
                    className="py-1.5 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ml-auto"
                  >
                    <Power className="w-3 h-3 text-rose-400" />
                    <span>Quitter</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
