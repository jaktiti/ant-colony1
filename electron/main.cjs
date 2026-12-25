/**
 * Ant Colony — Electron Main Process (Windows .exe + Resilient GitHub Releases Auto-Updater)
 *
 * Fixes Windows networking & GitHub connectivity issues:
 * - Forces IPv4-first DNS resolution (avoids broken Windows IPv6 timeouts).
 * - Uses Chromium's native `net.fetch` (respects Windows system proxy, WinINet/WPAD & OS TLS store)
 *   to check GitHub Releases API cleanly with proper User-Agent header.
 * - Handles Portable .exe builds (no app-update.yml) and repos without a published release yet (404)
 *   gracefully instead of locking the player on an error screen.
 * - Cleans up `Origin: null` headers from `file://` renderer requests so PeerJS / WebRTC / Internet APIs work smoothly.
 */

const path = require('path');
const fs = require('fs');
const dns = require('dns');
const { app, BrowserWindow, ipcMain, shell, net, session } = require('electron');

// Prevent Node/Electron IPv6 DNS timeouts on Windows ISPs and routers
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const PLACEHOLDER_OWNER = 'REMPLACER_PAR_TON_PSEUDO_GITHUB';

function loadReleaseConfig() {
  const candidates = [
    path.join(__dirname, '..', 'desktop-release.config.json'),
    path.join(process.resourcesPath || '', 'desktop-release.config.json'),
  ];

  for (const filePath of candidates) {
    try {
      if (filePath && fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.error('[Desktop] Failed to read desktop-release.config.json:', err);
    }
  }

  return {
    appName: 'Ant Colony',
    appId: 'com.antcolony.rts',
    githubOwner: PLACEHOLDER_OWNER,
    githubRepo: 'ant-colony',
    mandatoryUpdate: true,
    autoRestartDelaySec: 5,
    recheckIntervalMinutes: 15,
  };
}

function compareSemver(a, b) {
  const parse = (v) => {
    const clean = String(v || '').trim().replace(/^v/i, '').split('-')[0];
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

const releaseConfig = loadReleaseConfig();
const isPortableBuild = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
let mainWindow = null;
let autoUpdater = null;
let recheckTimer = null;

/** @type {import('../src/game/desktopUpdater').DesktopUpdateState} */
let updateState = {
  status: 'idle',
  platform: 'desktop',
  currentVersion: app.getVersion(),
  latestVersion: null,
  percent: 0,
  bytesPerSecond: 0,
  transferred: 0,
  total: 0,
  mandatory: releaseConfig.mandatoryUpdate !== false,
  autoRestartDelaySec: Number(releaseConfig.autoRestartDelaySec) || 5,
  githubOwner: releaseConfig.githubOwner || PLACEHOLDER_OWNER,
  githubRepo: releaseConfig.githubRepo || 'ant-colony',
  downloadUrl: null,
  releaseNotes: null,
  errorMessage: null,
};

function broadcastUpdateState(patch) {
  updateState = { ...updateState, ...patch };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:update-state', updateState);
  }
}

function isRepoConfigured() {
  const owner = (releaseConfig.githubOwner || '').trim();
  const repo = (releaseConfig.githubRepo || '').trim();
  return Boolean(owner && repo && owner !== PLACEHOLDER_OWNER);
}

function formatReleaseNotes(notes) {
  if (!notes) return null;
  if (typeof notes === 'string') return notes;
  if (Array.isArray(notes)) {
    return notes
      .map((item) => (typeof item === 'string' ? item : item && item.note ? `${item.version || ''}: ${item.note}` : ''))
      .filter(Boolean)
      .join('\n');
  }
  return null;
}

/**
 * Queries GitHub Releases API via Chromium's `net.fetch` (obeys Windows system proxy,
 * WinINet/WPAD settings, Windows TLS certificates, and IPv4 fallback cleanly).
 */
async function fetchLatestGitHubRelease() {
  const owner = encodeURIComponent(releaseConfig.githubOwner);
  const repo = encodeURIComponent(releaseConfig.githubRepo);
  const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await net.fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Ant-Colony-Desktop/${app.getVersion()}`,
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return { notFound: true, payload: null };
    }
    if (!res.ok) {
      throw new Error(`GitHub API HTTP ${res.status}`);
    }
    const payload = await res.json();
    return { notFound: false, payload };
  } finally {
    clearTimeout(timeout);
  }
}

function resolveWindowsDownloadUrl(release) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  const preferred = assets.find((a) =>
    isPortableBuild
      ? /portable.*\.exe$/i.test(a.name || '')
      : /setup.*\.exe$/i.test(a.name || '')
  );
  const anyExe = assets.find((a) => /\.exe$/i.test(a.name || ''));
  return (
    (preferred && preferred.browser_download_url) ||
    (anyExe && anyExe.browser_download_url) ||
    (release && release.html_url) ||
    `https://github.com/${releaseConfig.githubOwner}/${releaseConfig.githubRepo}/releases/latest`
  );
}

function setupNetworkCompatibility() {
  const ses = session.defaultSession;
  if (!ses) return;

  // Ensure outgoing requests from file:// Electron renderer (PeerJS, GitHub, STUN/WebSockets)
  // are never rejected due to `Origin: null` or missing User-Agent on Windows networks.
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    if (headers.Origin === 'null' || headers.origin === 'null') {
      delete headers.Origin;
      delete headers.origin;
    }
    if (details.url.includes('github.com') || details.url.includes('githubusercontent.com')) {
      headers['User-Agent'] = `Ant-Colony-Desktop/${app.getVersion()}`;
    }
    callback({ requestHeaders: headers });
  });

  // Allow standard game permissions cleanly
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = ['media', 'audioCapture', 'fullscreen', 'pointerLock', 'clipboard-sanitized-write'];
    callback(allowed.includes(permission));
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) {
    broadcastUpdateState({
      status: 'up_to_date',
      errorMessage: null,
    });
    return;
  }

  if (!isRepoConfigured()) {
    broadcastUpdateState({
      status: 'dev_unconfigured',
      errorMessage: 'Configure githubOwner et githubRepo dans desktop-release.config.json avant publication.',
    });
    return;
  }

  const hasAppUpdateYml = fs.existsSync(path.join(process.resourcesPath || '', 'app-update.yml'));

  if (!isPortableBuild && hasAppUpdateYml) {
    try {
      ({ autoUpdater } = require('electron-updater'));
      autoUpdater.autoDownload = true;
      autoUpdater.autoInstallOnAppQuit = true;
      autoUpdater.allowPrerelease = false;
      autoUpdater.requestHeaders = {
        'User-Agent': `Ant-Colony-Desktop/${app.getVersion()}`,
      };

      autoUpdater.setFeedURL({
        provider: 'github',
        owner: releaseConfig.githubOwner,
        repo: releaseConfig.githubRepo,
        releaseType: 'release',
      });

      autoUpdater.on('checking-for-update', () => {
        broadcastUpdateState({ status: 'checking', errorMessage: null });
      });

      autoUpdater.on('update-available', (info) => {
        broadcastUpdateState({
          status: 'available',
          latestVersion: info && info.version ? info.version : null,
          releaseNotes: formatReleaseNotes(info && info.releaseNotes),
          percent: 0,
          errorMessage: null,
        });
      });

      autoUpdater.on('update-not-available', (info) => {
        broadcastUpdateState({
          status: 'up_to_date',
          latestVersion: info && info.version ? info.version : updateState.currentVersion,
          percent: 100,
          errorMessage: null,
        });
      });

      autoUpdater.on('download-progress', (progress) => {
        broadcastUpdateState({
          status: 'downloading',
          percent: Math.max(0, Math.min(100, Number(progress.percent) || 0)),
          bytesPerSecond: Number(progress.bytesPerSecond) || 0,
          transferred: Number(progress.transferred) || 0,
          total: Number(progress.total) || 0,
          errorMessage: null,
        });
      });

      autoUpdater.on('update-downloaded', (info) => {
        broadcastUpdateState({
          status: 'downloaded',
          latestVersion: info && info.version ? info.version : updateState.latestVersion,
          releaseNotes: formatReleaseNotes(info && info.releaseNotes) || updateState.releaseNotes,
          percent: 100,
          errorMessage: null,
        });
      });

      autoUpdater.on('error', (err) => {
        console.error('[Updater] electron-updater error:', err);
        const msg = err && err.message ? String(err.message) : '';
        // If no release / latest.yml exists yet on GitHub, treat as up_to_date rather than blocking!
        if (/404|No published versions|Cannot find latest\.yml/i.test(msg)) {
          broadcastUpdateState({
            status: 'up_to_date',
            latestVersion: updateState.currentVersion,
            percent: 100,
            errorMessage: null,
          });
          return;
        }
        broadcastUpdateState({
          status: 'error',
          errorMessage: msg.length > 180 ? `${msg.slice(0, 180)}…` : msg || 'Erreur réseau GitHub.',
        });
      });
    } catch (err) {
      console.warn('[Updater] Falling back to Chromium net.fetch GitHub checker:', err);
      autoUpdater = null;
    }
  }

  triggerUpdateCheck();

  const intervalMinutes = Math.max(5, Number(releaseConfig.recheckIntervalMinutes) || 15);
  recheckTimer = setInterval(() => {
    if (updateState.status === 'up_to_date' || updateState.status === 'error') {
      triggerUpdateCheck();
    }
  }, intervalMinutes * 60 * 1000);
}

