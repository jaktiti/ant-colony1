/**
 * Ant Colony — Cross-Platform (Windows .exe + Android .apk) Native Auto-Update Helpers
 * Shared by MandatoryUpdateOverlay, Electron desktop, Capacitor Android bridge, and unit tests.
 */

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'downloaded'
  | 'permission_required'
  | 'installing'
  | 'apk_update_required'
  | 'up_to_date'
  | 'error'
  | 'dev_unconfigured';

export type AppRuntimePlatform = 'web' | 'desktop' | 'android';

export interface DesktopUpdateState {
  status: DesktopUpdateStatus;
  platform?: AppRuntimePlatform;
  currentVersion: string;
  latestVersion: string | null;
  percent: number;
  bytesPerSecond: number;
  transferred: number;
  total: number;
  mandatory: boolean;
  autoRestartDelaySec: number;
  githubOwner: string;
  githubRepo: string;
  downloadUrl?: string | null;
  releaseNotes: string | null;
  errorMessage: string | null;
}

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  getVersion: () => Promise<string>;
  getUpdateState: () => Promise<DesktopUpdateState>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  startDownload?: () => Promise<boolean>;
  installUpdateNow: () => Promise<boolean>;
  openExternal?: (url: string) => Promise<boolean>;
  applyDisplaySettings?: (opts: {
    displayMode: 'windowed' | 'borderless' | 'fullscreen';
    width?: number | null;
    height?: number | null;
  }) => Promise<boolean>;
  quitApp: () => Promise<void>;
  onUpdateState: (callback: (state: DesktopUpdateState) => void) => () => void;
}

export interface AndroidUpdaterBridge {
  isAvailable: () => boolean;
  canRequestPackageInstalls: () => boolean;
  openUnknownSourcesSettings: () => void;
  hasDownloadedApk: () => boolean;
  installDownloadedApk: () => boolean;
  cancelDownload: () => void;
  downloadAndInstallApk: (url: string, version: string) => void;
}

export interface AndroidUpdaterProgressEventDetail {
  status: DesktopUpdateStatus;
  version?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
  errorMessage?: string | null;
}

declare global {
  const __APP_VERSION__: string | undefined;
  const __APP_PLATFORM__: AppRuntimePlatform | undefined;
  const __GITHUB_OWNER__: string | undefined;
  const __GITHUB_REPO__: string | undefined;
  const __MANDATORY_UPDATE__: boolean | undefined;
  const __RECHECK_INTERVAL_MINUTES__: number | undefined;

  interface Window {
    antDesktop?: DesktopBridge;
    antAndroidUpdater?: AndroidUpdaterBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export const PLACEHOLDER_GITHUB_OWNER = 'REMPLACER_PAR_TON_PSEUDO_GITHUB';

export function hasNativeAndroidUpdater(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.antAndroidUpdater && window.antAndroidUpdater.isAvailable());
  } catch {
    return false;
  }
}

export function getBuildMeta(): {
  version: string;
  platform: AppRuntimePlatform;
  githubOwner: string;
  githubRepo: string;
  mandatory: boolean;
  recheckIntervalMinutes: number;
} {
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
  const buildPlatform: AppRuntimePlatform =
    typeof __APP_PLATFORM__ !== 'undefined' ? __APP_PLATFORM__ : 'web';
  const githubOwner = typeof __GITHUB_OWNER__ !== 'undefined' ? __GITHUB_OWNER__ : PLACEHOLDER_GITHUB_OWNER;
  const githubRepo = typeof __GITHUB_REPO__ !== 'undefined' ? __GITHUB_REPO__ : 'ant-colony';
  const mandatory = typeof __MANDATORY_UPDATE__ !== 'undefined' ? Boolean(__MANDATORY_UPDATE__) : true;
  const recheckIntervalMinutes =
    typeof __RECHECK_INTERVAL_MINUTES__ !== 'undefined' ? Number(__RECHECK_INTERVAL_MINUTES__) || 15 : 15;

  let runtimePlatform: AppRuntimePlatform = buildPlatform;
  if (typeof window !== 'undefined') {
    if (window.antDesktop?.isDesktop) {
      runtimePlatform = 'desktop';
    } else if (
      window.antAndroidUpdater?.isAvailable?.() ||
      window.Capacitor?.isNativePlatform?.() ||
      window.Capacitor?.getPlatform?.() === 'android'
    ) {
      runtimePlatform = 'android';
    }
  }

  return {
    version,
    platform: runtimePlatform,
    githubOwner,
    githubRepo,
    mandatory,
    recheckIntervalMinutes,
  };
}

