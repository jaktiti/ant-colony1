/**
 * Ant Colony — Electron Main Process (Windows .exe + Bulletproof GitHub Releases Auto-Updater)
 *
 * Guarantees reliable update detection & download on Windows:
 * 1. Forces IPv4-first DNS resolution (avoids Windows IPv6 timeouts).
 * 2. Queries GitHub Releases via Chromium's native `net.fetch` (respects Windows proxy, WinINet/WPAD & OS TLS):
 *    - Primary: GitHub API `/releases/latest`
 *    - Fallback 1: GitHub API `/releases?per_page=5` (finds latest non-draft release even if prerelease)
 *    - Fallback 2: `https://github.com/{owner}/{repo}/releases/latest` redirect (zero API rate-limit!)
 * 3. Downloads the new Windows `.exe` via `electron-updater` OR seamlessly falls back to
 *    streaming the `.exe` directly with Chromium `net.fetch` into temp folder and launching it!
 * 4. Cleans up `Origin: null` headers from `file://` renderer requests so PeerJS / WebRTC / Internet work smoothly.
 */

const path = require('path');
const fs = require('fs');
const dns = require('dns');
const { spawn } = require('child_process');
const { app, BrowserWindow, ipcMain, shell, net, session } = require('electron');

// Prevent Node/Electron IPv6 DNS timeouts on Windows ISPs and routers
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

// Windows WebGL / 3D GPU Performance Flags (prevents silent fallback to SwiftShader CPU WebGL on Windows)
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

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
let directDownloadPath = null;
let isDirectDownloading = false;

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

async function fetchJsonWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Queries GitHub Releases via Chromium's native `net.fetch`:
 * 1. `/releases/latest` API
 * 2. Fallback `/releases?per_page=5` API (catches prereleases / non-latest tagged releases)
 * 3. Fallback `https://github.com/{owner}/{repo}/releases/latest` web redirect (immune to API 60 req/hr rate limit!)
 */