async function triggerUpdateCheck() {
  broadcastUpdateState({ status: 'checking', errorMessage: null });

  // Step 1: Always probe GitHub Releases via Chromium's native Windows network stack (net.fetch)
  // so proxies, IPv4, TLS certs, 404 (no release yet), and Portable builds work reliably!
  try {
    const { notFound, payload } = await fetchLatestGitHubRelease();
    if (notFound || !payload) {
      broadcastUpdateState({
        status: 'up_to_date',
        latestVersion: updateState.currentVersion,
        percent: 100,
        errorMessage: null,
      });
      return;
    }

    const latestVersion = String(payload.tag_name || payload.name || '').trim().replace(/^v/i, '') || updateState.currentVersion;
    const isNewer = compareSemver(latestVersion, updateState.currentVersion) > 0;
    const downloadUrl = resolveWindowsDownloadUrl(payload);
    const releaseNotes = payload.body ? String(payload.body).trim().slice(0, 600) : null;

    if (!isNewer) {
      broadcastUpdateState({
        status: 'up_to_date',
        latestVersion,
        percent: 100,
        downloadUrl,
        releaseNotes,
        errorMessage: null,
      });
      return;
    }

    // Newer release found! If NSIS autoUpdater is available, let it auto-download silently.
    if (autoUpdater) {
      broadcastUpdateState({
        status: 'available',
        latestVersion,
        downloadUrl,
        releaseNotes,
        percent: 0,
        errorMessage: null,
      });
      try {
        await autoUpdater.checkForUpdates();
        return;
      } catch (err) {
        console.warn('[Updater] autoUpdater download fallback to manual .exe link:', err);
        // Keep status 'available' with direct downloadUrl so user can still grab the new .exe!
        return;
      }
    }

    // Portable .exe build: show direct download link for the newer version
    broadcastUpdateState({
      status: 'available',
      latestVersion,
      downloadUrl,
      releaseNotes,
      percent: 0,
      errorMessage: null,
    });
  } catch (err) {
    console.error('[Updater] GitHub net.fetch failed:', err);
    const rawMsg = err && err.message ? String(err.message) : 'Impossible de joindre GitHub.';
    broadcastUpdateState({
      status: 'error',
      downloadUrl: `https://github.com/${releaseConfig.githubOwner}/${releaseConfig.githubRepo}/releases`,
      errorMessage: rawMsg.length > 180 ? `${rawMsg.slice(0, 180)}…` : rawMsg,
    });
  }
}