/**
 * Compares two semantic version strings (accepts optional leading 'v', e.g. 'v1.10.0' vs '1.2.0').
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] => {
    const clean = (v || '').trim().replace(/^v/i, '').split('-')[0];
    const parts = clean.split('.').map((n) => parseInt(n, 10));
    return [
      Number.isFinite(parts[0]) ? parts[0] : 0,
      Number.isFinite(parts[1]) ? parts[1] : 0,
      Number.isFinite(parts[2]) ? parts[2] : 0,
    ];
  };
  const [aMaj, aMin, aPat] = parse(a);
  const [bMaj, bMin, bPat] = parse(b);
  if (aMaj !== bMaj) return aMaj - bMaj;
  if (aMin !== bMin) return aMin - bMin;
  return aPat - bPat;
}

export interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

/**
 * Parses a GitHub Releases `/releases/latest` payload for the Android APK updater.
 */
export function parseGitHubReleaseForAndroid(
  release: GitHubReleasePayload,
  currentVersion: string,
  githubOwner: string,
  githubRepo: string,
  mandatory: boolean = true
): DesktopUpdateState {
  const latestRaw = (release.tag_name || release.name || '').trim();
  const latestVersion = latestRaw.replace(/^v/i, '') || currentVersion;
  const apkAsset = (release.assets || []).find(
    (asset) => typeof asset.name === 'string' && asset.name.toLowerCase().endsWith('.apk') && asset.browser_download_url
  );
  const tagName = release.tag_name || `v${latestVersion}`;
  const downloadUrl =
    apkAsset?.browser_download_url ||
    (latestVersion
      ? `https://github.com/${githubOwner}/${githubRepo}/releases/download/${encodeURIComponent(tagName)}/Ant-Colony-Android-${encodeURIComponent(latestVersion)}.apk`
      : release.html_url || `https://github.com/${githubOwner}/${githubRepo}/releases/latest`);

  const isNewer = compareSemver(latestVersion, currentVersion) > 0;

  return {
    status: isNewer ? 'apk_update_required' : 'up_to_date',
    platform: 'android',
    currentVersion: currentVersion.replace(/^v/i, ''),
    latestVersion,
    percent: isNewer ? 0 : 100,
    bytesPerSecond: 0,
    transferred: 0,
    total: 0,
    mandatory,
    autoRestartDelaySec: 5,
    githubOwner,
    githubRepo,
    downloadUrl,
    releaseNotes: release.body ? release.body.trim().slice(0, 600) : null,
    errorMessage: null,
  };
}

/**
 * Queries GitHub Releases API directly from Android APK to enforce mandatory updates.
 */
