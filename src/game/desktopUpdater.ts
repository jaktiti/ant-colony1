/**
 * Ant Colony — Desktop Mandatory Auto-Update Pure State & Formatting Helpers
 * Shared by MandatoryUpdateOverlay and unit tests.
 */

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up_to_date'
  | 'error'
  | 'dev_unconfigured';

export interface DesktopUpdateState {
  status: DesktopUpdateStatus;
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
  releaseNotes: string | null;
  errorMessage: string | null;
}

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  getVersion: () => Promise<string>;
  getUpdateState: () => Promise<DesktopUpdateState>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  installUpdateNow: () => Promise<boolean>;
  quitApp: () => Promise<void>;
  onUpdateState: (callback: (state: DesktopUpdateState) => void) => () => void;
}

declare global {
  interface Window {
    antDesktop?: DesktopBridge;
  }
}

/**
 * Determines whether the mandatory update gate MUST block gameplay & menus.
 * - When `mandatory` is true (default), players cannot bypass checking, available,
 *   downloading, downloaded, or network error states on the desktop .exe.
 * - Only `up_to_date` and `dev_unconfigured` (unconfigured local dev build) allow playing.
 */
export function isBlockingUpdateState(state: DesktopUpdateState | null): boolean {
  if (!state) return false;
  if (!state.mandatory) {
    return state.status === 'downloaded';
  }
  switch (state.status) {
    case 'checking':
    case 'available':
    case 'downloading':
    case 'downloaded':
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
 * Optional URL preview helper (`?previewUpdate=downloading|downloaded|checking|error`)
 * so the mandatory update overlay can be visually inspected in any browser.
 */
export function resolvePreviewUpdateState(search: string): DesktopUpdateState | null {
  const params = new URLSearchParams(search);
  const mode = params.get('previewUpdate');
  if (!mode) return null;

  const base: DesktopUpdateState = {
    status: 'checking',
    currentVersion: '1.0.0',
    latestVersion: '1.1.0',
    percent: 0,
    bytesPerSecond: 0,
    transferred: 0,
    total: 92 * 1024 * 1024,
    mandatory: true,
    autoRestartDelaySec: 5,
    githubOwner: 'mon-compte',
    githubRepo: 'ant-colony',
    releaseNotes: 'Nouveaux contrôles StarCraft II, génération sans îlots et connexion P2P améliorée.',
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
  if (mode === 'downloaded') {
    return {
      ...base,
      status: 'downloaded',
      percent: 100,
      transferred: base.total,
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