function createMainWindow() {
  const iconCandidates = [
    path.join(__dirname, '..', 'build-assets', 'icon.ico'),
    path.join(__dirname, '..', 'build-assets', 'icon.png'),
    path.join(process.resourcesPath || '', 'build-assets', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build-assets', 'icon.png'),
  ];
  const windowIcon = iconCandidates.find((p) => fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: releaseConfig.appName || 'Ant Colony',
    backgroundColor: '#0a0705',
    autoHideMenuBar: true,
    icon: windowIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Open external links in default OS browser instead of inside the game window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.send('desktop:update-state', updateState);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Single instance lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupNetworkCompatibility();
    createMainWindow();
    setupAutoUpdater();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (recheckTimer) clearInterval(recheckTimer);
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
ipcMain.handle('desktop:get-version', () => app.getVersion());
ipcMain.handle('desktop:get-update-state', () => updateState);
ipcMain.handle('desktop:check-for-updates', async () => {
  await triggerUpdateCheck();
  return updateState;
});
ipcMain.handle('desktop:install-update', () => {
  if (autoUpdater && updateState.status === 'downloaded') {
    autoUpdater.quitAndInstall(false, true);
    return true;
  }
  return false;
});
ipcMain.handle('desktop:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
    return true;
  }
  return false;
});
ipcMain.handle('desktop:quit-app', () => {
  app.quit();
});
