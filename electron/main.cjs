/**
 * Ant Colony — Electron Main Process (Windows .exe + Mandatory GitHub Releases Auto-Updater)
 */

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, shell } = require('electron');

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

const releaseConfig = loadReleaseConfig();
let mainWindow = null;
let autoUpdater = null;
let recheckTimer = null;

/** @type {import('../src/game/desktopUpdater').DesktopUpdateState} */
let updateState = {
  status: 'idle',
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

  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (err) {
    console.error('[Updater] electron-updater unavailable:', err);
    broadcastUpdateState({
      status: 'error',
      errorMessage: 'Module de mise à jour manquant dans cette build.',
    });
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  // Bind directly to the configured GitHub repository so changing owner/repo is 1-file simple
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: releaseConfig.githubOwner,
    repo: releaseConfig.githubRepo,
    releaseType: 'release',
  });

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateState({
      status: 'checking',
      errorMessage: null,
    });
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
    console.error('[Updater] Error:', err);
    const rawMsg = err && err.message ? String(err.message) : 'Erreur réseau inconnue';
    broadcastUpdateState({
      status: 'error',
      errorMessage: rawMsg.length > 180 ? `${rawMsg.slice(0, 180)}…` : rawMsg,
    });
  });

  triggerUpdateCheck();

  const intervalMinutes = Math.max(5, Number(releaseConfig.recheckIntervalMinutes) || 15);
  recheckTimer = setInterval(() => {
    if (updateState.status === 'up_to_date' || updateState.status === 'error') {
      triggerUpdateCheck();
    }
  }, intervalMinutes * 60 * 1000);
}

async function triggerUpdateCheck() {
  if (!autoUpdater) return;
  try {
    broadcastUpdateState({ status: 'checking', errorMessage: null });
    await autoUpdater.checkForUpdates();
  } catch (err) {
    console.error('[Updater] checkForUpdates failed:', err);
    broadcastUpdateState({
      status: 'error',
      errorMessage: err && err.message ? String(err.message) : 'Impossible de contacter GitHub Releases.',
    });
  }
}

function createMainWindow() {
  const iconCandidates = [
    path.join(__dirname, '..', 'build-assets', 'icon.ico'),
    path.join(__dirname, '..', 'build-assets', 'icon.png'),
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

// Single instance lock so players don't accidentally open two conflicting game windows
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
    // isSilent=false (shows clean installer progress), isForceRunAfter=true (auto-relaunches game)
    autoUpdater.quitAndInstall(false, true);
    return true;
  }
  return false;
});
ipcMain.handle('desktop:quit-app', () => {
  app.quit();
});
