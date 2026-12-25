/**
 * Ant Colony — Mandatory Auto-Update Overlay (Windows .exe & Android .apk)
 * Strictly blocks gameplay whenever a newer GitHub Release is detected or required,
 * while remaining completely invisible in normal web browser sessions.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  Power,
  Loader2,
  Smartphone,
  ExternalLink,
  WifiOff,
} from 'lucide-react';
import {
  DesktopUpdateState,
  checkAndroidGitHubUpdate,
  formatBytes,
  formatTransferRate,
  getBuildMeta,
  isBlockingUpdateState,
  resolvePreviewUpdateState,
} from '../game/desktopUpdater';

interface MandatoryUpdateOverlayProps {
  onBlockingChange?: (isBlocking: boolean) => void;
}

export const MandatoryUpdateOverlay: React.FC<MandatoryUpdateOverlayProps> = ({
  onBlockingChange,
}) => {
  const meta = getBuildMeta();
  const isDesktop = meta.platform === 'desktop';
  const isAndroid = meta.platform === 'android';
  const isPreview = typeof window !== 'undefined' && Boolean(resolvePreviewUpdateState(window.location.search));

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

  // Android: check GitHub Releases directly via fetch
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
  }, [isAndroid, meta.githubOwner, meta.githubRepo, meta.version, meta.mandatory]);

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

  // 2. Run Android GitHub Releases check on mount + periodic interval
  useEffect(() => {
    if (!isAndroid || isPreview) return;
    runAndroidCheck();
    const intervalMs = Math.max(5, meta.recheckIntervalMinutes) * 60 * 1000;
    const timer = window.setInterval(() => {
      runAndroidCheck();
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

  // Automatic countdown to install & restart once Windows update is fully downloaded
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

  // Subtle version badge when up-to-date on Windows Desktop or Android APK
  if (!blocking) {
    if (!updateState || (!isDesktop && !isAndroid)) return null;
    return (
      <div className="pointer-events-none fixed bottom-2.5 right-3 z-30 hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0e0a08]/90 border border-amber-900/50 text-[10px] font-mono text-stone-400">
        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
        <span>
          v{updateState.currentVersion} · {isAndroid ? 'Android' : 'Windows'}
        </span>
        {updateState.status === 'dev_unconfigured' && (
          <span className="text-amber-400">· MAJ GitHub non configurée</span>
        )}
      </div>
    );
  }

  if (!updateState) return null;

  const handleInstallNow = () => {
    window.antDesktop?.installUpdateNow();
  };

  const handleRetry = async () => {
    setOfflineBypass(false);
    setIsRetrying(true);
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

  const pct = Math.max(0, Math.min(100, Math.round(updateState.percent)));
  const isApkScreen = updateState.status === 'apk_update_required';

  return (
    <div
      data-testid="mandatory-update-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#070504]/96 p-4 select-none"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#110c09] border border-amber-600/75 shadow-[0_28px_80px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-950/75 via-[#18100b] to-amber-950/60 border-b border-amber-800/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {updateState.status === 'error' ? (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            ) : updateState.status === 'downloaded' ? (
              <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : isApkScreen ? (
              <Smartphone className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <Download className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <div>
              <h2 className="text-sm font-bold tracking-wider uppercase text-amber-200">
                Mise à jour obligatoire — Ant Colony
              </h2>
              <p className="text-[11px] font-mono text-stone-400">
                Version installée : v{updateState.currentVersion}
                {updateState.latestVersion ? ` → v${updateState.latestVersion}` : ''}
              </p>
            </div>
          </div>

          <span className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-500/70 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
            {isApkScreen ? 'Android' : 'Requise'}
          </span>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {updateState.status === 'checking' && (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
              <p className="text-sm font-semibold text-stone-100">
                Vérification de la dernière version sur GitHub…
              </p>
              <p className="text-xs text-stone-400 max-w-sm">
                Tous les joueurs doivent utiliser la même version pour garantir la compatibilité en solo et multijoueur.
              </p>
            </div>
          )}

          {(updateState.status === 'available' || updateState.status === 'downloading') && (
            <div className="space-y-4">
              <p className="text-sm text-stone-200 leading-relaxed">
                Une nouvelle version <strong className="text-amber-300 font-mono">v{updateState.latestVersion}</strong> est disponible.
                Le téléchargement obligatoire est en cours…
              </p>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-amber-300 font-bold">{pct} %</span>
                  <span className="text-stone-400">
                    {formatBytes(updateState.transferred)} / {formatBytes(updateState.total)} · {formatTransferRate(updateState.bytesPerSecond)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-stone-950 border border-amber-900/70 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 transition-all duration-200"
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              {updateState.status === 'available' && updateState.downloadUrl && isDesktop ? (
                <button
                  onClick={() => handleOpenExternal(updateState.downloadUrl || '')}
                  className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(245,158,11,0.35)] transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Télécharger la v{updateState.latestVersion} sur GitHub (.exe)</span>
                </button>
              ) : (
                <p className="text-[11px] font-mono text-stone-500">
                  Ne fermez pas l'application : l'installation démarrera automatiquement à 100 %.
                </p>
              )}
            </div>
          )}

          {updateState.status === 'downloaded' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-600/60">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-200">
                    Version v{updateState.latestVersion} téléchargée et prête !
                  </p>
                  <p className="text-xs text-stone-300">
                    {countdown !== null && countdown > 0
                      ? `Redémarrage et installation automatique dans ${countdown} s…`
                      : 'Lancement de l’installation en cours…'}
                  </p>
                </div>
              </div>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              <button
                onClick={handleInstallNow}
                className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(245,158,11,0.35)] transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Installer et redémarrer maintenant</span>
              </button>
            </div>
          )}

          {isApkScreen && (
            <div className="space-y-4">
              <p className="text-sm text-stone-200 leading-relaxed">
                Une nouvelle version Android <strong className="text-emerald-300 font-mono">v{updateState.latestVersion}</strong> est obligatoire pour continuer à jouer.
              </p>

              {updateState.releaseNotes && (
                <div className="p-3 rounded-lg bg-[#0b0806] border border-amber-950/80 text-xs text-stone-300 whitespace-pre-line max-h-28 overflow-y-auto">
                  {updateState.releaseNotes}
                </div>
              )}

              <a
                href={updateState.downloadUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(16,185,129,0.3)] transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger la v{updateState.latestVersion} (.apk)</span>
              </a>

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] font-mono text-stone-400 leading-snug">
                  Ouvre ensuite le fichier .apk téléchargé pour installer la mise à jour.
                </p>
                <button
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

          {updateState.status === 'error' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-rose-950/45 border border-rose-700/70 space-y-1">
                <p className="text-sm font-bold text-rose-200">
                  Connexion à GitHub impossible pour le moment
                </p>
                <p className="text-xs text-stone-300 leading-relaxed">
                  Vérifiez votre accès Internet ou pare-feu Windows, réessayez, ou continuez directement en mode Solo hors-ligne.
                </p>
                {updateState.errorMessage && (
                  <p className="text-[11px] font-mono text-rose-300/90 pt-1 break-words">
                    Détail : {updateState.errorMessage}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  onClick={handleRetry}
                  disabled={isRetrying}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-stone-950 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                  <span>{isRetrying ? 'Vérification…' : 'Réessayer'}</span>
                </button>
                <button
                  onClick={() => setOfflineBypass(true)}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-stone-800 hover:bg-stone-700 border border-amber-700/60 text-amber-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>Continuer hors-ligne</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {updateState.githubOwner && updateState.githubRepo && (
                  <button
                    onClick={() =>
                      handleOpenExternal(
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