export async function checkAndroidGitHubUpdate(opts: {
  githubOwner: string;
  githubRepo: string;
  currentVersion: string;
  mandatory: boolean;
}): Promise<DesktopUpdateState> {
  const { githubOwner, githubRepo, currentVersion, mandatory } = opts;

  if (!githubOwner || githubOwner === PLACEHOLDER_GITHUB_OWNER || !githubRepo) {
    return {
      status: 'dev_unconfigured',
      platform: 'android',
      currentVersion,
      latestVersion: null,
      percent: 0,
      bytesPerSecond: 0,
      transferred: 0,
      total: 0,
      mandatory,
      autoRestartDelaySec: 5,
      githubOwner,
      githubRepo,
      downloadUrl: null,
      releaseNotes: null,
      errorMessage: 'Configure githubOwner et githubRepo dans desktop-release.config.json avant publication.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/releases/latest`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: controller.signal,
      }
    );

    if (res.status === 404) {
      // Fallback: check /releases list in case release is prerelease or not marked latest
      const listRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/releases?per_page=5`,
        {
          headers: { Accept: 'application/vnd.github+json' },
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (listRes.ok) {
        const list = (await listRes.json()) as Array<GitHubReleasePayload & { draft?: boolean }>;
        const valid = Array.isArray(list)
          ? list.find((r) => r && !r.draft && (r.tag_name || r.name))
          : null;
        if (valid) {
          return parseGitHubReleaseForAndroid(valid, currentVersion, githubOwner, githubRepo, mandatory);
        }
      }

      // No published release yet on GitHub
      return {
        status: 'up_to_date',
        platform: 'android',
        currentVersion,
        latestVersion: currentVersion,
        percent: 100,
        bytesPerSecond: 0,
        transferred: 0,
        total: 0,
        mandatory,
        autoRestartDelaySec: 5,
        githubOwner,
        githubRepo,
        downloadUrl: null,
        releaseNotes: null,
        errorMessage: null,
      };
    }

    if (!res.ok) {
      throw new Error(`GitHub API HTTP ${res.status}`);
    }

    const payload = (await res.json()) as GitHubReleasePayload;
    return parseGitHubReleaseForAndroid(payload, currentVersion, githubOwner, githubRepo, mandatory);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur réseau';
    return {
      status: 'error',
      platform: 'android',
      currentVersion,
      latestVersion: null,
      percent: 0,
      bytesPerSecond: 0,
      transferred: 0,
      total: 0,
      mandatory,
      autoRestartDelaySec: 5,
      githubOwner,
      githubRepo,
      downloadUrl: `https://github.com/${githubOwner}/${githubRepo}/releases/latest`,
      releaseNotes: null,
      errorMessage: msg.length > 160 ? `${msg.slice(0, 160)}…` : msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Determines whether the mandatory update gate MUST block gameplay & menus.
 */
export function isBlockingUpdateState(state: DesktopUpdateState | null): boolean {
  if (!state) return false;
  if (!state.mandatory) {
    return (
      state.status === 'verifying' ||
      state.status === 'downloaded' ||
      state.status === 'permission_required' ||
      state.status === 'installing'
    );
  }
  switch (state.status) {
    case 'checking':
    case 'available':
    case 'downloading':
    case 'verifying':
    case 'downloaded':
    case 'permission_required':
    case 'installing':
    case 'apk_update_required':
    case 'error':
      return true;
    case 'idle':
    case 'up_to_date':
    case 'dev_unconfigured':
    default:
      return false;
  }
}

/**
 * Maps update status to a 3-step progression index (0 = Check, 1 = Download, 2 = Install).
 */
export function getUpdaterStepIndex(status: DesktopUpdateStatus): 0 | 1 | 2 {
  switch (status) {
    case 'checking':
    case 'idle':
    case 'error':
      return 0;
    case 'available':
    case 'apk_update_required':
    case 'downloading':
    case 'verifying':
      return 1;
    case 'downloaded':
    case 'permission_required':
    case 'installing':
    case 'up_to_date':
    default:
      return 2;
  }
}

/**
 * Formats raw byte count cleanly in French units (o, Ko, Mo, Go).
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Mo';
  const units = ['o', 'Ko', 'Mo', 'Go'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx >= 2 ? 1 : 0)} ${units[idx]}`;
}

/**
 * Formats download speed cleanly (e.g. "4.8 Mo/s").
 */
export function formatTransferRate(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '—';
  return `${formatBytes(bytesPerSecond)}/s`;
}

/**
 * Optional URL preview helper (`?previewUpdate=downloading|downloaded|apk|android-downloading|android-permission|android-installing|checking|error`)
 * so the native updater overlay can be visually inspected in any browser.
 */
export function resolvePreviewUpdateState(search: string): DesktopUpdateState | null {
  const params = new URLSearchParams(search);
  const mode = params.get('previewUpdate');
  if (!mode) return null;

  const base: DesktopUpdateState = {
    status: 'checking',
    platform: 'desktop',
    currentVersion: '1.0.2',
    latestVersion: '1.0.3',
    percent: 0,
    bytesPerSecond: 0,
    transferred: 0,
    total: 92 * 1024 * 1024,
    mandatory: true,
    autoRestartDelaySec: 5,
    githubOwner: 'jaktiti',
    githubRepo: 'ant-colony1',
    downloadUrl: 'https://github.com/jaktiti/ant-colony1/releases/download/v1.0.3/Ant-Colony-Android-1.0.3.apk',
    releaseNotes: 'Menu principal repensé, zones sûres Android 15+ et mise à jour native intégrée.',
    errorMessage: null,
  };

  if (mode === 'checking') {
    return { ...base, status: 'checking', latestVersion: null };
  }
  if (mode === 'downloading') {
    return {
      ...base,
      status: 'downloading',
      percent: 64.2,
      bytesPerSecond: 5.4 * 1024 * 1024,
      transferred: 59 * 1024 * 1024,
    };
  }
  if (mode === 'verifying') {
    return {
      ...base,
      status: 'verifying',
      percent: 100,
      transferred: base.total,
    };
  }
  if (mode === 'downloaded') {
    return {
      ...base,
      status: 'downloaded',
      percent: 100,
      transferred: base.total,
    };
  }
  if (mode === 'installing') {
    return {
      ...base,
      status: 'installing',
      percent: 100,
      transferred: base.total,
    };
  }
  if (mode === 'apk') {
    return {
      ...base,
      status: 'apk_update_required',
      platform: 'android',
      total: 18 * 1024 * 1024,
    };
  }
  if (mode === 'android-downloading') {
    return {
      ...base,
      status: 'downloading',
      platform: 'android',
      percent: 58.6,
      bytesPerSecond: 3.8 * 1024 * 1024,
      transferred: 10.5 * 1024 * 1024,
      total: 18 * 1024 * 1024,
    };
  }
  if (mode === 'android-permission') {
    return {
      ...base,
      status: 'permission_required',
      platform: 'android',
      percent: 100,
      transferred: 18 * 1024 * 1024,
      total: 18 * 1024 * 1024,
    };
  }
  if (mode === 'android-installing') {
    return {
      ...base,
      status: 'installing',
      platform: 'android',
      percent: 100,
      transferred: 18 * 1024 * 1024,
      total: 18 * 1024 * 1024,
    };
  }
  if (mode === 'error') {
    return {
      ...base,
      status: 'error',
      latestVersion: null,
      errorMessage: 'Impossible de joindre GitHub Releases. Vérifiez votre connexion Internet.',
    };
  }
  return null;
}