async function fetchLatestGitHubRelease() {
  const owner = encodeURIComponent(releaseConfig.githubOwner);
  const repo = encodeURIComponent(releaseConfig.githubRepo);

  // 1. Primary API: /releases/latest
  try {
    const res = await fetchJsonWithTimeout(`https://api.github.com/repos/${owner}/${repo}/releases/latest`);
    if (res.ok) {
      const payload = await res.json();
      if (payload && (payload.tag_name || payload.name)) {
        return { notFound: false, payload };
      }
    }

    // 2. Fallback API: /releases?per_page=5 (in case latest is marked pre-release or /latest returned 404)
    if (res.status === 404) {
      const listRes = await fetchJsonWithTimeout(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=5`);
      if (listRes.ok) {
        const list = await listRes.json();
        if (Array.isArray(list)) {
          const valid = list.find((r) => r && !r.draft && (r.tag_name || r.name));
          if (valid) {
            return { notFound: false, payload: valid };
          }
          return { notFound: true, payload: null };
        }
      }
    }

    // 3. Fallback web redirect (works even when GitHub API returns 403 rate-limit on shared Wi-Fi/NAT!)
    const webRes = await fetchJsonWithTimeout(
      `https://github.com/${owner}/${repo}/releases/latest`,
      12000
    );
    if (webRes.ok && webRes.url) {
      const tagMatch = webRes.url.match(/\/releases\/tag\/([^/?#]+)/i);
      if (tagMatch && tagMatch[1]) {
        const tagName = decodeURIComponent(tagMatch[1]);
        const ver = tagName.replace(/^v/i, '');
        const exeName = isPortableBuild
          ? `Ant-Colony-Portable-${ver}.exe`
          : `Ant-Colony-Setup-${ver}.exe`;
        return {
          notFound: false,
          payload: {
            tag_name: tagName,
            name: tagName,
            html_url: webRes.url,
            body: '',
            assets: [
              {
                name: exeName,
                browser_download_url: `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(tagName)}/${encodeURIComponent(exeName)}`,
              },
            ],
          },
        };
      }
      // Redirected to /releases (meaning repo is public, no published release exists yet)
      if (/\/releases\/?$/i.test(webRes.url)) {
        return { notFound: true, payload: null };
      }
    }

    if (res.status === 404) {
      throw new Error(
        `Release introuvable sur ${releaseConfig.githubOwner}/${releaseConfig.githubRepo} (HTTP 404 — vérifie que le dépôt est Public et que la Release est publiée).`
      );
    }
    throw new Error(`GitHub API HTTP ${res.status}`);
  } catch (err) {
    throw err;
  }
}

function resolveWindowsDownloadUrl(release, latestVersion) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  const preferred = assets.find((a) =>
    isPortableBuild
      ? /portable.*\.exe$/i.test(a.name || '')
      : /setup.*\.exe$/i.test(a.name || '')
  );
  const anyExe = assets.find((a) => /\.exe$/i.test(a.name || ''));
  if (preferred && preferred.browser_download_url) return preferred.browser_download_url;
  if (anyExe && anyExe.browser_download_url) return anyExe.browser_download_url;

  // Fallback constructed URL if assets array was empty
  if (latestVersion) {
    const tag = (release && release.tag_name) || `v${latestVersion}`;
    const file = isPortableBuild
      ? `Ant-Colony-Portable-${latestVersion}.exe`
      : `Ant-Colony-Setup-${latestVersion}.exe`;
    return `https://github.com/${releaseConfig.githubOwner}/${releaseConfig.githubRepo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(file)}`;
  }

  return (
    (release && release.html_url) ||
    `https://github.com/${releaseConfig.githubOwner}/${releaseConfig.githubRepo}/releases/latest`
  );
}

function isValidWindowsExecutable(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 1024 * 1024) {
      return false;
    }
    const fd = fs.openSync(filePath, 'r');
    try {
      const header = Buffer.alloc(2);
      const bytesRead = fs.readSync(fd, header, 0, 2, 0);
      // Valid Windows PE executable starts with "MZ" (0x4D 0x5A)
      return bytesRead === 2 && header[0] === 0x4d && header[1] === 0x5a;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function cleanupOldTempInstallers() {
  try {
    const tempDir = app.getPath('temp');
    const entries = fs.readdirSync(tempDir);
    for (const name of entries) {
      if (/^Ant-Colony-(Setup|Portable)-.+\.exe(\.download)?$/i.test(name)) {
        const fullPath = path.join(tempDir, name);
        if (fullPath !== directDownloadPath) {
          try {
            fs.unlinkSync(fullPath);
          } catch {
            // Ignore locked files
          }
        }
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Direct Windows `.exe` streaming downloader using Chromium's `net.fetch`.
 * Works reliably on ALL Windows installations (Setup & Portable, proxy/VPN, missing latest.yml).
 */
async function downloadWindowsExeDirect(downloadUrl, latestVersion) {
  if (isDirectDownloading || !downloadUrl || !/\.exe(\?|$)/i.test(downloadUrl)) {
    return false;
  }
  isDirectDownloading = true;
  directDownloadPath = null;
  let tmpPath = null;

  try {
    broadcastUpdateState({
      status: 'downloading',
      latestVersion,
      downloadUrl,
      percent: 1,
      transferred: 0,
      total: 0,
      bytesPerSecond: 0,
      errorMessage: null,
    });

    const res = await net.fetch(downloadUrl, {
      method: 'GET',
      headers: {
        'User-Agent': `Ant-Colony-Desktop/${app.getVersion()}`,
        Accept: 'application/octet-stream',
      },
    });

    if (!res.ok || !res.body) {
      throw new Error(`Téléchargement HTTP ${res.status}`);
    }

    const totalBytes = Number(res.headers.get('content-length')) || 0;
    const fileName = isPortableBuild
      ? `Ant-Colony-Portable-${latestVersion}.exe`
      : `Ant-Colony-Setup-${latestVersion}.exe`;
    const destPath = path.join(app.getPath('temp'), fileName);
    tmpPath = `${destPath}.download`;

    const writer = fs.createWriteStream(tmpPath);
    const reader = res.body.getReader();

    let transferred = 0;
    let lastEmit = Date.now();
    let lastBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const buf = Buffer.from(value);
        if (!writer.write(buf)) {
          await new Promise((resolve) => writer.once('drain', resolve));
        }
        transferred += buf.length;

        const now = Date.now();
        if (now - lastEmit >= 200) {
          const dtSec = Math.max(0.05, (now - lastEmit) / 1000);
          const bps = Math.round((transferred - lastBytes) / dtSec);
          const pct =
            totalBytes > 0
              ? Math.min(99, (transferred / totalBytes) * 100)
              : Math.min(95, (transferred / (90 * 1024 * 1024)) * 100);
          broadcastUpdateState({
            status: 'downloading',
            percent: pct,
            transferred,
            total: totalBytes || transferred,
            bytesPerSecond: bps,
          });
          lastEmit = now;
          lastBytes = transferred;
        }
      }
    }

    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
      writer.end();
    });

    broadcastUpdateState({
      status: 'verifying',
      latestVersion,
      percent: 100,
      transferred,
      total: totalBytes || transferred,
      bytesPerSecond: 0,
      errorMessage: null,
    });

    if (!isValidWindowsExecutable(tmpPath)) {
      throw new Error('Le fichier d’installation téléchargé est corrompu ou incomplet.');
    }

    if (fs.existsSync(destPath)) {
      try {
        fs.unlinkSync(destPath);
      } catch {
        // Ignore if busy
      }
    }
    fs.renameSync(tmpPath, destPath);
    tmpPath = null;
    directDownloadPath = destPath;

    broadcastUpdateState({
      status: 'downloaded',
      latestVersion,
      percent: 100,
      transferred,
      total: totalBytes || transferred,
      bytesPerSecond: 0,
      errorMessage: null,
    });
    return true;
  } catch (err) {
    console.error('[Updater] Direct .exe download failed:', err);
    if (tmpPath && fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignore
      }
    }
    const msg = err && err.message ? String(err.message) : 'Échec du téléchargement de la mise à jour.';
    broadcastUpdateState({
      status: 'error',
      latestVersion,
      downloadUrl,
      percent: 0,
      bytesPerSecond: 0,
      errorMessage: msg.length > 220 ? `${msg.slice(0, 220)}…` : msg,
    });
    return false;
  } finally {
    isDirectDownloading = false;
  }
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

      autoUpdater.on('update-available', (info) => {
        if (isDirectDownloading) return;
        broadcastUpdateState({
          status: 'available',
          latestVersion: info && info.version ? info.version : updateState.latestVersion,
          releaseNotes: formatReleaseNotes(info && info.releaseNotes) || updateState.releaseNotes,
          percent: 0,
          errorMessage: null,
        });
      });

      autoUpdater.on('download-progress', (progress) => {
        if (isDirectDownloading) return;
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
        directDownloadPath = null;
        broadcastUpdateState({
          status: 'downloaded',
          latestVersion: info && info.version ? info.version : updateState.latestVersion,
          releaseNotes: formatReleaseNotes(info && info.releaseNotes) || updateState.releaseNotes,
          percent: 100,
          errorMessage: null,
        });
      });

      autoUpdater.on('error', (err) => {
        console.warn('[Updater] electron-updater error, falling back to Chromium direct downloader:', err && err.message);
        // CRITICAL: Never wipe a known newer version back to 'up_to_date'!
        // Seamlessly fall back to Chromium net.fetch direct .exe download!
        if (
          updateState.latestVersion &&
          compareSemver(updateState.latestVersion, updateState.currentVersion) > 0 &&
          updateState.downloadUrl &&
          !isDirectDownloading &&
          updateState.status !== 'downloaded'
        ) {
          downloadWindowsExeDirect(updateState.downloadUrl, updateState.latestVersion);
        }
      });
    } catch (err) {
      console.warn('[Updater] Falling back to Chromium net.fetch downloader:', err);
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
  if (isDirectDownloading || updateState.status === 'downloaded') return;
  broadcastUpdateState({ status: 'checking', errorMessage: null });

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

    const latestVersion =
      String(payload.tag_name || payload.name || '').trim().replace(/^v/i, '') || updateState.currentVersion;
    const isNewer = compareSemver(latestVersion, updateState.currentVersion) > 0;
    const downloadUrl = resolveWindowsDownloadUrl(payload, latestVersion);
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

    // Newer version confirmed on GitHub!
    broadcastUpdateState({
      status: 'available',
      latestVersion,
      downloadUrl,
      releaseNotes,
      percent: 0,
      errorMessage: null,
    });

    // If NSIS autoUpdater is present, try it first; if it errors or doesn't start downloading, direct net.fetch takes over!
    if (autoUpdater) {
      try {
        await autoUpdater.checkForUpdates();
        // Give electron-updater 4 seconds to begin downloading; if still stuck at 'available', start direct Chromium download
        setTimeout(() => {
          if (
            updateState.status === 'available' &&
            !isDirectDownloading &&
            updateState.downloadUrl &&
            updateState.latestVersion
          ) {
            downloadWindowsExeDirect(updateState.downloadUrl, updateState.latestVersion);
          }
        }, 4000);
        return;
      } catch (err) {
        console.warn('[Updater] autoUpdater failed, switching immediately to Chromium direct downloader:', err);
      }
    }

    // Direct Chromium net.fetch download for Portable .exe or fallback
    await downloadWindowsExeDirect(downloadUrl, latestVersion);
  } catch (err) {
    console.error('[Updater] GitHub release check failed:', err);
    const rawMsg = err && err.message ? String(err.message) : 'Impossible de joindre GitHub.';
    broadcastUpdateState({
      status: 'error',
      downloadUrl: `https://github.com/${releaseConfig.githubOwner}/${releaseConfig.githubRepo}/releases`,
      errorMessage: rawMsg.length > 220 ? `${rawMsg.slice(0, 220)}…` : rawMsg,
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
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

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
    cleanupOldTempInstallers();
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
ipcMain.handle('desktop:start-download', async () => {
  if (updateState.downloadUrl && updateState.latestVersion && !isDirectDownloading) {
    return downloadWindowsExeDirect(updateState.downloadUrl, updateState.latestVersion);
  }
  await triggerUpdateCheck();
  return true;
});
ipcMain.handle('desktop:install-update', async () => {
  if (directDownloadPath && fs.existsSync(directDownloadPath)) {
    broadcastUpdateState({ status: 'installing', percent: 100, errorMessage: null });
    try {
      const args = isPortableBuild ? [] : ['/S'];
      const child = spawn(directDownloadPath, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: !isPortableBuild,
      });
      child.unref();
      setTimeout(() => app.quit(), 250);
      return true;
    } catch {
      const errStr = await shell.openPath(directDownloadPath);
      if (!errStr) {
        setTimeout(() => app.quit(), 400);
        return true;
      }
      shell.showItemInFolder(directDownloadPath);
      return true;
    }
  }
  if (autoUpdater && updateState.status === 'downloaded') {
    broadcastUpdateState({ status: 'installing', percent: 100, errorMessage: null });
    // Silent one-click NSIS update + automatic relaunch
    autoUpdater.quitAndInstall(true, true);
    return true;
  }
  if (updateState.downloadUrl) {
    shell.openExternal(updateState.downloadUrl);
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
ipcMain.handle('desktop:apply-display-settings', (_event, opts) => {
  if (!mainWindow || mainWindow.isDestroyed() || !opts || typeof opts !== 'object') {
    return false;
  }
  const mode = opts.displayMode;
  const width = Number(opts.width);
  const height = Number(opts.height);

  if (mode === 'fullscreen') {
    mainWindow.setFullScreen(true);
    return true;
  }

  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }

  if (mode === 'borderless') {
    mainWindow.maximize();
    return true;
  }

  // Windowed mode with optional explicit resolution
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  }
  if (Number.isFinite(width) && Number.isFinite(height) && width >= 1024 && height >= 640) {
    mainWindow.setContentSize(Math.round(width), Math.round(height));
    mainWindow.center();
  }
  return true;
});
ipcMain.handle('desktop:quit-app', () => {
  app.quit();
});
