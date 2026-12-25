/**
 * Ant Colony — electron-builder Windows Configuration
 * Reads GitHub owner/repo dynamically from desktop-release.config.json
 * (with automatic GITHUB_OWNER / GITHUB_REPO environment variable overrides for GitHub Actions).
 */

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, 'desktop-release.config.json');
const releaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const githubOwner = (process.env.GITHUB_OWNER || releaseConfig.githubOwner || '').trim();
const githubRepo = (process.env.GITHUB_REPO || releaseConfig.githubRepo || 'ant-colony').trim();

const icoPath = path.join(__dirname, 'build-assets', 'icon.ico');
const pngPath = path.join(__dirname, 'build-assets', 'icon.png');
const resolvedIcon = fs.existsSync(icoPath)
  ? 'build-assets/icon.ico'
  : fs.existsSync(pngPath)
    ? 'build-assets/icon.png'
    : undefined;

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: releaseConfig.appId || 'com.antcolony.rts',
  productName: releaseConfig.appName || 'Ant Colony',
  directories: {
    output: 'release',
  },
  files: [
    'dist/**/*',
    'electron/**/*',
    'build-assets/**/*',
    'desktop-release.config.json',
    'package.json',
  ],
  extraMetadata: {
    main: 'electron/main.cjs',
  },
  win: {
    ...(resolvedIcon ? { icon: resolvedIcon } : {}),
    target: [
      {
        target: 'nsis',
        arch: ['x64'],
      },
      {
        target: 'portable',
        arch: ['x64'],
      },
    ],
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    runAfterFinish: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: releaseConfig.appName || 'Ant Colony',
    artifactName: 'Ant-Colony-Setup-${version}.exe',
  },
  portable: {
    artifactName: 'Ant-Colony-Portable-${version}.exe',
  },
  publish: [
    {
      provider: 'github',
      owner: githubOwner,
      repo: githubRepo,
      releaseType: 'release',
    },
  ],
};
